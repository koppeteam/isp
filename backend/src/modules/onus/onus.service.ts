import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CpeDeviceType, OnuOperationalStatus } from '../../common/enums';
import { Splitter } from '../fiber/splitter.entity';
import { CpeDevice } from './cpe-device.entity';
import { Customer } from './customer.entity';
import { CreateCpeDeviceDto } from './dto/create-cpe-device.dto';
import { CreateCustomerDto } from './dto/create-customer.dto';
import { CreateCrmConnectionDto } from './dto/create-crm-connection.dto';
import { CreateOnuDto } from './dto/create-onu.dto';
import { Onu } from './onu.entity';

@Injectable()
export class OnusService {
  constructor(
    @InjectRepository(Onu) private readonly onus: Repository<Onu>,
    @InjectRepository(Customer) private readonly customers: Repository<Customer>,
    @InjectRepository(CpeDevice) private readonly devices: Repository<CpeDevice>,
    @InjectRepository(Splitter) private readonly splitters: Repository<Splitter>,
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

  createCustomer(organizationId: string, dto: CreateCustomerDto) {
    return this.customers.save(this.customers.create({ organizationId, ...dto }));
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
}
