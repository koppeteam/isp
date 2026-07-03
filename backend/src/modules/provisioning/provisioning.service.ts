import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Organization } from '../organizations/organization.entity';
import { User } from '../users/user.entity';

@Injectable()
export class ProvisioningService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ProvisioningService.name);

  constructor(
    private readonly config: ConfigService,
    @InjectRepository(Organization) private readonly organizations: Repository<Organization>,
    @InjectRepository(User) private readonly users: Repository<User>,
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
    if (existingAdmin) return;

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
}
