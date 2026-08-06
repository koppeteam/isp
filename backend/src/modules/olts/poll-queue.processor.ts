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
      const result = await this.oltsService.sync(organizationId, oltId);
      if (result && typeof result === 'object' && 'status' in result && (result as { status?: string }).status === 'in_progress') {
        this.logger.warn(`Skipping poll job for OLT ${oltId}: another sync is already running.`);
        return;
      }
      this.logger.log(`Completed poll job for OLT ${oltId}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.warn(`Poll job skipped for OLT ${oltId}: ${msg}`);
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
