import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { OltAccessProtocol, OltCredentialStatus, OltEventType } from '../../common/enums';
import { Onu } from '../onus/onu.entity';
import { OnuSyncSnapshot } from '../onus/onu-sync-snapshot.entity';
import { Organization } from '../organizations/organization.entity';
import { OnuHistory } from '../telemetry/onu-history.entity';
import { RxHistory } from '../telemetry/rx-history.entity';
import { AgentOltEventDto, AgentOltUserDto } from './dto/agent-olt-user.dto';
import { CreateOltCredentialDto } from './dto/create-olt-credential.dto';
import { CreateOltDto } from './dto/create-olt.dto';
import { CreatePonDto } from './dto/create-pon.dto';
import { OltCredential } from './olt-credential.entity';
import { OltEvent } from './olt-event.entity';
import { OltUser } from './olt-user.entity';
import { Olt } from './olt.entity';
import { buildStructuredSyncResponse, commandsForVendor, discoverVlanDetailCommands, parseOnusFromOutputs, parseOltMetadataFromOutputs, parsePonsFromOutputs, parseVlanMetadataFromOutputs } from './polling/olt-output.parser';
import { DiscoveredOnu, DiscoveredPon, OltConnectionProfile, OltSyncResult } from './polling/olt-polling.types';
import { runSshCommands, runSshConfigCommands, runSshConfigCommandsONUDetails } from './polling/ssh-olt-client';
import { Pon } from './pon.entity';
import { parseOnuState } from 'src/parser/onuParser/parseOnuState'
import { parseShowOnuInfo } from 'src/parser/onuParser/parseOnuInfo'
import { buildFailedSyncResponse, buildInProgressSyncResponse, buildUnavailableSyncResponse, buildSyncLockKey, getSyncErrorMessage, isTransientSyncError } from './sync-response.util';
import { cacheSuccesfulResponse, isValidSuccessfulResponsePayload, now } from './last-successful-response.util';

@Injectable()
export class OltsService {
  private readonly syncLocks = new Map<string, Promise<unknown>>();

  constructor(
    private readonly config: ConfigService,
    @InjectRepository(Olt) private readonly olts: Repository<Olt>,
    @InjectRepository(Pon) private readonly ponRepository: Repository<Pon>,
    @InjectRepository(OltCredential) private readonly credentials: Repository<OltCredential>,
    @InjectRepository(OltUser) private readonly oltUsers: Repository<OltUser>,
    @InjectRepository(OltEvent) private readonly oltEvents: Repository<OltEvent>,
    @InjectRepository(Organization) private readonly organizations: Repository<Organization>,
    @InjectRepository(Onu) private readonly onus: Repository<Onu>,
    @InjectRepository(OnuSyncSnapshot) private readonly onuSyncSnapshots: Repository<OnuSyncSnapshot>,
    @InjectRepository(OnuHistory) private readonly onuHistory: Repository<OnuHistory>,
    @InjectRepository(RxHistory) private readonly rxHistory: Repository<RxHistory>,
  ) {}

  list(organizationId: string) {
    return this.olts.find({ where: { organizationId }, order: { name: 'ASC' } });
  }

  create(organizationId: string, dto: CreateOltDto) {
    return this.olts.save(this.olts.create({ organizationId, ...dto }));
  }

  async createPon(organizationId: string, oltId: string, dto: CreatePonDto) {
    const olt = await this.olts.findOne({ where: { id: oltId, organizationId } });
    if (!olt) throw new NotFoundException('OLT not found');
    return this.ponRepository.save(this.ponRepository.create({ organizationId, oltId, ...dto }));
  }

  listPons(organizationId: string, oltId: string) {
    return this.ponRepository.find({ where: { organizationId, oltId }, order: { slot: 'ASC', port: 'ASC' } });
  }

  async detail(organizationId: string, oltId: string) {
    const olt = await this.olts.findOne({ where: { id: oltId, organizationId } });
    if (!olt) throw new NotFoundException('OLT not found');
    const [credentials, users, events, pons] = await Promise.all([
      this.credentials.find({ where: { organizationId, oltId }, order: { updatedAt: 'DESC' } }),
      this.oltUsers.find({ where: { organizationId, oltId }, order: { lastSeenAt: 'DESC' } }),
      this.oltEvents.find({ where: { organizationId, oltId }, order: { happenedAt: 'DESC' }, take: 100 }),
      this.listPons(organizationId, oltId),
    ]);
    return { olt, credentials: credentials.map((credential) => this.safeCredential(credential)), users, events, pons };
  }

