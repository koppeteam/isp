import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Splitter } from '../fiber/splitter.entity';
import { CpeDevice } from './cpe-device.entity';
import { Customer } from './customer.entity';
import { Onu } from './onu.entity';
import { OnusController } from './onus.controller';
import { OnusService } from './onus.service';

@Module({
  imports: [TypeOrmModule.forFeature([Onu, Customer, CpeDevice, Splitter])],
  controllers: [OnusController],
  providers: [OnusService],
  exports: [TypeOrmModule, OnusService],
})
export class OnusModule {}
