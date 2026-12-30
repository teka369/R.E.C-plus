import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtModule } from '@nestjs/jwt';
import { JwtStrategy } from './jwt.strategy';
import { AccessIdentityService } from './access-identity.service';
import { SocketAccessService } from './socket-access.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';
import { PrismaModule } from '../prisma/prisma.module';
import { MailModule } from '../mail/mail.module';
import type { StringValue } from 'ms';
import { LOGIN_ATTEMPTS_REDIS } from './login-attempts.constants';
import { shouldUseLoginAttemptsRedis } from './login-attempts-redis';
import { LoginAttemptsMemoryStore } from './login-attempts-memory.store';
import { LoginAttemptsService } from './login-attempts.service';
@Module({
  imports: [
    PrismaModule,
    MailModule,
    JwtModule.registerAsync({
      global: true,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const secret = configService.get<string>('JWT_SECRET');
        if (!secret) {
          throw new Error('JWT_SECRET no está definido');
        }
        return {
          secret,
          signOptions: {
            expiresIn: configService.get<string>(
              'JWT_EXPIRES',
              '15m',
            ) as StringValue,
          },
        };
      },
    }),
  ],
  controllers: [AuthController],
  providers: [
    {
      provide: LOGIN_ATTEMPTS_REDIS,
      useFactory: (): Redis | null => {
        if (!shouldUseLoginAttemptsRedis()) return null;
        const client = new Redis(process.env.REDIS_URL as string, {
          connectTimeout: 2500,
          commandTimeout: 2500,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          autoResendUnfulfilledCommands: false,
        });
        const logger = new Logger('LoginAttemptsRedis');
        client.on('error', () =>
          logger.warn('Conexión Redis de login no disponible'),
        );
        return client;
      },
    },
    LoginAttemptsMemoryStore,
    LoginAttemptsService,
    AuthService,
    AccessIdentityService,
    SocketAccessService,
    JwtStrategy,
    JwtAuthGuard,
    RolesGuard,
  ],
  exports: [JwtModule, JwtAuthGuard, RolesGuard, SocketAccessService],
})
export class AuthModule {}
