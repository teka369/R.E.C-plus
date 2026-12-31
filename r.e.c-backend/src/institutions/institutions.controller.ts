import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../users/dto/user-role.enum';
import { Actor } from '../common/tenant';
import { InstitutionsService } from './institutions.service';
import { CreateInstitutionDto } from './dto/create-institution.dto';
import { UpdateInstitutionDto } from './dto/update-institution.dto';
import { ProvisionInstitutionDto } from './dto/provision-institution.dto';
import { DeleteInstitutionDto } from './dto/delete-institution.dto';
import { PaginationQuery } from '../common/dto/pagination.dto';

@Controller('institutions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
export class InstitutionsController {
  constructor(private readonly institutions: InstitutionsService) {}

  @Post()
  create(@Req() req: { user: Actor }, @Body() dto: CreateInstitutionDto) {
    return this.institutions.create(req.user, dto);
  }

  @Post('provision')
  provision(@Req() req: { user: Actor }, @Body() dto: ProvisionInstitutionDto) {
    return this.institutions.provision(req.user, dto);
  }

  @Get()
  findAll() {
    return this.institutions.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.institutions.findOneByPublicId(id);
  }

  @Patch(':id')
  update(
    @Req() req: { user: Actor },
    @Param('id') id: string,
    @Body() dto: UpdateInstitutionDto,
  ) {
    return this.institutions.updateByPublicId(req.user, id, dto);
  }

  @Delete(':id')
  remove(
    @Req() req: { user: Actor },
    @Param('id') id: string,
    @Body() dto: DeleteInstitutionDto,
  ) {
    return this.institutions.deleteByPublicId(req.user, id, dto);
  }

  @Get(':id/secretarias')
  listSecretaries(@Param('id') id: string, @Query() query: PaginationQuery) {
    return this.institutions.listSecretariesByPublicId(id, query);
  }

  @Get(':id/periods')
  listPeriods(@Param('id') id: string) {
    return this.institutions.listPeriodsByPublicId(id);
  }

  @Get(':id/periods/active')
  getActivePeriod(@Param('id') id: string) {
    return this.institutions.getActivePeriodByPublicId(id);
  }

  @Post(':id/periods')
  createPeriod(
    @Req() req: { user: Actor },
    @Param('id') id: string,
    @Body()
    dto: {
      nombre: string;
      codigo: string;
      tipo?: string;
      fechaInicio: string;
      fechaFin: string;
    },
  ) {
    return this.institutions.createPeriodByPublicId(req.user, id, dto);
  }

  @Patch(':id/periods/:periodId/activate')
  activatePeriod(
    @Req() req: { user: Actor },
    @Param('id') id: string,
    @Param('periodId', ParseIntPipe) periodId: number,
  ) {
    return this.institutions.activatePeriodByPublicId(req.user, id, periodId);
  }

  @Patch(':id/periods/:periodId/close')
  closePeriod(
    @Req() req: { user: Actor },
    @Param('id') id: string,
    @Param('periodId', ParseIntPipe) periodId: number,
  ) {
    return this.institutions.closePeriodByPublicId(req.user, id, periodId);
  }

  @Patch(':id/periods/:periodId')
  updatePeriod(
    @Param('id') id: string,
    @Param('periodId', ParseIntPipe) periodId: number,
    @Body()
    dto: {
      nombre?: string;
      codigo?: string;
      tipo?: string;
      fechaInicio?: string;
      fechaFin?: string;
    },
  ) {
    return this.institutions.updatePeriodByPublicId(id, periodId, dto);
  }

  @Delete(':id/periods/:periodId')
  deletePeriod(
    @Req() req: { user: Actor },
    @Param('id') id: string,
    @Param('periodId', ParseIntPipe) periodId: number,
  ) {
    return this.institutions.deletePeriodByPublicId(req.user, id, periodId);
  }
}
