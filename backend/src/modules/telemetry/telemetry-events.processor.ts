import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';

@Processor('telemetry-events')
export class TelemetryEventsProcessor extends WorkerHost {
  private readonly logger = new Logger(TelemetryEventsProcessor.name);

  async process(job: Job) {
    if (job.name === 'onu-sample-ingested') {
      this.logger.debug(`Processed telemetry event ${job.id}`);
    }
  }
}
