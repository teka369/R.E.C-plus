import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsNumber,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { MAX_ACADEMIC_INPUT_GRADE } from './student-academic.dto';

const trimText = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** A deliberate correction of an existing definitive, not an ordinary grade edit. */
export class ClosedFinalRectificationDto {
  @IsUUID()
  expectedRecordId: string;

  @IsDateString({ strict: true, strictSeparator: true })
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  expectedUpdatedAt: string;

  // May be outside the current input range in imported history; compare it
  // exactly, but enforce the frozen scale on the replacement.
  @IsNumber()
  expectedNotaFinal: number;

  @IsNumber()
  @Min(0)
  @Max(MAX_ACADEMIC_INPUT_GRADE)
  nuevaDefinitiva: number;

  @Transform(trimText)
  @IsString()
  @MinLength(8)
  @MaxLength(500)
  @Matches(/^[^\p{C}]+$/u)
  @Matches(/[\p{L}\p{N}]/u)
  motivo: string;

  // Opaque reference to the school's documented authorization. This is a
  // declaration, not automatic verification of the underlying school act.
  @Transform(trimText)
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  @Matches(/^[^\p{C}]+$/u)
  @Matches(/[\p{L}\p{N}]/u)
  referenciaAutorizacion: string;
}