  async details(organizationId: string) {
    const olts = await this.list(organizationId);
    return Promise.all(olts.map((olt) => this.detail(organizationId, olt.id)));
  }

  async bootstrapDetails() {
    if (this.config.get<string>('app.nodeEnv') === 'production') {
      throw new ForbiddenException('Bootstrap endpoint not available in production');
    }

    const orgSlug = this.config.getOrThrow<string>('app.initialOrgSlug');
    let organization = await this.organizations.findOne({ where: { slug: orgSlug } });
    if (!organization) {
      organization = await this.organizations.save(
        this.organizations.create({ name: this.config.get<string>('app.initialOrgName') ?? orgSlug, slug: orgSlug, isActive: true }),
      );
    }

    const oltName = this.config.get<string>('app.initialOltName');
    const managementIp = this.config.get<string>('app.initialOltManagementIp');
    let olt = await this.olts.findOne({ where: { organizationId: organization.id, managementIp } });
    if (!olt) {
      olt = await this.olts.save(
        this.olts.create({
          organizationId: organization.id,
          name: oltName ?? 'Initial OLT',
          vendor: (this.config.get<string>('app.initialOltVendor') ?? 'other') as any,
          model: this.config.get<string>('app.initialOltModel') ?? '',
          managementIp: managementIp ?? '',
          pollingProfile: {},
        }),
      );
    }

    const username = this.config.get<string>('app.initialOltUsername');
    const password = this.config.get<string>('app.initialOltPassword');
    if (username && password) {
      const existing = await this.credentials.findOne({ where: { organizationId: organization.id, oltId: olt.id, username } });
      if (!existing) {
        await this.credentials.save(
          this.credentials.create({
            organizationId: organization.id,
            oltId: olt.id,
            label: this.config.get<string>('app.initialOltCredentialLabel') ?? 'Initial OLT Cred',
            protocol: (this.config.get<string>('app.initialOltProtocol') ?? 'ssh') as any,
            port: Number(this.config.get<string>('app.initialOltPort')) || 22,
            username,
            passwordSecret: this.encryptSecret(password),
            enablePasswordSecret: this.config.get<string>('app.initialOltEnablePassword') ? this.encryptSecret(this.config.get<string>('app.initialOltEnablePassword')!) : undefined,
            status: OltCredentialStatus.Unknown,
          }),
        );
      }
    }

    const detail = await this.detail(organization.id, olt.id);
    return [detail];
  }

