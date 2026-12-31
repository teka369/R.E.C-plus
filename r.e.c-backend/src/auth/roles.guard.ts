import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from './roles.decorator';
import { UserRole } from '../users/dto/user-role.enum';

type AuthenticatedRequest = {
  user?: {
    role: UserRole;
    institutionId?: number | null;
  };
};

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException('No autenticado');
    }
    // Platform identity is not a wildcard for institutional roles.
    if (user.role === UserRole.SUPER_ADMIN && user.institutionId != null)
      throw new ForbiddenException(
        'Se requiere un administrador de plataforma global',
      );
    if (!requiredRoles.includes(user.role)) {
      throw new ForbiddenException('No autorizado');
    }
    return true;
  }
}
