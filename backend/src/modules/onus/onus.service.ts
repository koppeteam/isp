import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CpeDeviceType, OnuOperationalStatus, TopologyDeviceType } from '../../common/enums';
import { Splitter } from '../fiber/splitter.entity';
import { CpeDevice } from './cpe-device.entity';
import { Customer } from './customer.entity';
import { CreateCpeDeviceDto } from './dto/create-cpe-device.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { CreateCrmConnectionDto } from './dto/create-crm-connection.dto';
import { CreateOnuDto } from './dto/create-onu.dto';
import { CreateTopologyDeviceDto, UpdateTopologyDeviceDto } from './dto/topology-device.dto';
import { Onu } from './onu.entity';
import { OnuSyncSnapshot } from './onu-sync-snapshot.entity';
import { TopologyDevice } from './topology-device.entity';
import { Organization } from '../organizations/organization.entity';

@Injectable()
export class OnusService {
  constructor(
    @InjectRepository(Onu) private readonly onus: Repository<Onu>,
    @InjectRepository(Customer) private readonly customers: Repository<Customer>,
    @InjectRepository(CpeDevice) private readonly devices: Repository<CpeDevice>,
    @InjectRepository(Splitter) private readonly splitters: Repository<Splitter>,
    @InjectRepository(TopologyDevice) private readonly topologyDevices: Repository<TopologyDevice>,
    @InjectRepository(OnuSyncSnapshot) private readonly onuSyncSnapshots: Repository<OnuSyncSnapshot>,
    @InjectRepository(Organization) private readonly organizations: Repository<Organization>,
  ) {}

  list(organizationId: string, status?: OnuOperationalStatus) {
    return this.onus.find({
      where: { organizationId, ...(status ? { status } : {}) },
      relations: { customer: true, pon: true, splitter: true, devices: true },
      order: { updatedAt: 'DESC' },
    });
  }

  async create(organizationId: string, dto: CreateOnuDto) {
    if (dto.customerId) await this.requireCustomer(organizationId, dto.customerId);
    return this.onus.save(this.onus.create({ organizationId, ...dto }));
  }

  async createCustomer(organizationId: string, dto: CreateCustomerDto) {
    const existing = await this.customers.findOne({ where: { organizationId, accountNo: dto.accountNo } });
    if (existing) {
      return existing;
    }
    return this.customers.save(this.customers.create({ organizationId, ...dto }));
  }

  async linkCustomerToSerial(organizationId: string, customerId: string, serialNumber: string) {
    const customer = await this.requireCustomer(organizationId, customerId);
    const [onu, topologyDevice] = await Promise.all([
      this.onus.findOne({ where: { organizationId, serialNumber } }),
      this.topologyDevices.findOne({ where: { organizationId, serialNumber } }),
    ]);

    if (onu) {
      onu.customerId = customer.id;
      await this.onus.save(onu);
    }
    if (topologyDevice) {
      topologyDevice.customerId = customer.id;
      await this.topologyDevices.save(topologyDevice);
    }

    return { customer, onu, topologyDevice };
  }

  listTopologyDevices(organizationId: string) {
    return this.topologyDevices.find({
      where: { organizationId },
      relations: { customer: true, parent: true },
      order: { type: 'ASC', name: 'ASC' },
    });
  }

  async createTopologyDevice(organizationId: string, dto: CreateTopologyDeviceDto) {
    await this.validateTopologyReferences(organizationId, dto.parentId ?? undefined, dto.customerId ?? undefined);
    return this.topologyDevices.save(
      this.topologyDevices.create({
        organizationId,
        type: dto.type,
        name: dto.name,
        parentId: dto.parentId ?? undefined,
        customerId: dto.customerId ?? undefined,
        serialNumber: dto.serialNumber ?? undefined,
        model: dto.model,
        latitude: String(dto.latitude),
        longitude: String(dto.longitude),
        metadata: dto.metadata ?? {},
      }),
    );
  }

