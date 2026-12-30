import {
  Body,
  Controller,
  GoneException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import type { AccessIdentity } from './access-identity.service';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { authRouteThrottle } from './auth-throttle';
import { resolveLoginTrackerFromRequest } from './login-tracker.util';

@Controller('auth')
@ApiTags('Auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @Throttle(authRouteThrottle(5, 900_000))
  async login(@Body() dto: LoginDto, @Req() req: Request) {
    const tracker = resolveLoginTrackerFromRequest(req);
    return this.auth.login(dto.email, dto.password, tracker);
  }

  @Post('refresh')
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.auth.refresh(dto.refresh_token);
  }

  @Post('logout')
  async logout(@Body() dto: RefreshTokenDto) {
    await this.auth.logout(dto.refresh_token);
    return { success: true };
  }

  @Post('logout-access')
  @UseGuards(JwtAuthGuard)
  async logoutAccess(@Req() req: Request & { user: AccessIdentity }) {
    const revoked = await this.auth.logoutAccess(
      req.user.userId,
      req.user.sessionFamilyId,
    );
    return { success: true, revoked };
  }

  @Post('forgot-password')
  @Throttle(authRouteThrottle(3, 300_000)) // 3 solicitudes por 5 minutos
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    await this.auth.forgotPassword(dto.email);
    return {
      message:
        'Si el correo existe, recibirás instrucciones y un token para restablecer tu contraseña en la página indicada.',
    };
  }

  @Post('recover-by-code')
  @Throttle(authRouteThrottle(3, 300_000))
  recoverByCode(): never {
    throw new GoneException(
      'La recuperación por código está deshabilitada. Solicita el restablecimiento con tu correo institucional.',
    );
  }

  @Post('reset-password')
  @Throttle(authRouteThrottle(5, 300_000)) // 5 intentos por 5 minutos
  async resetPassword(@Body() dto: ResetPasswordDto) {
    await this.auth.resetPassword(dto.token, dto.password);
    return { message: 'Contraseña actualizada correctamente.' };
  }
}
