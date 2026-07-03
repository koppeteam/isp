import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateRadiusSessionDto } from './dto/create-radius-session.dto';
import { RadiusSession } from './radius-session.entity';

@Injectable()
export class RadiusService {
  constructor(@InjectRepository(RadiusSession) private readonly sessions: Repository<RadiusSession>) {}

  lastSession(organizationId: string, username: string) {
    return this.sessions.findOne({
      where: { organizationId, username },
      order: { startedAt: 'DESC' },
    });
  }

  create(organizationId: string, dto: CreateRadiusSessionDto) {
    return this.sessions.save(
      this.sessions.create({
        organizationId,
        ...dto,
        startedAt: new Date(dto.startedAt),
        stoppedAt: dto.stoppedAt ? new Date(dto.stoppedAt) : undefined,
        raw: dto.raw ?? {},
      }),
    );
  }
}
