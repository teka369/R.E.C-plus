import { ValidationPipe } from '@nestjs/common';
import { SanitizeInputPipe } from './sanitize-input.pipe';

/** The HTTP entrypoint and HTTP integration tests share the same pipe order. */
export function createRequestPipes() {
  return [
    new SanitizeInputPipe(),
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      // Preserve the class-validator 0.15 compatibility policy.
      forbidUnknownValues: false,
      transform: true,
    }),
  ];
}
