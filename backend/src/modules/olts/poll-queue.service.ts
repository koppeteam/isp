import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

@Injectable()
export class PollQueueService {
  constructor(@InjectQueue('olt-poll') private readonly queue: Queue) {}

  async enqueue(organizationId: string, oltId: string) {
    await this.queue.add('poll', { organizationId, oltId }, { removeOnComplete: true, attempts: 2 });
  }
}

export default PollQueueService;