  async bootstrapSync() {
    if (this.config.get<string>('app.nodeEnv') === 'production') {
      throw new ForbiddenException('Bootstrap endpoint not available in production');
    }

    const orgSlug = this.config.getOrThrow<string>('app.initialOrgSlug');
    let organization = await this.organizations.findOne({ where: { slug: orgSlug } });
    if (!organization) {
      organization = await this.organizations.save(
        this.organizations.create({ name: this.config.get<string>('app.initialOrgName') ?? orgSlug, slug: orgSlug, isActive: true }),
      );
    }

    const oltName = this.config.get<string>('app.initialOltName');
    const managementIp = this.config.get<string>('app.initialOltManagementIp');
    let olt = await this.olts.findOne({ where: { organizationId: organization.id, managementIp } });
    if (!olt) {
      olt = await this.olts.save(
        this.olts.create({
          organizationId: organization.id,
          name: oltName ?? 'Initial OLT',
          vendor: (this.config.get<string>('app.initialOltVendor') ?? 'other') as any,
          model: this.config.get<string>('app.initialOltModel') ?? '',
          managementIp: managementIp ?? '',
          pollingProfile: {},
        }),
      );
    }

    const username = this.config.get<string>('app.initialOltUsername');
    const password = this.config.get<string>('app.initialOltPassword');
    if (username && password) {
      const credentialData = {
        organizationId: organization.id,
        oltId: olt.id,
        label: this.config.get<string>('app.initialOltCredentialLabel') ?? 'Initial OLT Cred',
        protocol: (this.config.get<string>('app.initialOltProtocol') ?? 'ssh') as any,
        port: Number(this.config.get<string>('app.initialOltPort')) || 22,
        username,
        passwordSecret: this.encryptSecret(password),
        enablePasswordSecret: this.config.get<string>('app.initialOltEnablePassword') ? this.encryptSecret(this.config.get<string>('app.initialOltEnablePassword')!) : undefined,
        status: OltCredentialStatus.Unknown,
      };
      const existing = await this.credentials.findOne({ where: { organizationId: organization.id, oltId: olt.id, username } });
      if (existing) {
        await this.credentials.update(existing.id, credentialData);
      } else {
        await this.credentials.save(this.credentials.create(credentialData));
      }
    }

    try {
      await this.sync(organization.id, olt.id);
    } catch (error) {
      // If sync fails (e.g., OLT unreachable), still return the OLT detail with error status
      // This allows the frontend to proceed with the bootstrapped OLT even if live sync isn't possible
    }

    const detail = await this.detail(organization.id, olt.id);
    try {
      const configCommand = await this.configCommands(organization.id, olt.id);
      const rawONUState = configCommand.ConfigCommand?.['show onu state'] ?? '';
      const rawONUInfo = configCommand.ConfigCommand?.['show onu info'] ?? '';
      const onuInfo = rawONUInfo ? parseShowOnuInfo(rawONUInfo) : [];
      const OnuState = rawONUState ? parseOnuState(rawONUState) : {};
      const onuDetails = onuInfo.length ? await this.getONUDetails(organization.id, olt.id, onuInfo) : [];

      const payload = cacheSuccesfulResponse(OnuState, onuInfo, onuDetails, now());
      if (payload) {
        await this.storeLastSuccessfulResponse(organization.id, olt.id, payload);
        return [payload];
      }
      return [{ OnuState, onuInfo, onuDetails }];
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown config command error';
      return [{
        error: message,
      }];
    }
  }

