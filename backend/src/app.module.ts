import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import appConfig from './config/app.config';
import databaseConfig from './config/database.config';
import { envValidationSchema } from './config/env.validation';
import queueConfig from './config/queue.config';
import { entities } from './database/entities';
import { RolesGuard } from './common/guards/roles.guard';
import { AlarmsModule } from './modules/alarms/alarms.module';
import { AuthModule } from './modules/auth/auth.module';
import { FiberModule } from './modules/fiber/fiber.module';
import { HealthModule } from './modules/health/health.module';
import { OltsModule } from './modules/olts/olts.module';
import { OnusModule } from './modules/onus/onus.module';
import { ProvisioningModule } from './modules/provisioning/provisioning.module';
import { RadiusModule } from './modules/radius/radius.module';
import { RealtimeModule } from './modules/realtime/realtime.module';
import { GeoModule } from './modules/geo/geo.module';
import { TelemetryModule } from './modules/telemetry/telemetry.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig, queueConfig],
      validationSchema: envValidationSchema,
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>('app.jwtSecret'),
        signOptions: { expiresIn: config.getOrThrow<string>('app.jwtExpiresIn') },
      }),
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.getOrThrow<string>('database.host'),
        port: config.getOrThrow<number>('database.port'),
        username: config.getOrThrow<string>('database.username'),
        password: config.getOrThrow<string>('database.password'),
        database: config.getOrThrow<string>('database.database'),
        entities,
        synchronize: false,
        migrationsRun: true,
        migrations: [__dirname + '/database/migrations/*{.ts,.js}'],
      }),
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: {
          host: config.getOrThrow<string>('queue.redisHost'),
          port: config.getOrThrow<number>('queue.redisPort'),
        },
      }),
    }),
    HealthModule,
    ProvisioningModule,
    AuthModule,
    OltsModule,
    OnusModule,
    TelemetryModule,
    AlarmsModule,
    FiberModule,
    RadiusModule,
    RealtimeModule,
    GeoModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
