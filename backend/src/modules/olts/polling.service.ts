import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OltsService } from './olts.service';
import { PollQueueService } from './poll-queue.service';
import { Organization } from '../organizations/organization.entity';

@Injectable()
export class PollingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PollingService.name);
  private interval?: NodeJS.Timeout;
  private running = false;

  

  async onModuleInit() {
    const env = this.config.get<string>('app.nodeEnv');
    const intervalMs = Number(this.config.get<number>('app.oltPollIntervalMs') ?? 600000);
    const concurrency = Number(this.config.get<number>('app.oltPollConcurrency') ?? 3);

    if (env === 'production') {
      this.logger.warn('OLT polling service is enabled in production; ensure this is intended');
    } else {
      this.logger.log(`Starting OLT polling service: interval=${intervalMs}ms concurrency=${concurrency}`);
    }

    // run immediately and then on interval
    void this.runOnce(concurrency).catch((e) => this.logger.error('Initial OLT polling error', e));
    this.interval = setInterval(() => void this.runOnce(concurrency), intervalMs);
  }

  constructor(
    private readonly config: ConfigService,
    private readonly oltsService: OltsService,
    private readonly pollQueue: PollQueueService,
    @InjectRepository(Organization) private readonly organizations: Repository<Organization>,
  ) {}

  async runOnce(concurrency: number) {
    if (this.running) return;
    this.running = true;
    try {
      const orgs = await this.organizations.find();
      const tasks: Array<{ organizationId: string; oltId: string }> = [];
      for (const org of orgs) {
        const olts = await this.oltsService.list(org.id as string);
        for (const olt of olts) tasks.push({ organizationId: org.id as string, oltId: olt.id });
      }

      this.logger.log(`Polling ${tasks.length} OLT(s)`);

      // enqueue jobs to background queue instead of running sync inline
      for (const task of tasks) {
        try {
          await this.pollQueue.enqueue(task.organizationId, task.oltId);
          this.logger.log(`Enqueued poll job for OLT ${task.oltId} org ${task.organizationId}`);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          this.logger.warn(`Failed to enqueue poll job for OLT ${task.oltId} for org ${task.organizationId}: ${msg}`);
        }
      }
    } finally {
      this.running = false;
    }
  }

  onModuleDestroy() {
    if (this.interval) clearInterval(this.interval);
    this.logger.log('Stopped OLT polling service');
  }
}
