import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { AddWatchlistDto } from './dto/add-watchlist.dto';
import { WatchlistService } from './watchlist.service';

@Controller('watchlist')
export class WatchlistController {
  constructor(private readonly service: WatchlistService) {}

  @Get()
  findAll() {
    return this.service.findAll();
  }

  @Post()
  add(@Body() dto: AddWatchlistDto) {
    return this.service.add(dto.symbol);
  }

  @Delete(':symbol')
  remove(@Param('symbol') symbol: string) {
    return this.service.remove(symbol.toUpperCase());
  }
}
