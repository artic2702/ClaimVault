import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { VisitorThrottlerGuard } from './common/visitor-throttler.guard.js';
import { envSchema } from './config/env.schema.js';
import { HealthModule } from './health/health.module.js';
import { ItemsModule } from './items/items.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { PhotosModule } from './photos/photos.module.js';
import { ReceiptsModule } from './receipts/receipts.module.js';
import { RedisModule } from './redis/redis.module.js';
import { RemindersModule } from './reminders/reminders.module.js';
import { ServicesModule } from './services/services.module.js';
import { WarrantiesModule } from './warranties/warranties.module.js';
import { VaultsModule } from './vaults/vaults.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: envSchema,
    }),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: 60_000,
          // Per IP. Sign-in routes set their own, much lower limits. This one
          // leaves room for live search and a family sharing one connection.
          limit: 300,
        },
      ],
    }),
    PrismaModule,
    RedisModule,
    HealthModule,
    AuthModule,
    VaultsModule,
    ItemsModule,
    PhotosModule,
    ReceiptsModule,
    WarrantiesModule,
    ServicesModule,
    RemindersModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: VisitorThrottlerGuard,
    },
  ],
})
export class AppModule {}
