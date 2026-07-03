import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateFiberRouteDto } from './dto/create-fiber-route.dto';
import { CreateJointBoxDto } from './dto/create-joint-box.dto';
import { CreateSplitterDto } from './dto/create-splitter.dto';
import { FiberRoute } from './fiber-route.entity';
import { JointBox } from './joint-box.entity';
import { Splitter } from './splitter.entity';

@Injectable()
export class FiberService {
  constructor(
    @InjectRepository(FiberRoute) private readonly routes: Repository<FiberRoute>,
    @InjectRepository(Splitter) private readonly splitters: Repository<Splitter>,
    @InjectRepository(JointBox) private readonly jointBoxes: Repository<JointBox>,
  ) {}

  async topology(organizationId: string) {
    const [routes, splitters, jointBoxes] = await Promise.all([
      this.routes.find({ where: { organizationId }, order: { name: 'ASC' } }),
      this.splitters.find({ where: { organizationId }, order: { name: 'ASC' } }),
      this.jointBoxes.find({ where: { organizationId }, order: { name: 'ASC' } }),
    ]);
    return { routes, splitters, jointBoxes };
  }

  createRoute(organizationId: string, dto: CreateFiberRouteDto) {
    return this.routes.save(this.routes.create({ organizationId, ...dto }));
  }

  createSplitter(organizationId: string, dto: CreateSplitterDto) {
    return this.splitters.save(this.splitters.create({ organizationId, ...dto }));
  }

  createJointBox(organizationId: string, dto: CreateJointBoxDto) {
    return this.jointBoxes.save(this.jointBoxes.create({ organizationId, ...dto, hasLoop: dto.hasLoop ?? false }));
  }
}
