import { UnauthorizedException } from '@nestjs/common';
import {
  AccessIdentityService,
  type AccessIdentity,
} from '../../../src/auth/access-identity.service';
import { UserRole } from '../../../src/users/dto/user-role.enum';

describe('AccessIdentityService', () => {
  const prisma = { user: { findUnique: jest.fn(), findMany: jest.fn() } };
  const service = new AccessIdentityService(prisma as never);
  const actor: AccessIdentity = {
    userId: 1,
    role: UserRole.PROFESOR,
    institutionId: 2,
    institutionAuthVersion: 3,
    expiresAt: Date.now() + 60_000,
  };
  const user = {
    id: 1,
    role: 'PROFESOR',
    institutionId: 2,
    deletedAt: null,
    institution: { activa: true, authVersion: 3 },
  };
  beforeEach(() => jest.resetAllMocks());

  it('uses fresh user and tenant state for each incoming packet', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(user).mockResolvedValueOnce({
      ...user,
      institution: { activa: true, authVersion: 4 },
    });
    await expect(service.assertCurrent(actor)).resolves.toBeUndefined();
    await expect(service.assertCurrent(actor)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.user.findUnique).toHaveBeenCalledTimes(2);
  });

  it('deduplicates multiple socket tabs and rejects each stale snapshot', async () => {
    const secondTab = { ...actor };
    const expired = { ...actor, expiresAt: Date.now() - 1 };
    const oldEpoch = { ...actor, institutionAuthVersion: 2 };
    const staleRole = { ...actor, role: UserRole.SECRETARIA };
    const detached = { ...actor, institutionId: null };
    prisma.user.findMany.mockResolvedValue([user]);
    const result = await service.currentIdentities([
      actor,
      secondTab,
      expired,
      oldEpoch,
      staleRole,
      detached,
    ]);
    expect([...result]).toEqual([actor, secondTab]);
    expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: [1] } } }),
    );
  });

  it('bounds database batches at 500 distinct users and does not query empty rooms', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    expect(await service.currentIdentities([])).toEqual(new Set());
    expect(prisma.user.findMany).not.toHaveBeenCalled();
    await service.currentIdentities(
      Array.from({ length: 501 }, (_, i) => ({ ...actor, userId: i + 1 })),
    );
    expect(prisma.user.findMany).toHaveBeenCalledTimes(2);
    expect(prisma.user.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { id: { in: Array.from({ length: 500 }, (_, i) => i + 1) } },
      }),
    );
    expect(prisma.user.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ where: { id: { in: [501] } } }),
    );
  });
});
