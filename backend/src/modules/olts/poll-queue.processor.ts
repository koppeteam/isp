import { Job, Worker } from 'bullmq';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OltsService } from './olts.service';

@Injectable()
export class PollQueueProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PollQueueProcessor.name);
  private worker?: Worker;

  constructor(private readonly oltsService: OltsService, private readonly config: ConfigService) {}

  onModuleInit() {
    const host = this.config.get<string>('queue.redisHost') ?? '127.0.0.1';
    const port = Number(this.config.get<number>('queue.redisPort') ?? 6379);
    this.worker = new Worker(
      'olt-poll',
      async (job: Job) => this.handlePoll(job),
      { connection: { host, port } },
    );
    this.worker.on('completed', (job) => this.logger.log(`Job ${job.id} completed`));
    this.worker.on('failed', (job, err) => this.logger.error(`Job ${job?.id} failed: ${err?.message ?? err}`));
    this.logger.log('OLT poll worker started');
  }

  async handlePoll(job: Job) {
    const { organizationId, oltId } = job.data as { organizationId: string; oltId: string };
    this.logger.log(`Processing poll job for OLT ${oltId} org ${organizationId}`);
    try {
      await this.oltsService.sync(organizationId, oltId);
      this.logger.log(`Completed poll job for OLT ${oltId}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Poll job failed for OLT ${oltId}: ${msg}`);
      throw err;
    }
  }

  async onModuleDestroy() {
    if (this.worker) {
      await this.worker.close();
      this.logger.log('OLT poll worker stopped');
    }
  }
}

export default PollQueueProcessor;