  async updateTopologyDevice(organizationId: string, id: string, dto: UpdateTopologyDeviceDto) {
    const device = await this.requireTopologyDevice(organizationId, id);
    if (dto.parentId === id) throw new BadRequestException('Device cannot be its own parent');
    await this.validateTopologyReferences(organizationId, dto.parentId ?? undefined, dto.customerId ?? undefined);

    if (dto.type !== undefined) device.type = dto.type;
    if (dto.name !== undefined) device.name = dto.name;
    if (Object.prototype.hasOwnProperty.call(dto, 'parentId')) device.parentId = dto.parentId ?? undefined;
    if (Object.prototype.hasOwnProperty.call(dto, 'customerId')) device.customerId = dto.customerId ?? undefined;
    if (Object.prototype.hasOwnProperty.call(dto, 'serialNumber')) device.serialNumber = dto.serialNumber ?? undefined;
    if (dto.model !== undefined) device.model = dto.model;
    if (dto.latitude !== undefined) device.latitude = String(dto.latitude);
    if (dto.longitude !== undefined) device.longitude = String(dto.longitude);
    if (dto.metadata !== undefined) device.metadata = dto.metadata;
    return this.topologyDevices.save(device);
  }

  async removeTopologyDevice(organizationId: string, id: string) {
    const device = await this.requireTopologyDevice(organizationId, id);
    await this.topologyDevices.update({ organizationId, parentId: id }, { parentId: null as unknown as string });
    await this.topologyDevices.softRemove(device);
    return { removed: true };
  }

  async syncOnuTopology(organizationId: string, response: unknown) {
    const payload = this.normalizeSyncResponse(response);
    await this.saveOnuSyncSnapshot(organizationId, payload);

    const states = payload.OnuState ?? {};
    const details = new Map((payload.onuDetails ?? []).map((detail) => [String(detail.onuIndex), detail]));
    const existingOnus = await this.topologyDevices.find({ where: { organizationId, type: TopologyDeviceType.Onu } });
    const existingBySerial = new Map(existingOnus.filter((device) => device.serialNumber).map((device) => [device.serialNumber as string, device]));
    const saved: TopologyDevice[] = [];

    for (const [index, info] of (payload.onuInfo ?? []).entries()) {
      const onuIndex = String(info.onuIndex ?? '');
      const serialNumber = String(info.serialNumber ?? '');
      if (!onuIndex || !serialNumber) continue;

      const current = existingBySerial.get(serialNumber);
      const state = states[onuIndex];
      const detail = details.get(onuIndex);
      const device = current ?? this.topologyDevices.create({
        organizationId,
        type: TopologyDeviceType.Onu,
        name: onuIndex,
        latitude: String(12.992 + index * 0.018),
        longitude: String(77.636 + index * 0.026),
      });

      device.name = onuIndex;
      device.serialNumber = serialNumber;
      device.model = typeof info.model === 'string' ? info.model : device.model;
      device.metadata = { ...device.metadata, onuInfo: info, onuState: state, onuDetails: detail };
      saved.push(await this.topologyDevices.save(device));
    }

    return { synced: saved.length, devices: await this.listTopologyDevices(organizationId) };
  }

