import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';
import { multilineTextFields } from './multiline-text.decorator';

const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

@Injectable()
export class SanitizeInputPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    if (metadata.type !== 'body' && metadata.type !== 'query') {
      return value;
    }

    return this.sanitize(
      value,
      metadata.type === 'body'
        ? multilineTextFields(metadata.metatype)
        : undefined,
    );
  }

  private sanitize(
    value: unknown,
    multilineFields?: ReadonlySet<string | symbol>,
    preserveLines = false,
  ): unknown {
    if (Array.isArray(value)) {
      return value.map((item) => this.sanitize(item));
    }

    if (value && typeof value === 'object') {
      const output: Record<string, unknown> = {};
      for (const [key, nested] of Object.entries(
        value as Record<string, unknown>,
      )) {
        if (DANGEROUS_KEYS.has(key)) {
          throw new BadRequestException(
            'Payload contiene claves no permitidas',
          );
        }
        output[key] = this.sanitize(
          nested,
          undefined,
          multilineFields?.has(key) ?? false,
        );
      }
      return output;
    }

    if (typeof value === 'string') {
      // Sanitizacion defensiva para entradas comunes de inyeccion
      const trimmed = (
        preserveLines ? value.replace(/\r\n?/g, '\n') : value
      ).trim();
      const normalized = Array.from(trimmed)
        .filter((char) => {
          const code = char.charCodeAt(0);
          return (
            (code >= 32 && code !== 127) ||
            (preserveLines && (code === 10 || code === 9))
          );
        })
        .join('');
      return normalized;
    }

    return value;
  }
}
