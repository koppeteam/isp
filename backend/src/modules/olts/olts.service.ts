import { Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { OltCredentialStatus, OltEventType } from '../../common/enums';
import { AgentOltEventDto, AgentOltUserDto } from './dto/agent-olt-user.dto';
import { CreateOltCredentialDto } from './dto/create-olt-credential.dto';
import { CreateOltDto } from './dto/create-olt.dto';
import { CreatePonDto } from './dto/create-pon.dto';
import { OltCredential } from './olt-credential.entity';
import { OltEvent } from './olt-event.entity';
import { OltUser } from './olt-user.entity';
import { Olt } from './olt.entity';
import { Pon } from './pon.entity';

@Injectable()
export class OltsService {
  constructor(
    private readonly config: ConfigService,
    @InjectRepository(Olt) private readonly olts: Repository<Olt>,
    @InjectRepository(Pon) private readonly ponRepository: Repository<Pon>,
    @InjectRepository(OltCredential) private readonly credentials: Repository<OltCredential>,
    @InjectRepository(OltUser) private readonly oltUsers: Repository<OltUser>,
    @InjectRepository(OltEvent) private readonly oltEvents: Repository<OltEvent>,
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
