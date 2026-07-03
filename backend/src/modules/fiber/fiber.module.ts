import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FiberController } from './fiber.controller';
import { FiberRoute } from './fiber-route.entity';
import { FiberService } from './fiber.service';
import { JointBox } from './joint-box.entity';
import { Splitter } from './splitter.entity';

@Module({
  imports: [TypeOrmModule.forFeature([FiberRoute, Splitter, JointBox])],
  controllers: [FiberController],
  providers: [FiberService],
})
export class FiberModule {}
