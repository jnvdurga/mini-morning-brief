import { Controller, Get, Query } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';

@Controller('instruments')
export class InstrumentsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async findAll(@Query('search') search?: string) {
    return this.prisma.instrument.findMany({
      where: search ? {
        OR: [
          { symbol: { contains: search.trim(), mode: 'insensitive' } },
          { name: { contains: search.trim(), mode: 'insensitive' } },
        ],
      } : undefined,
      orderBy: { symbol: 'asc' },
      select: { id: true, symbol: true, name: true, sector: true },
    });
  }
}
