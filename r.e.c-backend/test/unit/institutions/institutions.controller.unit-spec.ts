import { UserRole } from '../../../src/users/dto/user-role.enum';
import { InstitutionsController } from '../../../src/institutions/institutions.controller';
import { InstitutionsService } from '../../../src/institutions/institutions.service';

describe('InstitutionsController', () => {
  let controller: InstitutionsController;
  let service: Record<string, jest.Mock>;
  const req = { user: { userId: 99, role: UserRole.SUPER_ADMIN } };

  beforeEach(() => {
    service = {
      create: jest.fn(),
      provision: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      findOneByPublicId: jest.fn(),
      updateByPublicId: jest.fn(),
      deleteByPublicId: jest.fn(),
      listPeriods: jest.fn(),
      listPeriodsByPublicId: jest.fn(),
      getActivePeriod: jest.fn(),
      getActivePeriodByPublicId: jest.fn(),
      createPeriod: jest.fn(),
      createPeriodByPublicId: jest.fn(),
      activatePeriod: jest.fn(),
      activatePeriodByPublicId: jest.fn(),
      closePeriod: jest.fn(),
      closePeriodByPublicId: jest.fn(),
    };
    controller = new InstitutionsController(
      service as unknown as InstitutionsService,
    );
  });

  it('create delegates', () => {
    const dto = { nombre: 'Inst' } as any;
    controller.create(req, dto);
    expect(service.create).toHaveBeenCalledWith(req.user, dto);
  });

  it('provision delegates', () => {
    const dto = { nombre: 'Inst', adminEmail: 'a@b.co' } as any;
    controller.provision(req, dto);
    expect(service.provision).toHaveBeenCalledWith(req.user, dto);
  });

  it('findAll delegates', () => {
    controller.findAll();
    expect(service.findAll).toHaveBeenCalled();
  });

  it('findOne delegates', () => {
    controller.findOne('uuid-inst-5');
    expect(service.findOneByPublicId).toHaveBeenCalledWith('uuid-inst-5');
  });

  it('update delegates', () => {
    const dto = { nombre: 'Updated' } as any;
    controller.update(req, 'uuid-inst-5', dto);
    expect(service.updateByPublicId).toHaveBeenCalledWith(
      req.user,
      'uuid-inst-5',
      dto,
    );
  });

  it('remove delegates', () => {
    const dto = { confirmationName: 'Colegio' };
    controller.remove(req, 'uuid-inst-5', dto);
    expect(service.deleteByPublicId).toHaveBeenCalledWith(
      req.user,
      'uuid-inst-5',
      dto,
    );
  });

  it('listPeriods delegates', () => {
    controller.listPeriods('uuid-inst-5');
    expect(service.listPeriodsByPublicId).toHaveBeenCalledWith('uuid-inst-5');
  });

  it('getActivePeriod delegates', () => {
    controller.getActivePeriod('uuid-inst-5');
    expect(service.getActivePeriodByPublicId).toHaveBeenCalledWith(
      'uuid-inst-5',
    );
  });

  it('createPeriod delegates', () => {
    const dto = {
      nombre: 'P1',
      codigo: 'C1',
      fechaInicio: '2026-01-01',
      fechaFin: '2026-06-30',
    };
    controller.createPeriod(req, 'uuid-inst-5', dto);
    expect(service.createPeriodByPublicId).toHaveBeenCalledWith(
      req.user,
      'uuid-inst-5',
      dto,
    );
  });

  it('activatePeriod delegates', () => {
    controller.activatePeriod(req, 'uuid-inst-5', 10);
    expect(service.activatePeriodByPublicId).toHaveBeenCalledWith(
      req.user,
      'uuid-inst-5',
      10,
    );
  });

  it('closePeriod delegates', () => {
    controller.closePeriod(req, 'uuid-inst-5', 10);
    expect(service.closePeriodByPublicId).toHaveBeenCalledWith(
      req.user,
      'uuid-inst-5',
      10,
    );
  });
});