  async sync(organizationId: string, oltId: string): Promise<OltSyncResult | { status: string; code: string; message: string; organizationId: string; oltId: string }> {
    const lockKey = buildSyncLockKey(organizationId, oltId);
    const existing = this.syncLocks.get(lockKey);
    if (existing) {
      return buildInProgressSyncResponse(organizationId, oltId);
    }

    const runSync = async () => {
      const credential = await this.activeCredential(organizationId, oltId);
      if (!credential.olt) throw new NotFoundException('OLT not found');
      if (credential.protocol !== OltAccessProtocol.Ssh) {
        throw new BadRequestException('Live polling currently supports SSH credentials. Add an SSH credential for this OLT.');
      }

      const startedAt = new Date();
      await this.recordEvent({
        organizationId,
        oltId,
        type: OltEventType.PollStarted,
        title: `OLT poll started`,
        message: `Polling ${credential.olt.name} at ${credential.olt.managementIp}`,
        happenedAt: startedAt.toISOString(),
        context: { protocol: credential.protocol, username: credential.username },
      });

      try {
        const profile = this.connectionProfile(credential);
        const commands = commandsForVendor(credential.olt.vendor, credential.olt.pollingProfile);
        const commandOutputs = await runSshCommands(profile, commands);
        const configCommandResult = await this.configCommands(organizationId, oltId);
        const vlanCommands = discoverVlanDetailCommands(commandOutputs['show interface vlan'] ?? '');
        const vlanOutputs = vlanCommands.length ? await runSshCommands(profile, vlanCommands) : {};
        const combinedOutputs = { ...commandOutputs, ...vlanOutputs };
        const oltMetadata = parseOltMetadataFromOutputs(combinedOutputs);
        const discovered = parseOnusFromOutputs(combinedOutputs);
        const parsedPons = parsePonsFromOutputs(combinedOutputs);
        const vlanMetadata = parseVlanMetadataFromOutputs(vlanOutputs);
        const structuredResponse = buildStructuredSyncResponse(combinedOutputs, discovered, parsedPons);

        await this.olts.update(oltId, {
          metadata: { ...(credential.olt.metadata ?? {}), ...oltMetadata, vlanMetadata, structuredResponse } as any,
        });

        const synced = await this.syncDiscoveredOnus(organizationId, oltId, discovered, startedAt);
        const createdPons = await this.syncDiscoveredPons(organizationId, oltId, parsedPons);

        await this.credentials.update(credential.id, {
          status: OltCredentialStatus.Active,
          lastAuthAt: new Date(),
          lastAuthFailedAt: null as any,
          lastError: null as any,
        });
        await this.recordEvent({
          organizationId,
          oltId,
          type: OltEventType.CredentialAuthOk,
          title: `OLT credential authenticated`,
          message: `Credential ${credential.label} authenticated successfully.`,
          happenedAt: new Date().toISOString(),
          context: { username: credential.username },
        });
        await this.recordEvent({
          organizationId,
          oltId,
          type: OltEventType.PollCompleted,
          title: `OLT poll completed`,
          message: `Discovered ${discovered.length} ONU records and synced ${synced.upserted} ONUs. Discovered ${createdPons} PONs.`,
          happenedAt: new Date().toISOString(),
          context: {
            commands,
            discovered: discovered.length,
            parsedPons: parsedPons.length,
            createdPons,
            createdOnus: synced.createdOnus,
            updatedOnus: synced.updatedOnus,
            upserted: synced.upserted,
          },
        });

        const payload = cacheSuccesfulResponse(
          this.normalizeOltSyncResult(oltId, startedAt, commands, commandOutputs, { ...oltMetadata, commandConfig: configCommandResult }, structuredResponse, discovered, parsedPons, createdPons, synced.createdOnus, synced.updatedOnus).onusByIndex as unknown as Record<string, unknown>,
          discovered.map((item) => ({
            onuIndex: item.onuIndex,
            serialNumber: item.serialNumber,
            slot: item.slot,
            pon: item.port,
            status: item.status,
          })),
          discovered.map((item) => ({
            onuIndex: item.onuIndex,
            serialNumber: item.serialNumber,
          })),
          now(),
        );
        if (payload) {
          await this.storeLastSuccessfulResponse(organizationId, oltId, payload);
        }

        return this.normalizeOltSyncResult(oltId, startedAt, commands, commandOutputs, { ...oltMetadata, commandConfig: configCommandResult }, structuredResponse, discovered, parsedPons, createdPons, synced.createdOnus, synced.updatedOnus);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown OLT polling error';
        if (isTransientSyncError(error)) {
          await this.credentials.update(credential.id, {
            status: OltCredentialStatus.AuthFailed,
            lastAuthFailedAt: new Date(),
            lastError: getSyncErrorMessage(error),
          });
          await this.recordEvent({
            organizationId,
            oltId,
            type: OltEventType.CredentialAuthFailed,
            title: `OLT poll unavailable`,
            message: getSyncErrorMessage(error, 'OLT sync could not connect to the device.'),
            happenedAt: new Date().toISOString(),
            context: { username: credential.username, error: message },
          });
          throw new BadRequestException(buildUnavailableSyncResponse(organizationId, oltId, error).message);
        }

        await this.credentials.update(credential.id, {
          status: OltCredentialStatus.AuthFailed,
          lastAuthFailedAt: new Date(),
          lastError: message,
        });
        await this.recordEvent({
          organizationId,
          oltId,
          type: OltEventType.CredentialAuthFailed,
          title: `OLT poll failed`,
          message,
          happenedAt: new Date().toISOString(),
          context: { username: credential.username },
        });
        throw new BadRequestException(buildFailedSyncResponse(organizationId, oltId, message).message);
      } finally {
        this.syncLocks.delete(lockKey);
      }
    };

    const syncPromise = runSync();
    this.syncLocks.set(lockKey, syncPromise);
    return syncPromise;
  }

  async fetchLastSuccessful(organizationId: string, oltId: string) {
    const snapshot = await this.onuSyncSnapshots.findOne({ where: { organizationId }, order: { updatedAt: 'DESC' } });
    const stored = snapshot?.response as unknown;
    const cachedEntries = Array.isArray(stored) ? stored : [];
    const cached = cachedEntries[0] as Record<string, unknown> | undefined;
    if (!cached || !isValidSuccessfulResponsePayload(cached)) {
      return [];
    }

    return [cached];
  }

