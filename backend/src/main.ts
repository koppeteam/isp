import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { config as loadEnv } from 'dotenv';
import { AppModule } from './app.module';
import { initializeDevOrganizationId } from './common/dev-org';
import dataSource from './database/data-source';

loadEnv();

async function bootstrap() {
  if (!dataSource.isInitialized) {
    await dataSource.initialize();
  }

  try {
    await dataSource.runMigrations();
  } catch (error) {
    console.warn('[startup] Unable to run pending migrations:', error);
  }

  const initialOrgSlug = process.env.INITIAL_ORG_SLUG;
  if (initialOrgSlug) {
    await initializeDevOrganizationId(dataSource, initialOrgSlug);
  }

  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);
  const apiPrefix = configService.getOrThrow<string>('app.apiPrefix');

  app.use(helmet());
  app.enableCors({
    origin: configService.get<string[]>('app.corsOrigins'),
    credentials: true,
  });
  app.setGlobalPrefix(apiPrefix);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const documentConfig = new DocumentBuilder()
    .setTitle('ISP Monitoring API')
    .setDescription('Realtime OLT, ONU, fiber, alarm, and RADIUS monitoring APIs')
    .setVersion('0.1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, documentConfig));

  await app.listen(configService.getOrThrow<number>('app.port'));
}

void bootstrap();
