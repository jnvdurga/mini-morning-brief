import { Controller, Get, Query } from '@nestjs/common';
import { BriefService } from './brief.service';

@Controller('brief')
export class BriefController {
  constructor(private readonly service: BriefService) {}

  @Get()
  getBrief(@Query('date') date?: string) {
    return this.service.getBrief(date);
  }
}
