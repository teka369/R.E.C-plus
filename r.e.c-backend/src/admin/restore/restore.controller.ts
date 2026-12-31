import {
  Controller,
  Param,
  ParseIntPipe,
  Patch,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { RolesGuard } from '../../auth/roles.guard';
import { Roles } from '../../auth/roles.decorator';
import { UserRole } from '../../users/dto/user-role.enum';
import { RestoreService } from './restore.service';
import type { Actor } from '../../common/tenant';

@Controller('admin/restore')
@ApiTags('Admin – Restore')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
export class RestoreController {
  constructor(private readonly restoreService: RestoreService) {}

  @Patch('users/:id')
  restoreUser(
    @Req() req: { user: Actor },
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.restoreService.restoreSecretary(req.user, id);
  }

  @Patch('secretaries/:publicId')
  restoreSecretary(
    @Req() req: { user: Actor },
    @Param('publicId') publicId: string,
  ) {
    return this.restoreService.restoreSecretary(req.user, publicId);
  }

  @Patch('institutions/:id')
  restoreInstitution(
    @Req() req: { user: Actor },
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.restoreService.restoreInstitution(req.user, id);
  }

  // Legacy routes remain explicitly denied rather than silently enabling
  // generic restoration of data-plane records without domain invariants.
  @Patch([
    'student-groups/:id',
    'academic-offerings/:id',
    'subjects/:id',
    'schedule-entries/:id',
    'schedule-notes/:id',
    'schedule-events/:id',
    'study-materials/:id',
    'recovery-requests/:id',
    'notifications/:id',
  ])
  denyAcademicRestore() {
    return this.restoreService.denyAcademicRestore();
  }
}
