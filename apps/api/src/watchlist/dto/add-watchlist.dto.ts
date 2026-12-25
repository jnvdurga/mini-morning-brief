import { IsNotEmpty, IsString, Matches } from 'class-validator';
import { Transform } from 'class-transformer';

export class AddWatchlistDto {
  @Transform(({ value }: { value: unknown }) => typeof value === 'string' ? value.trim().toUpperCase() : value)
  @IsString()
  @IsNotEmpty()
  @Matches(/^[A-Z0-9.-]+$/, { message: 'symbol must contain only letters, numbers, dots or hyphens' })
  symbol!: string;
}
