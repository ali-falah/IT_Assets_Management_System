import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';

export class GenerateDocumentDto {
  @IsUUID()
  assetId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  employeeId?: string;

  @ApiPropertyOptional({ description: 'Defaults to today' })
  @IsOptional()
  @IsDateString()
  deliveryDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  manufacturer?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  model?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  deviceName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  chargerIncluded?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  accessories?: string;

  @ApiPropertyOptional({
    description: 'Printed employee name; defaults to the assigned employee',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  employeeName?: string;

  @ApiPropertyOptional({
    description:
      'Printed IT representative name; defaults to the template value',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  itRepresentativeName?: string;
}
