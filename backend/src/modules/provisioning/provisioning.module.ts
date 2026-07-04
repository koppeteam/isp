import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OltsModule } from '../olts/olts.module';
import { Organization } from '../organizations/organization.entity';
import { User } from '../users/user.entity';
import { ProvisioningService } from './provisioning.service';

@Module({
  imports: [TypeOrmModule.forFeature([Organization, User]), OltsModule],
  providers: [ProvisioningService],
})
export class ProvisioningModule {}
