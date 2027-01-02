import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../users/dto/user-role.enum';
import { PerformanceService } from './performance.service';
import { UpsertGradePerformanceDto } from './dto/performance.dto';
import { UpsertStudentAcademicDto } from './dto/student-academic.dto';
import { ClosedFinalRectificationDto } from './dto/closed-final-rectification.dto';

type AuthenticatedRequest = {
  user: {
    userId: number;
    role: UserRole;
    institutionId?: number | null;
  };
};

@Controller('performance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SECRETARIA, UserRole.PROFESOR, UserRole.ESTUDIANTE)
@ApiTags('Performance')
@ApiBearerAuth()
export class PerformanceController {
  constructor(private readonly performance: PerformanceService) {}

  @Get('grades/:grade')
  getByGrade(@Param('grade') grade: string, @Req() req: AuthenticatedRequest) {
    return this.performance.getByGrade(req.user, grade);
  }

  @Get('groups/:groupId')
  getByGroup(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.performance.getByGroup(req.user, groupId);
  }

  @Get('grades/:gradeId/ranking')
  getGradeRanking(
    @Param('gradeId', ParseIntPipe) gradeId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.performance.getGradeRanking(req.user, gradeId);
  }

  @Roles(UserRole.PROFESOR, UserRole.SECRETARIA)
  @Post('grades/:grade')
  upsertByGrade(
    @Param('grade') grade: string,
    @Body() dto: UpsertGradePerformanceDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.performance.upsertByGrade(req.user, grade, dto);
  }

  @Get('students/:studentId/academic')
  getStudentAcademic(
    @Param('studentId', ParseIntPipe) studentId: number,
    @Query('v') v: string | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    const version = v != null ? Number(v) : 1;
    return this.performance.getStudentAcademic(req.user, studentId, version);
  }

  @Roles(UserRole.PROFESOR, UserRole.SECRETARIA)
  @Get('groups/:groupId/students-academic')
  getGroupAcademicOverview(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Query('v') v: string | undefined,
    @Req() req: AuthenticatedRequest,
  ) {
    const version = v != null ? Number(v) : 1;
    return this.performance.getGroupAcademicOverview(
      req.user,
      groupId,
      version,
    );
  }

  @Roles(UserRole.PROFESOR, UserRole.SECRETARIA)
  @Header('Cache-Control', 'no-store')
  @Get('groups/:groupId/closed-periods/:periodId/students-academic')
  getClosedGroupAcademicOverview(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('periodId', ParseIntPipe) periodId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.performance.getClosedGroupAcademicOverview(
      req.user,
      groupId,
      periodId,
    );
  }

  @Roles(UserRole.SECRETARIA)
  @Header('Cache-Control', 'no-store')
  @Post(
    'groups/:groupId/closed-periods/:periodId/students/:studentId/subjects/:subjectId/rectify-final',
  )
  rectifyClosedFinal(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('periodId', ParseIntPipe) periodId: number,
    @Param('studentId', ParseIntPipe) studentId: number,
    @Param('subjectId', ParseIntPipe) subjectId: number,
    @Body() dto: ClosedFinalRectificationDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.performance.rectifyClosedFinal(
      req.user,
      groupId,
      periodId,
      studentId,
      subjectId,
      dto,
    );
  }

  @Roles(UserRole.PROFESOR, UserRole.SECRETARIA)
  @Post('groups/:groupId/students/:studentId/subjects/:subjectId/academic')
  upsertStudentAcademic(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Param('studentId', ParseIntPipe) studentId: number,
    @Param('subjectId', ParseIntPipe) subjectId: number,
    @Body() dto: UpsertStudentAcademicDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.performance.upsertStudentAcademic(
      req.user,
      groupId,
      studentId,
      subjectId,
      dto,
    );
  }
}
