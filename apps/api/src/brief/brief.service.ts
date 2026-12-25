import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { BriefEngine } from './brief.engine';
import { BriefCard } from './brief.types';

@Injectable()
export class BriefService {
  private readonly engine = new BriefEngine();

  constructor(private readonly prisma: PrismaService) {}

  private validateDate(date: string): void {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException('date must use YYYY-MM-DD format');
    }
    const parsed = new Date(`${date}T00:00:00.000Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
      throw new BadRequestException('date must be a valid calendar date');
    }
  }

  async getBrief(requestedDate?: string) {
    let dataDate = requestedDate;
    if (dataDate) {
      this.validateDate(dataDate);
    } else {
      const latest = await this.prisma.marketData.findFirst({
        orderBy: { date: 'desc' },
        select: { date: true },
      });
      if (!latest) {
        return { dataDate: null, cards: [] };
      }
      dataDate = latest.date.toISOString().slice(0, 10);
    }

    const globalRecord = await this.prisma.marketData.findFirst({
      where: { date: new Date(`${dataDate}T00:00:00.000Z`) },
      select: { id: true },
    });
    if (!globalRecord) {
      throw new NotFoundException(`No market data is available on ${dataDate}`);
    }

    const watched = await this.prisma.watchlist.findMany({
      include: { instrument: true },
      orderBy: { instrument: { symbol: 'asc' } },
    });
    const cards: BriefCard[] = [];

    for (const row of watched) {
      const instrument = row.instrument;
      const records = await this.prisma.marketData.findMany({
        where: {
          instrumentId: instrument.id,
          date: { lte: new Date(`${dataDate}T00:00:00.000Z`) },
        },
        orderBy: { date: 'asc' },
      });
      cards.push(this.engine.calculate(
        { symbol: instrument.symbol, name: instrument.name, sector: instrument.sector },
        records.map((record) => ({
          date: record.date.toISOString().slice(0, 10),
          open: record.open.toString(),
          high: record.high.toString(),
          low: record.low.toString(),
          close: record.close.toString(),
          volume: record.volume.toString(),
        })),
        dataDate,
      ));
    }

    return { dataDate, cards: this.engine.sortCards(cards) };
  }
}