  async addCredential(organizationId: string, oltId: string, dto: CreateOltCredentialDto) {
    const olt = await this.olts.findOne({ where: { id: oltId, organizationId } });
    if (!olt) throw new NotFoundException('OLT not found');
    const credential = await this.credentials.save(
      this.credentials.create({
        organizationId,
        oltId,
        label: dto.label,
        protocol: dto.protocol,
        port: dto.port ?? (dto.protocol === 'telnet' ? 23 : 22),
        username: dto.username,
        passwordSecret: this.encryptSecret(dto.password),
        enablePasswordSecret: dto.enablePassword ? this.encryptSecret(dto.enablePassword) : undefined,
        status: OltCredentialStatus.Unknown,
      }),
    );
    return this.safeCredential(credential);
  }

  async configCommands(organizationId: string, oltId: string) {
    const credential = await this.activeCredential(organizationId, oltId);
    if (!credential.olt) throw new NotFoundException('OLT not found');
    if (credential.protocol !== OltAccessProtocol.Ssh) {
      throw new BadRequestException('Config commands currently support SSH credentials. Add an SSH credential for this OLT.');
    }

    return runSshConfigCommands(this.connectionProfile(credential));
  }

    async getONUDetails(organizationId: string, oltId: string, onuInfo: any) {
    const credential = await this.activeCredential(organizationId, oltId);
    if (!credential.olt) throw new NotFoundException('OLT not found');
    if (credential.protocol !== OltAccessProtocol.Ssh) {
      throw new BadRequestException('Config commands currently support SSH credentials. Add an SSH credential for this OLT.');
    }

    return runSshConfigCommandsONUDetails(this.connectionProfile(credential), onuInfo);
  }

  async agentConfigs(organizationId: string) {
    const rows = await this.credentials
      .createQueryBuilder('credential')
      .addSelect('credential.passwordSecret')
      .addSelect('credential.enablePasswordSecret')
      .leftJoinAndSelect('credential.olt', 'olt')
      .where('credential.organizationId = :organizationId', { organizationId })
      .andWhere('credential.status != :disabled', { disabled: OltCredentialStatus.Disabled })
      .getMany();
    return rows.map((credential) => ({
      oltId: credential.oltId,
      name: credential.olt.name,
      vendor: credential.olt.vendor,
      model: credential.olt.model,
      managementIp: credential.olt.managementIp,
      protocol: credential.protocol,
      port: credential.port,
      username: credential.username,
      password: this.decryptSecret(credential.passwordSecret),
      enablePassword: credential.enablePasswordSecret ? this.decryptSecret(credential.enablePasswordSecret) : undefined,
    }));
  }

  async upsertOltUser(dto: AgentOltUserDto) {
    const existing = await this.oltUsers.findOne({
      where: { organizationId: dto.organizationId, oltId: dto.oltId, username: dto.username },
    });
    const user = this.oltUsers.create({
      ...(existing ?? {}),
      organizationId: dto.organizationId,
      oltId: dto.oltId,
      username: dto.username,
      privilege: dto.privilege,
      sourceAddress: dto.sourceAddress,
      status: dto.status,
      lastLoginAt: dto.lastLoginAt ? new Date(dto.lastLoginAt) : existing?.lastLoginAt,
      lastSeenAt: new Date(dto.seenAt),
      raw: dto.raw ?? {},
    });
    const saved = await this.oltUsers.save(user);
    await this.recordEvent({
      organizationId: dto.organizationId,
      oltId: dto.oltId,
      type: existing && existing.status !== dto.status ? OltEventType.UserStatusChanged : OltEventType.UserSeen,
      title: existing && existing.status !== dto.status ? `OLT user ${dto.username} status changed` : `OLT user ${dto.username} seen`,
      message: `User ${dto.username} is ${dto.status}`,
      happenedAt: dto.seenAt,
      context: { username: dto.username, previousStatus: existing?.status, currentStatus: dto.status },
    } as AgentOltEventDto);
    return saved;
  }

