import {
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { UsersService } from '../../../src/users/users.service';
import { UserRole } from '../../../src/users/dto/user-role.enum';

jest.mock('bcryptjs', () => ({
  hash: jest.fn((value: string) => Promise.resolve(`hashed:${value}`)),
  compare: jest.fn(),
}));

describe('UsersService (unit)', () => {
  const prisma = {
    institution: { findUnique: jest.fn() },
    user: {
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    studentGroup: { updateMany: jest.fn() },
    pushToken: { deleteMany: jest.fn() },
    authSession: { updateMany: jest.fn(), findFirst: jest.fn() },
    passwordResetToken: { updateMany: jest.fn() },
    auditLog: { create: jest.fn() },
    $transaction: jest.fn(),
    $queryRaw: jest.fn(),
  };

  let service: UsersService;

  const secretaria = {
    userId: 10,
    role: UserRole.SECRETARIA,
    institutionId: 1,
  };
  const superAdmin = { userId: 1, role: UserRole.SUPER_ADMIN };

  const actorRow = {
    id: 10,
    institutionId: 1,
    role: UserRole.SECRETARIA,
    authVersion: 0,
  };
  const targetRow = {
    id: 5,
    institutionId: 1,
    role: UserRole.ESTUDIANTE,
    authVersion: 0,
    password: '$2b$10$hashedOldPassword',
    codigo: 'user-code-5',
    email: 'e@test.edu',
  };
  const self = { userId: 5, role: UserRole.ESTUDIANTE, institutionId: 1 };

  function mockLocks(users = [actorRow, targetRow], maxUsers = 100) {
    prisma.$queryRaw.mockImplementation((query: TemplateStringsArray) =>
      Promise.resolve(
        query.join(' ').includes('FROM "User"')
          ? users
          : [
              {
                id: 1,
                maxUsers,
                activa: true,
                authVersion: 0,
                deletedAt: null,
              },
            ],
      ),
    );
  }
  beforeEach(() => {
    jest.resetAllMocks();
    (bcrypt.hash as jest.Mock).mockImplementation((value: string) =>
      Promise.resolve(`hashed:${value}`),
    );
    prisma.$transaction.mockImplementation((fn) => fn(prisma));
    mockLocks();
    prisma.institution.findUnique.mockResolvedValue({
      maxUsers: 100,
      _count: { users: 0 },
    });
    prisma.user.count.mockResolvedValue(0);
    service = new UsersService(prisma as never);
  });

  // =========================================
  // CREATE
  // =========================================
  describe('create', () => {
    it('rechaza creación de SUPER_ADMIN por actor tenant', async () => {
      await expect(
        service.create(secretaria, {
          nombres: 'Ana',
          apellidos: 'Diaz',
          email: 'ana@school.co',
          role: UserRole.SUPER_ADMIN,
          password: 'Password123!',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('genera password aleatoria si no se proporciona', async () => {
      prisma.user.create.mockResolvedValue({
        id: 100,
        role: UserRole.ESTUDIANTE,
      });

      const result = await service.create(secretaria, {
        nombres: 'Luis',
        apellidos: 'Paz',
        email: 'luis@school.co',
        role: UserRole.ESTUDIANTE,
      });

      expect(bcrypt.hash).toHaveBeenCalled();
      const hashedArg = (bcrypt.hash as jest.Mock).mock.calls[0][0] as string;
      const created = prisma.user.create.mock.calls[0][0].data;
      expect(hashedArg).not.toBe(created.codigo);
      expect(created.mustChangePassword).toBe(true);
      expect(created.password).toBe(`hashed:${hashedArg}`);
      expect(result.temporaryPassword).toBe(hashedArg);
      expect(result.temporaryPassword).not.toBe(created.codigo);
    });

    it('permite crear profesor con password proporcionada', async () => {
      prisma.user.create.mockResolvedValue({
        id: 200,
        role: UserRole.PROFESOR,
      });

      const result = await service.create(secretaria, {
        nombres: 'Carlos',
        apellidos: 'Roa',
        email: 'carlos@school.co',
        role: UserRole.PROFESOR,
        password: 'Password123!',
      });

      expect(bcrypt.hash).toHaveBeenCalledWith('Password123!', 12);
      expect(result).toEqual({ id: 200, role: UserRole.PROFESOR });
    });

    it('rechaza si se excede maxUsers de la institución', async () => {
      mockLocks([actorRow, targetRow], 2);
      prisma.user.count.mockResolvedValue(2);

      await expect(
        service.create(secretaria, {
          nombres: 'Nuevo',
          apellidos: 'User',
          email: 'nuevo@school.co',
          role: UserRole.ESTUDIANTE,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('evita bcrypt si el colegio ya está lleno antes de iniciar una escritura', async () => {
      prisma.institution.findUnique.mockResolvedValue({
        maxUsers: 2,
        _count: { users: 2 },
      });
      await expect(
        service.create(secretaria, {
          nombres: 'Nuevo',
          apellidos: 'User',
          email: 'lleno@test.co',
          role: UserRole.ESTUDIANTE,
        }),
      ).rejects.toThrow(BadRequestException);
      expect(bcrypt.hash).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('platform only creates scoped secretary accounts, not other platform administrators', async () => {
      const dto = {
        nombres: 'Admin',
        apellidos: 'Two',
        email: 'admin2@test.co',
        password: 'SecurePass!',
      };
      await expect(
        service.create(superAdmin, { ...dto, role: UserRole.SUPER_ADMIN }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.create(superAdmin, {
          ...dto,
          role: UserRole.PROFESOR,
          institutionId: 5,
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.user.create).not.toHaveBeenCalled();
      expect(bcrypt.hash).not.toHaveBeenCalled();
      mockLocks([
        {
          ...actorRow,
          id: 1,
          institutionId: null as unknown as number,
          role: UserRole.SUPER_ADMIN,
        },
      ]);
      prisma.authSession.findFirst.mockResolvedValue({ id: 7 });
      prisma.user.create.mockResolvedValue({
        id: 300,
        publicId: 'uuid-300',
        institutionId: 5,
        mustChangePassword: true,
        role: UserRole.SECRETARIA,
      });
      const result = await service.create(
        { ...superAdmin, sessionFamilyId: 'synthetic-family' },
        { ...dto, role: UserRole.SECRETARIA, institutionId: 5 },
      );
      expect(result.role).toBe(UserRole.SECRETARIA);
      expect(prisma.user.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            institutionId: 5,
            role: UserRole.SECRETARIA,
          }),
        }),
      );
    });
  });

  // =========================================
  // FIND ALL
  // =========================================
  describe('findAll', () => {
    it('retorna resultados paginados para secretaria', async () => {
      prisma.user.findMany.mockResolvedValue([
        { id: 1, nombres: 'A' },
        { id: 2, nombres: 'B' },
      ]);
      prisma.user.count.mockResolvedValue(2);

      const result = await service.findAll(secretaria);

      expect(result.data).toHaveLength(2);
      expect(result.meta.total).toBe(2);
    });

    it('filtra por rol', async () => {
      prisma.user.findMany.mockResolvedValue([]);
      prisma.user.count.mockResolvedValue(0);

      await service.findAll(secretaria, UserRole.PROFESOR);

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ role: UserRole.PROFESOR }),
        }),
      );
    });

    it('platform lists only secretaries of a chosen school without recovery codes', async () => {
      prisma.user.findMany.mockResolvedValue([]);
      prisma.user.count.mockResolvedValue(0);

      await service.findAll(superAdmin, undefined, 5);

      expect(prisma.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            institutionId: 5,
            role: UserRole.SECRETARIA,
          }),
          select: expect.objectContaining({ codigo: false }),
        }),
      );
    });
  });

  // =========================================
  // FIND ONE
  // =========================================
  describe('findOne', () => {
    it('retorna usuario dentro del tenant', async () => {
      prisma.user.findFirst.mockResolvedValueOnce({ id: 5, nombres: 'Test' });

      const result = await service.findOne(secretaria, 5);

      expect(result.nombres).toBe('Test');
      expect(prisma.user.findFirst).toHaveBeenCalledTimes(1);
      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('rechaza usuario fuera del tenant', async () => {
      prisma.user.findFirst.mockResolvedValueOnce(null);

      await expect(service.findOne(secretaria, 5)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('platform profile query is scoped to own identity or school secretary', async () => {
      prisma.user.findFirst.mockResolvedValue({
        publicId: 'uuid-5',
        nombres: 'X',
      });
      const result = await service.findOne(superAdmin, 5);
      expect(result.publicId).toBe('uuid-5');
      expect(prisma.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            AND: [
              { id: 5 },
              {
                deletedAt: null,
                OR: [
                  { id: 1 },
                  { role: UserRole.SECRETARIA, institutionId: { not: null } },
                ],
              },
            ],
          },
          select: expect.objectContaining({ codigo: false }),
        }),
      );
      prisma.user.findFirst.mockResolvedValue(null);
      await expect(service.findOne(superAdmin, 6)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  // =========================================
  // UPDATE
  // =========================================
  describe('update', () => {
    it('actualiza usuario del mismo tenant', async () => {
      mockLocks();
      prisma.user.update.mockResolvedValue({
        id: 5,
        nombres: 'Actualizado',
      });

      const result = await service.update(secretaria, 5, {
        nombres: 'Actualizado',
      });

      expect(result.nombres).toBe('Actualizado');
    });

    it('rechaza ID inválido', async () => {
      await expect(
        service.update(secretaria, -1, { nombres: 'X' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza asignar SUPER_ADMIN por actor no SUPER_ADMIN', async () => {
      prisma.user.findUnique.mockResolvedValue({ institutionId: 1 });

      await expect(
        service.update(secretaria, 5, { role: UserRole.SUPER_ADMIN }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // =========================================
  // REMOVE
  // =========================================
  describe('remove', () => {
    it('elimina usuario del tenant', async () => {
      mockLocks();
      prisma.user.update.mockResolvedValue({ id: 5 });

      const result = await service.remove(secretaria, 5);

      expect(result.id).toBe(5);
      expect(prisma.user.delete).not.toHaveBeenCalled();
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ deletedAt: expect.any(Date) }),
        }),
      );
    });

    it('rechaza eliminar usuario de otro tenant', async () => {
      mockLocks([actorRow, { ...targetRow, institutionId: 99 }]);

      await expect(service.remove(secretaria, 5)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  // =========================================
  // BULK CREATE
  // =========================================
  describe('bulkCreate', () => {
    it('crea múltiples usuarios', async () => {
      prisma.user.create
        .mockResolvedValueOnce({ id: 100, codigo: 'C1' })
        .mockResolvedValueOnce({ id: 101, codigo: 'C2' });

      const result = await service.bulkCreate(secretaria, [
        {
          nombres: 'A',
          apellidos: 'B',
          email: 'a@t.co',
          role: UserRole.ESTUDIANTE,
        },
        {
          nombres: 'C',
          apellidos: 'D',
          email: 'c@t.co',
          role: UserRole.ESTUDIANTE,
        },
      ]);

      expect(result.created).toBe(2);
      expect(result.failed).toBe(0);
    });

    it('captura errores individuales sin detener el lote', async () => {
      prisma.user.create
        .mockResolvedValueOnce({ id: 100, codigo: 'C1' })
        .mockRejectedValueOnce(new Error('Duplicate email'));

      const result = await service.bulkCreate(secretaria, [
        {
          nombres: 'A',
          apellidos: 'B',
          email: 'ok@t.co',
          role: UserRole.ESTUDIANTE,
        },
        {
          nombres: 'C',
          apellidos: 'D',
          email: 'dup@t.co',
          role: UserRole.ESTUDIANTE,
        },
      ]);

      expect(result.created).toBe(1);
      expect(result.failed).toBe(1);
    });

    it('rechaza SUPER_ADMIN en bulk si actor no es SUPER_ADMIN', async () => {
      const result = await service.bulkCreate(secretaria, [
        {
          nombres: 'X',
          apellidos: 'Y',
          email: 'x@t.co',
          role: UserRole.SUPER_ADMIN,
        },
      ]);

      expect(result.failed).toBe(1);
      expect(result.results[0].error).toContain('SUPER_ADMIN');
    });
  });

  // =========================================
  // CHANGE PASSWORD
  // =========================================
  describe('changePassword and credential revocation', () => {
    beforeEach(() => {
      prisma.user.findUnique.mockResolvedValue(targetRow);
      mockLocks();
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      prisma.user.update.mockResolvedValue({
        publicId: 'uuid-5',
        nombres: 'Test',
      });
    });
    it('administrative reset uses temporary password, increments epoch and revokes credentials', async () => {
      const result = await service.changePassword(secretaria, 5, {
        newPassword: 'NewPass123!',
      });
      expect(result.publicId).toBe('uuid-5');
      expect(bcrypt.hash).toHaveBeenCalledWith('NewPass123!', 12);
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            password: 'hashed:NewPass123!',
            passwordExact: true,
            mustChangePassword: true,
            authVersion: { increment: 1 },
          },
        }),
      );
      expect(prisma.authSession.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 5, revokedAt: null } }),
      );
      expect(prisma.passwordResetToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 5, usedAt: null } }),
      );
    });
    it('self change requires current password and clears temporary-password flag', async () => {
      await expect(
        service.changePassword(self, 5, { newPassword: 'NewPass123!' }),
      ).rejects.toThrow(ForbiddenException);
      await service.changePassword(self, 5, {
        currentPassword: 'OldPass',
        newPassword: 'NewPass123!',
      });
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: {
            password: 'hashed:NewPass123!',
            passwordExact: true,
            mustChangePassword: false,
            authVersion: { increment: 1 },
          },
        }),
      );
    });
    it('rejects wrong current password and invalid stored hashes', async () => {
      (bcrypt.compare as jest.Mock).mockResolvedValueOnce(false);
      await expect(
        service.changePassword(self, 5, {
          currentPassword: 'WrongPass123!',
          newPassword: 'NewPass123!',
        }),
      ).rejects.toThrow(BadRequestException);
      prisma.user.findUnique.mockResolvedValue({
        ...targetRow,
        password: 'plaintext',
      });
      await expect(
        service.changePassword(self, 5, {
          currentPassword: 'plaintext',
          newPassword: 'NewPass123!',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
    it('rejects an outdated password snapshot instead of overwriting', async () => {
      mockLocks([
        actorRow,
        { ...targetRow, password: 'changed', authVersion: 0 },
      ]);
      await expect(
        service.changePassword(self, 5, {
          currentPassword: 'OldPass123!',
          newPassword: 'NewPass123!',
        }),
      ).rejects.toThrow(ConflictException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
    it('rejects a self request whose actor epoch changed while hashing', async () => {
      mockLocks([actorRow, { ...targetRow, authVersion: 1 }]);
      await expect(
        service.changePassword(self, 5, {
          currentPassword: 'OldPass123!',
          newPassword: 'NewPass123!',
        }),
      ).rejects.toThrow('La cuenta cambió');
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
    it('rejects a transferred target under the row lock', async () => {
      mockLocks([actorRow, { ...targetRow, institutionId: 2 }]);
      await expect(
        service.changePassword(secretaria, 5, { newPassword: 'NewPass123!' }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.user.update).not.toHaveBeenCalled();
    });
    it('rejects bcrypt truncation and user code as new password', async () => {
      await expect(
        service.changePassword(self, 5, {
          currentPassword: 'OldPass123!',
          newPassword: 'á'.repeat(40),
        }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.changePassword(self, 5, {
          currentPassword: 'OldPass123!',
          newPassword: targetRow.codigo,
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
