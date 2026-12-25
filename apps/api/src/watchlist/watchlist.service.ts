import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class WatchlistService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.watchlist.findMany({
      include: { instrument: { select: { id: true, symbol: true, name: true, sector: true } } },
      orderBy: { instrument: { symbol: 'asc' } },
    }).then((rows) => rows.map((row) => row.instrument));
  }

  async add(symbol: string) {
    const instrument = await this.prisma.instrument.findUnique({ where: { symbol } });
    if (!instrument) throw new NotFoundException(`Instrument ${symbol} was not found`);
    const existing = await this.prisma.watchlist.findUnique({ where: { instrumentId: instrument.id } });
    if (existing) throw new ConflictException(`${symbol} is already in the watchlist`);
    await this.prisma.watchlist.create({ data: { instrumentId: instrument.id } });
    return this.prisma.instrument.findUnique({
      where: { id: instrument.id },
      select: { id: true, symbol: true, name: true, sector: true },
    });
  }

  async remove(symbol: string) {
    const instrument = await this.prisma.instrument.findUnique({ where: { symbol } });
    if (!instrument) throw new NotFoundException(`Instrument ${symbol} was not found`);
    const existing = await this.prisma.watchlist.findUnique({ where: { instrumentId: instrument.id } });
    if (!existing) throw new NotFoundException(`${symbol} is not in the watchlist`);
    await this.prisma.watchlist.delete({ where: { instrumentId: instrument.id } });
    return { message: `${symbol} removed from watchlist` };
  }
}
