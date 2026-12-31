import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiConsumes } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { MaterialsService } from './materials.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../users/dto/user-role.enum';
import { ListStudyMaterialsDto } from './dto/list-study-materials.dto';
import { CreateStudyMaterialDto } from './dto/create-study-material.dto';
import { UpdateStudyMaterialDto } from './dto/update-study-material.dto';
import { CreateSyllabusDto } from './dto/create-syllabus.dto';
import { UpdateSyllabusDto } from './dto/update-syllabus.dto';
import { UpdateGroupInfoDto } from './dto/update-group-info.dto';

type AuthenticatedRequest = {
  user: {
    userId: number;
    role: UserRole;
    institutionId?: number | null;
  };
};

@Controller('materials')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SECRETARIA, UserRole.PROFESOR, UserRole.ESTUDIANTE)
export class MaterialsController {
  constructor(private readonly materials: MaterialsService) {}

  @Roles(UserRole.PROFESOR, UserRole.ESTUDIANTE)
  @Get('dashboard-summary')
  dashboardSummary(@Req() req: AuthenticatedRequest) {
    return this.materials.dashboardSummary(req.user);
  }

  // Study Materials
  @Roles(UserRole.PROFESOR)
  @Post('study')
  createStudy(
    @Body() dto: CreateStudyMaterialDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.createStudyMaterial(req.user, dto);
  }

  @Roles(UserRole.PROFESOR)
  @Post('study/upload')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('archivo', { limits: { fileSize: 25 * 1024 * 1024 } }),
  )
  uploadStudyFile(
    @UploadedFile()
    file: { originalname: string; mimetype: string; buffer: Buffer },
    @Body('groupId', ParseIntPipe) groupId: number,
    @Body('subjectId', ParseIntPipe) subjectId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.uploadStudyFile(req.user, groupId, subjectId, file);
  }

  @Get('study')
  listStudy(
    @Query() query: ListStudyMaterialsDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.listStudyMaterials(req.user, query);
  }

  @Get('study/:id')
  getStudy(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.getStudyMaterial(req.user, id);
  }

  @Get('study/:id/file')
  async getStudyFile(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const file = await this.materials.getStudyFile(req.user, id);
    res.setHeader('Content-Type', file.mimeType);
    // Sanitizar originalName para prevenir HTTP header injection
    const safeFilename = (file.originalName ?? 'file')
      .replace(/[\r\n"\\]/g, '_')
      .slice(0, 200);
    res.setHeader('Content-Disposition', `inline; filename="${safeFilename}"`);
    return new StreamableFile(file.fileContent);
  }

  @Post('study/:id/view')
  incrementStudyViews(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.incrementStudyViews(req.user, id);
  }

  @Post('study/:id/download')
  incrementStudyDownloads(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.incrementStudyDownloads(req.user, id);
  }

  @Roles(UserRole.PROFESOR)
  @Put('study/:id')
  updateStudy(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateStudyMaterialDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.updateStudyMaterial(req.user, id, dto);
  }

  @Roles(UserRole.PROFESOR)
  @Delete('study/:id')
  deleteStudy(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.deleteStudyMaterial(req.user, id);
  }

  // Syllabi
  @Roles(UserRole.PROFESOR)
  @Post('syllabi')
  createSyllabus(
    @Body() dto: CreateSyllabusDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.createSyllabus(req.user, dto);
  }

  @Get('syllabi')
  listSyllabi(@Req() req: AuthenticatedRequest) {
    return this.materials.listSyllabi(req.user);
  }

  @Roles(UserRole.ESTUDIANTE)
  @Get('syllabi/student-overview')
  studentSyllabiOverview(@Req() req: AuthenticatedRequest) {
    return this.materials.studentSyllabiOverview(req.user);
  }

  @Get('syllabi/:id')
  getSyllabus(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.getSyllabus(req.user, id);
  }

  @Roles(UserRole.PROFESOR)
  @Put('syllabi/:id')
  updateSyllabus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSyllabusDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.updateSyllabus(req.user, id, dto);
  }

  @Roles(UserRole.PROFESOR)
  @Delete('syllabi/:id')
  deleteSyllabus(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.deleteSyllabus(req.user, id);
  }

  // Group Info (Leagues)
  @Get('groups/:groupId/info')
  getGroupInfo(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.getGroupInfo(req.user, groupId);
  }

  @Roles(UserRole.PROFESOR)
  @Put('groups/:groupId/info')
  updateGroupInfo(
    @Param('groupId', ParseIntPipe) groupId: number,
    @Body() dto: UpdateGroupInfoDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.updateGroupInfo(req.user, groupId, dto);
  }

  @Get('grades/:gradeId/leagues')
  listLeagues(
    @Param('gradeId', ParseIntPipe) gradeId: number,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.materials.listGradeLeagues(req.user, gradeId);
  }
}
