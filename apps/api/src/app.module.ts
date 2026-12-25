import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { PrismaService } from './database/prisma.service';
import { InstrumentsController } from './instruments/instruments.controller';
import { WatchlistController } from './watchlist/watchlist.controller';
import { WatchlistService } from './watchlist/watchlist.service';
import { BriefController } from './brief/brief.controller';
import { BriefService } from './brief/brief.service';
import { HealthController } from './common/health.controller';

@Module({
  imports: [],
  controllers: [InstrumentsController, WatchlistController, BriefController, HealthController],
  providers: [
    PrismaService,
    WatchlistService,
    BriefService,
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