  async getDefaultMapView(organizationId: string) {
    const organization = await this.organizations.findOne({ where: { id: organizationId } });
    const fallback = { lat: 14.6261, lng: 74.5889, zoom: 16, mapView: 'satellite' as const };
    const current = organization?.defaultMapView;
    if (!current || typeof current !== 'object') return fallback;
    const lat = Number(current.lat);
    const lng = Number(current.lng);
    const zoom = Number(current.zoom);
    const mapView = current.mapView === 'light' ? 'light' : 'satellite';
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(zoom)) return fallback;
    return { lat, lng, zoom, mapView };
  }

  async saveDefaultMapView(organizationId: string, dto: { lat: number; lng: number; zoom: number; mapView?: 'satellite' | 'light' }) {
    const organization = await this.organizations.findOne({ where: { id: organizationId } });
    if (!organization) throw new NotFoundException('Organization not found');

    const mapView: 'satellite' | 'light' = dto.mapView === 'light' ? 'light' : 'satellite';
    const next: { lat: number; lng: number; zoom: number; mapView: 'satellite' | 'light' } = {
      lat: Number(dto.lat),
      lng: Number(dto.lng),
      zoom: Number(dto.zoom),
      mapView,
    };

    if (!Number.isFinite(next.lat) || !Number.isFinite(next.lng) || !Number.isFinite(next.zoom)) {
      throw new BadRequestException('Invalid default map view payload');
    }

    organization.defaultMapView = next;
    await this.organizations.save(organization);
    return next;
  }

  async onuDetails(organizationId: string) {
    const snapshot = await this.onuSyncSnapshots.findOne({ where: { organizationId }, order: { updatedAt: 'DESC' } });
    return snapshot?.response ?? [];
  }

  customersOnMap(organizationId: string) {
    return this.customers.find({
      where: { organizationId },
      select: ['id', 'accountNo', 'name', 'phone', 'address', 'latitude', 'longitude'],
      order: { name: 'ASC' },
    });
  }

  async statusSummary(organizationId: string) {
    const rows = await this.onus
      .createQueryBuilder('onu')
      .select('onu.status', 'status')
      .addSelect('count(*)', 'count')
      .where('onu.organizationId = :organizationId', { organizationId })
      .groupBy('onu.status')
      .getRawMany<{ status: OnuOperationalStatus; count: string }>();

    return Object.fromEntries(rows.map((row) => [row.status, Number(row.count)]));
  }

  listConnections(organizationId: string) {
    return this.onus.find({
      where: { organizationId },
      relations: { customer: true, pon: { olt: true }, splitter: true, devices: { splitter: true } },
      order: { updatedAt: 'DESC' },
    });
  }

  async connectionDetail(organizationId: string, onuId: string) {
    const onu = await this.onus.findOne({
      where: { id: onuId, organizationId },
      relations: { customer: true, pon: { olt: true }, splitter: true, devices: { splitter: true, customer: true } },
    });
    if (!onu) throw new NotFoundException('ONU connection not found');
    return onu;
  }

  async createConnection(organizationId: string, dto: CreateCrmConnectionDto) {
    if (!dto.customerId && !dto.customer) {
      throw new BadRequestException('Provide customerId or customer');
    }
    if (!dto.onuId && !dto.onu) {
      throw new BadRequestException('Provide onuId or onu');
    }

    const customer = dto.customerId
      ? await this.requireCustomer(organizationId, dto.customerId)
      : await this.createCustomer(organizationId, dto.customer as CreateCustomerDto);

    const splitter = dto.splitterId ? await this.requireSplitter(organizationId, dto.splitterId) : undefined;
    let onu = dto.onuId
      ? await this.requireOnu(organizationId, dto.onuId)
      : await this.create(organizationId, {
          ...(dto.onu as CreateOnuDto),
          customerId: customer.id,
        });

    onu.customerId = customer.id;
    if (splitter) onu.splitterId = splitter.id;
    onu = await this.onus.save(onu);

    const deviceDtos = [...(dto.router ? [{ ...dto.router, type: dto.router.type ?? CpeDeviceType.Router }] : []), ...(dto.devices ?? [])];
    if (deviceDtos.length) {
      await Promise.all(deviceDtos.map((deviceDto) => this.createDeviceForOnu(organizationId, onu.id, deviceDto, customer.id, splitter?.id)));
    }

    return this.connectionDetail(organizationId, onu.id);
  }

  async assignCustomerToOnu(organizationId: string, onuId: string, dto: CreateCustomerDto) {
    const [onu, customer] = await Promise.all([
      this.requireOnu(organizationId, onuId),
      this.createCustomer(organizationId, dto),
    ]);
    onu.customerId = customer.id;
    await this.onus.save(onu);
    await this.devices.update({ organizationId, onuId }, { customerId: customer.id });
    return this.connectionDetail(organizationId, onuId);
  }

  async assignDeviceToOnu(organizationId: string, onuId: string, dto: CreateCpeDeviceDto) {
    const onu = await this.requireOnu(organizationId, onuId);
    const device = await this.createDeviceForOnu(organizationId, onu.id, dto, dto.customerId ?? onu.customerId, dto.splitterId ?? onu.splitterId);
    return {
      device,
      connection: await this.connectionDetail(organizationId, onu.id),
    };
  }

  private async createDeviceForOnu(
    organizationId: string,
    onuId: string,
    dto: CreateCpeDeviceDto,
    customerId?: string,
    splitterId?: string,
  ) {
    if (customerId) await this.requireCustomer(organizationId, customerId);
    if (splitterId) await this.requireSplitter(organizationId, splitterId);
    return this.devices.save(
      this.devices.create({
        organizationId,
        onuId,
        customerId,
        splitterId,
        type: dto.type ?? CpeDeviceType.Router,
        label: dto.label,
        brand: dto.brand,
        model: dto.model,
        serialNumber: dto.serialNumber,
        macAddress: dto.macAddress,
        managementIp: dto.managementIp,
        wifiSsid: dto.wifiSsid,
        installedAt: dto.installedAt ? new Date(dto.installedAt) : undefined,
        metadata: dto.metadata ?? {},
      }),
    );
  }

  private async requireOnu(organizationId: string, id: string) {
    const onu = await this.onus.findOne({ where: { id, organizationId } });
    if (!onu) throw new NotFoundException('ONU not found');
    return onu;
  }

  private async requireCustomer(organizationId: string, id: string) {
    const customer = await this.customers.findOne({ where: { id, organizationId } });
    if (!customer) throw new NotFoundException('Customer not found');
    return customer;
  }

  private async requireSplitter(organizationId: string, id: string) {
    const splitter = await this.splitters.findOne({ where: { id, organizationId } });
    if (!splitter) throw new NotFoundException('Splitter not found');
    return splitter;
  }

  private async requireTopologyDevice(organizationId: string, id: string) {
    const device = await this.topologyDevices.findOne({ where: { id, organizationId } });
    if (!device) throw new NotFoundException('Topology device not found');
    return device;
  }

  private async validateTopologyReferences(organizationId: string, parentId?: string, customerId?: string) {
    if (parentId) await this.requireTopologyDevice(organizationId, parentId);
    if (customerId) await this.requireCustomer(organizationId, customerId);
  }

  private normalizeSyncResponse(response: unknown) {
    if (response === null || response === undefined) {
      throw new BadRequestException('ONU sync response is empty; last DB value was not changed');
    }
    if (typeof response === 'object' && !Array.isArray(response) && 'error' in response) {
      throw new BadRequestException('ONU sync response contains error; last DB value was not changed');
    }
    if (!Array.isArray(response) || !response[0] || typeof response[0] !== 'object') {
      throw new BadRequestException('Invalid ONU sync response; last DB value was not changed');
    }

    const payload = response[0] as {
      OnuState?: Record<string, Record<string, unknown>>;
      onuInfo?: Array<Record<string, unknown>>;
      onuDetails?: Array<Record<string, unknown>>;
    };
    if (!payload.OnuState || !Array.isArray(payload.onuInfo) || !Array.isArray(payload.onuDetails)) {
      throw new BadRequestException('ONU sync response missing OnuState, onuInfo, or onuDetails; last DB value was not changed');
    }
    return payload;
  }

  private async saveOnuSyncSnapshot(
    organizationId: string,
    payload: {
      OnuState?: Record<string, Record<string, unknown>>;
      onuInfo?: Array<Record<string, unknown>>;
      onuDetails?: Array<Record<string, unknown>>;
    },
  ) {
    const response = [payload];
    const existing = await this.onuSyncSnapshots.findOne({ where: { organizationId } });
    const snapshot = existing ?? this.onuSyncSnapshots.create({ organizationId, response });
    snapshot.response = response;
    await this.onuSyncSnapshots.save(snapshot);
  }
}