  recordEvent(dto: AgentOltEventDto) {
    return this.oltEvents.save(
      this.oltEvents.create({
        organizationId: dto.organizationId,
        oltId: dto.oltId,
        type: dto.type,
        title: dto.title,
        message: dto.message,
        context: dto.context ?? {},
        happenedAt: new Date(dto.happenedAt),
      }),
    );
  }

  private safeCredential(credential: OltCredential) {
    return {
      id: credential.id,
      organizationId: credential.organizationId,
      oltId: credential.oltId,
      label: credential.label,
      protocol: credential.protocol,
      port: credential.port,
      username: credential.username,
      status: credential.status,
      lastAuthAt: credential.lastAuthAt,
      lastAuthFailedAt: credential.lastAuthFailedAt,
      lastError: credential.lastError,
      createdAt: credential.createdAt,
      updatedAt: credential.updatedAt,
    };
  }

  private async activeCredential(organizationId: string, oltId: string) {
    const credential = await this.credentials
      .createQueryBuilder('credential')
      .addSelect('credential.passwordSecret')
      .addSelect('credential.enablePasswordSecret')
      .leftJoinAndSelect('credential.olt', 'olt')
      .where('credential.organizationId = :organizationId', { organizationId })
      .andWhere('credential.oltId = :oltId', { oltId })
      .andWhere('credential.status != :disabled', { disabled: OltCredentialStatus.Disabled })
      .orderBy(
        `CASE credential.status WHEN '${OltCredentialStatus.Active}' THEN 0 WHEN '${OltCredentialStatus.Unknown}' THEN 1 ELSE 2 END`,
        'ASC',
      )
      .addOrderBy('credential.updatedAt', 'DESC')
      .getOne();

    if (!credential) throw new NotFoundException('No active OLT credential found');
    return credential;
  }

  private connectionProfile(credential: OltCredential): OltConnectionProfile {
    return {
      oltId: credential.oltId,
      organizationId: credential.organizationId,
      vendor: credential.olt.vendor,
      model: credential.olt.model,
      host: credential.olt.managementIp,
      protocol: credential.protocol,
      port: credential.port,
      username: credential.username,
      password: this.decryptSecret(credential.passwordSecret),
      enablePassword: credential.enablePasswordSecret ? this.decryptSecret(credential.enablePasswordSecret) : undefined,
      pollingProfile: credential.olt.pollingProfile,
    };
  }

  private async storeLastSuccessfulResponse(organizationId: string, oltId: string, payload: Record<string, unknown>) {
    const existing = await this.onuSyncSnapshots.findOne({ where: { organizationId } });
    const snapshot = existing ?? this.onuSyncSnapshots.create({ organizationId, response: [payload] });
    snapshot.response = [payload];
    await this.onuSyncSnapshots.save(snapshot);
  }

  private async syncDiscoveredOnus(organizationId: string, oltId: string, discovered: DiscoveredOnu[], sampledAt: Date) {
    let createdPons = 0;
    let createdOnus = 0;
    let updatedOnus = 0;
    const ponsByLocation = new Map<string, Pon>();

    for (const item of discovered) {
      const ponKey = `${item.slot}/${item.port}`;
      let pon = ponsByLocation.get(ponKey);
      if (!pon) {
        const result = await this.findOrCreatePon(organizationId, oltId, item.slot, item.port);
        pon = result.pon;
        if (result.created) createdPons += 1;
        ponsByLocation.set(ponKey, pon);
      }

      const existing = await this.onus.findOne({ where: { organizationId, serialNumber: item.serialNumber } });
      const onu = this.onus.create({
        ...(existing ?? {}),
        organizationId,
        ponId: pon.id,
        serialNumber: item.serialNumber,
        onuIndex: item.onuIndex ?? existing?.onuIndex,
        status: item.status,
        lastRxPower: item.rxPower === undefined ? existing?.lastRxPower : item.rxPower.toFixed(2),
        lastSeenAt: sampledAt,
        metadata: {
          ...(existing?.metadata ?? {}),
          ...(item.metadata ?? {}),
          discoveredFromOltId: oltId,
          lastPollRaw: item.raw,
        },
      });
      const saved = await this.onus.save(onu);
      if (existing) updatedOnus += 1;
      else createdOnus += 1;

      await this.onuHistory.insert({
        organizationId,
        onuId: saved.id,
        status: item.status,
        rxPower: item.rxPower === undefined ? undefined : item.rxPower.toFixed(2),
        raw: item.raw as never,
        sampledAt,
      });
      if (item.rxPower !== undefined) {
        await this.rxHistory.insert({
          organizationId,
          onuId: saved.id,
          rxPower: item.rxPower.toFixed(2),
          sampledAt,
        });
      }
    }

    return { createdPons, createdOnus, updatedOnus, upserted: createdOnus + updatedOnus };
  }

