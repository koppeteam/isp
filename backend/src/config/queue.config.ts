import { registerAs } from '@nestjs/config';

export default registerAs('queue', () => ({
  redisHost: process.env.REDIS_HOST,
  redisPort: Number(process.env.REDIS_PORT ?? 6379),
  rabbitMqUrl: process.env.RABBITMQ_URL,
}));
