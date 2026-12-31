import {
  ArgumentMetadata,
  BadRequestException,
  Injectable,
  PipeTransform,
} from '@nestjs/common';
import { normalizeTextInput } from './normalize-text-input';
import { multilineTextFields } from './multiline-text.decorator';

// Credentials are opaque strings, not free-form prose. Allow only named
// body leaves (including the nested provisioning DTO and bulk user array).
// Never exempt a whole object or query from recursive key validation.
const CREDENTIAL_FIELDS = new Set([
  'password',
  'currentPassword',
  'newPassword',
  'confirmPassword',
]);

const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

@Injectable()
export class SanitizeInputPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    if (metadata.type !== 'body' && metadata.type !== 'query') {
      return value;
    }

    if (
      metadata.type === 'body' &&
      typeof value === 'string' &&
      metadata.data != null &&
      CREDENTIAL_FIELDS.has(metadata.data)
    ) {
      return value;
    }
    return this.sanitize(
      value,
      metadata.type === 'body'
        ? multilineTextFields(metadata.metatype)
        : undefined,
      metadata.type === 'body',
    );
  }

  private sanitize(
    value: unknown,
    multilineFields?: ReadonlySet<string | symbol>,
    body = false,
    preserveLines = false,
  ): unknown {
    if (Array.isArray(value)) {
      return value.map((item) => this.sanitize(item, undefined, body));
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
        output[key] =
          body && typeof nested === 'string' && CREDENTIAL_FIELDS.has(key)
            ? nested
            : this.sanitize(
                nested,
                undefined,
                body,
                multilineFields?.has(key) ?? false,
              );
      }
      return output;
    }

    if (typeof value === 'string') {
      return normalizeTextInput(value, preserveLines);
    }

    return value;
  }
}