  private async syncDiscoveredPons(organizationId: string, oltId: string, discovered: DiscoveredPon[]) {
    let createdPons = 0;

    for (const item of discovered) {
      const existing = await this.ponRepository.findOne({ where: { organizationId, oltId, slot: item.slot, port: item.port } });
      if (!existing) {
        await this.ponRepository.save(
          this.ponRepository.create({
            organizationId,
            oltId,
            slot: item.slot,
            port: item.port,
            label: item.label ?? `Discovered PON ${item.slot}/${item.port}`,
            metadata: item.metadata ?? {},
          }),
        );
        createdPons += 1;
      } else if (item.label || item.metadata) {
        await this.ponRepository.update(existing.id, {
          label: item.label ?? existing.label,
          metadata: { ...(existing.metadata ?? {}), ...(item.metadata ?? {}) } as any,
        });
      }
    }

    return createdPons;
  }

  private async findOrCreatePon(organizationId: string, oltId: string, slot: number, port: number) {
    const existing = await this.ponRepository.findOne({ where: { organizationId, oltId, slot, port } });
    if (existing) return { pon: existing, created: false };

    const pon = await this.ponRepository.save(
      this.ponRepository.create({
        organizationId,
        oltId,
        slot,
        port,
        label: slot === 0 && port === 0 ? 'Discovered PON' : `PON ${slot}/${port}`,
        metadata: {},
      }),
    );
    return { pon, created: true };
  }

  private normalizeOltSyncResult(
    oltId: string,
    sampledAt: Date,
    commands: string[],
    commandOutputs: Record<string, string>,
    metadata: Record<string, unknown>,
    structuredResponse: ReturnType<typeof buildStructuredSyncResponse>,
    discoveredOnus: DiscoveredOnu[],
    discoveredPons: DiscoveredPon[],
    createdPons: number,
    createdOnus: number,
    updatedOnus: number,
  ): OltSyncResult {
    const onusBySerial = discoveredOnus.reduce<Record<string, DiscoveredOnu>>((acc, onu) => {
      acc[onu.serialNumber] = onu;
      return acc;
    }, {});

    const onusByIndex = discoveredOnus.reduce<Record<string, DiscoveredOnu>>((acc, onu) => {
      if (onu.onuIndex) acc[onu.onuIndex] = onu;
      return acc;
    }, {});

    const ponsByLocation = discoveredPons.reduce<Record<string, DiscoveredPon>>((acc, pon) => {
      acc[`${pon.slot}/${pon.port}`] = pon;
      return acc;
    }, {});

    return {
      oltId,
      sampledAt: sampledAt.toISOString(),
      commands,
      metadata,
      commandOutputs,
      structuredResponse,
      onus: discoveredOnus,
      onusBySerial,
      onusByIndex,
      pons: discoveredPons,
      ponsByLocation,
      createdPons,
      createdOnus,
      updatedOnus,
      parsedPons: discoveredPons.length,
      upserted: createdOnus + updatedOnus,
    };
  }

  private encryptionKey() {
    return createHash('sha256')
      .update(this.config.getOrThrow<string>('app.oltCredentialEncryptionKey'))
      .digest();
  }

  private encryptSecret(value: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.encryptionKey(), iv);
    const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return `${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${encrypted.toString('base64')}`;
  }

  private decryptSecret(value: string) {
    const [iv, tag, encrypted] = value.split(':');
    const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey(), Buffer.from(iv, 'base64'));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(encrypted, 'base64')), decipher.final()]).toString('utf8');
  }
}
