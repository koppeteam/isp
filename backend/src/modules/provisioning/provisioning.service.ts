import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { OltAccessProtocol, OltVendor, UserRole } from '../../common/enums';
import { OltsService } from '../olts/olts.service';
import { Organization } from '../organizations/organization.entity';
import { User } from '../users/user.entity';

@Injectable()
export class ProvisioningService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ProvisioningService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectRepository(Organization) private readonly organizations: Repository<Organization>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly olts: OltsService,
  ) {}

  async onApplicationBootstrap() {
    const orgName = this.config.get<string>('app.initialOrgName');
    const orgSlug = this.config.get<string>('app.initialOrgSlug');
    const adminName = this.config.get<string>('app.initialAdminName');
    const adminEmail = this.config.get<string>('app.initialAdminEmail');
    const adminPassword = this.config.get<string>('app.initialAdminPassword');
    if (!orgName || !orgSlug || !adminName || !adminEmail || !adminPassword) return;

    let organization = await this.organizations.findOne({ where: { slug: orgSlug } });
    if (!organization) {
      organization = await this.organizations.save(this.organizations.create({ name: orgName, slug: orgSlug }));
      this.logger.log(`Created initial organization ${orgSlug}`);
    }

    const existingAdmin = await this.users.findOne({
      where: { organizationId: organization.id, email: adminEmail },
    });
    if (!existingAdmin) {
      await this.users.save(
        this.users.create({
          organizationId: organization.id,
          name: adminName,
          email: adminEmail,
          passwordHash: await bcrypt.hash(adminPassword, 12),
          roles: [UserRole.Owner, UserRole.Admin],
        }),
      );
      this.logger.log(`Created initial admin ${adminEmail}`);
    }

    await this.provisionInitialOlt(organization.id);
  }

  private async provisionInitialOlt(organizationId: string) {
    const name = this.config.get<string>('app.initialOltName');
    const vendor = this.config.get<OltVendor>('app.initialOltVendor');
    const model = this.config.get<string>('app.initialOltModel');
    const managementIp = this.config.get<string>('app.initialOltManagementIp');
    const username = this.config.get<string>('app.initialOltUsername');
    const password = this.config.get<string>('app.initialOltPassword');
    if (!name || !vendor || !model || !managementIp || !username || !password) return;

    const existing = (await this.olts.list(organizationId)).find((olt) => olt.managementIp === managementIp);
    const olt =
      existing ??
      (await this.olts.create(organizationId, {
        name,
        vendor,
        model,
        managementIp,
      }));

    const detail = await this.olts.detail(organizationId, olt.id);
    if (detail.credentials.some((credential) => credential.username === username)) return;

    await this.olts.addCredential(organizationId, olt.id, {
      label: this.config.get<string>('app.initialOltCredentialLabel') || 'Initial SSH',
      protocol: this.config.get<OltAccessProtocol>('app.initialOltProtocol') || OltAccessProtocol.Ssh,
      port: Number(this.config.get<string>('app.initialOltPort') || 22),
      username,
      password,
      enablePassword: this.config.get<string>('app.initialOltEnablePassword') || undefined,
    });
    this.logger.log(`Created initial OLT ${managementIp} with credential ${username}`);
  }
}
