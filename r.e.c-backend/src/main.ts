import * as Sentry from '@sentry/node';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import compression from 'compression';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { json, urlencoded } from 'express';
import { SanitizeInputPipe } from './common/pipes/sanitize-input.pipe';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { sentryV10DataCollection } from './common/sentry-data-collection';
import { Logger } from 'nestjs-pino';
import { RecSocketIoAdapter } from './common/socket-io.adapter';

/** Express/proxy-addr: "1"/"true" → 1 salto (Nginx delante); número → N saltos; false → sin confiar */
function resolveTrustProxy(): boolean | number | string {
  const raw = process.env.TRUST_PROXY;
  if (raw == null || String(raw).trim() === '') {
    return 'loopback';
  }
  const t = String(raw).trim().toLowerCase();
  if (t === 'true' || t === '1' || t === 'yes') {
    return 1;
  }
  if (t === 'false' || t === '0' || t === 'no') {
    return false;
  }
  const n = Number(raw);
  if (Number.isInteger(n) && n >= 0) {
    return n;
  }
  return raw;
}

async function bootstrap() {
  // Inicializar Sentry con configuración mejorada
  if (process.env.SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: process.env.NODE_ENV ?? 'development',
      release: process.env.APP_VERSION || 'dev',
      dataCollection: sentryV10DataCollection,

      // Performance monitoring
      tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,

      // Filtrar información sensible
      beforeSend(event) {
        if (event.request?.headers) {
          delete event.request.headers.authorization;
          delete event.request.headers.cookie;
        }
        return event;
      },

      // No enviar errores de validación común
      ignoreErrors: [
        'UnauthorizedException',
        'BadRequestException',
        'NotFoundException',
      ],
    });
    console.log('Sentry initialized');
  } else {
    console.warn('SENTRY_DSN not configured. Error tracking disabled.');
  }

  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useWebSocketAdapter(new RecSocketIoAdapter(app));
  app.useLogger(app.get(Logger));
  // Confiar en la IP del proxy (Nginx): TRUST_PROXY=1 → un salto; sin definir → solo loopback (dev)
  const expressApp = app.getHttpAdapter().getInstance() as {
    set: (key: string, value: boolean | number | string) => void;
  };
  expressApp.set('trust proxy', resolveTrustProxy());
  // Comprimir todas las respuestas JSON >= 1KB (reduce tráfico ~60-70%)
  app.use(compression());
  // Body limit reducido: 8mb era un vector DoS para cualquier usuario autenticado
  app.use(json({ limit: '1mb' }));
  app.use(urlencoded({ extended: true, limit: '1mb' }));

  const parseOrigins = (rawValue: string): string[] =>
    rawValue
      .split(/[\s,]+/)
      .map((origin) => origin.trim())
      .filter(Boolean);

  // Configurar helmet para permitir iframes desde el frontend
  const allowEmbedOrigins =
    process.env.EMBED_ORIGINS ?? 'http://localhost:3000 http://localhost:3001';
  const frameAncestors = parseOrigins(allowEmbedOrigins);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          frameAncestors,
        },
      },
      crossOriginOpenerPolicy: false,
    }),
  );
  // CORS: permitir cookies/credenciales y orígenes específicos (por defecto Next dev)
  const corsOrigin =
    process.env.CORS_ORIGIN ?? 'http://localhost:3000,http://localhost:3001';
  const allowedOrigins = parseOrigins(corsOrigin);
  app.enableCors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-internal-key'],
    credentials: true,
  });
  app.useGlobalPipes(
    new SanitizeInputPipe(),
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      // class-validator 0.15 activa forbidUnknownValues. Se mantiene el
      // comportamiento anterior: whitelist ya descarta campos extra.
      forbidUnknownValues: false,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  // Swagger documentation
  const swaggerConfig = new DocumentBuilder()
    .setTitle('R.E.C API')
    .setDescription('Documentación de la API del sistema R.E.C')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  if (process.env.NODE_ENV !== 'production') {
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document);
  }
  const port = parseInt(process.env.PORT ?? '3000', 10);
  await app.listen(port);
  app.get(Logger).log(`R.E.C Backend listening on port ${port}`);
}
bootstrap().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
