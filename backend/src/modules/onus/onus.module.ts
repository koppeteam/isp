import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Splitter } from '../fiber/splitter.entity';
import { Organization } from '../organizations/organization.entity';
import { CpeDevice } from './cpe-device.entity';
import { Customer } from './customer.entity';
import { Onu } from './onu.entity';
import { OnuSyncSnapshot } from './onu-sync-snapshot.entity';
import { OnusController } from './onus.controller';
import { OnusService } from './onus.service';
import { TopologyDevice } from './topology-device.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Onu, Customer, CpeDevice, Splitter, TopologyDevice, OnuSyncSnapshot, Organization])],
  controllers: [OnusController],
  providers: [OnusService],
  exports: [TypeOrmModule, OnusService],
})
export class OnusModule {}
