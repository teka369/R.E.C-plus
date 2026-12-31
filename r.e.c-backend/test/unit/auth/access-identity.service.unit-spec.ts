import { UnauthorizedException } from '@nestjs/common';
import {
  AccessIdentityService,
  type AccessIdentity,
} from '../../../src/auth/access-identity.service';
import { UserRole } from '../../../src/users/dto/user-role.enum';

describe('AccessIdentityService', () => {
  const prisma = {
    user: { findUnique: jest.fn(), findMany: jest.fn() },
    authSession: { findMany: jest.fn() },
  };
  const service = new AccessIdentityService(prisma as never);
  const actor: AccessIdentity = {
    userId: 1,
    role: UserRole.PROFESOR,
    institutionId: 2,
    institutionAuthVersion: 3,
    expiresAt: Date.now() + 60_000,
  };
  const user = {
    authVersion: 0,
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

  it('HTTP and socket packets require a live family in the primary lookup', async () => {
    const family = 'b534a9f0-9a3a-4b36-8177-1138201ab344';
    const bound = { ...actor, sessionFamilyId: family };
    prisma.user.findUnique
      .mockResolvedValueOnce(user)
      .mockResolvedValueOnce(null);
    await expect(service.assertCurrent(bound)).resolves.toBeUndefined();
    await expect(service.assertCurrent(bound)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 1,
          authSessions: {
            some: {
              familyId: family,
              revokedAt: null,
              expiresAt: { gt: expect.any(Date) },
            },
          },
        },
      }),
    );
    await expect(
      service.assertCurrent({ ...actor, sessionFamilyId: 'bad' }),
    ).rejects.toThrow(UnauthorizedException);
    expect(prisma.user.findUnique).toHaveBeenCalledTimes(2);
  });

  it('batches active families, deduplicates tabs, rejects expired/revoked and wrong owner', async () => {
    const family = 'b534a9f0-9a3a-4b36-8177-1138201ab344';
    const expiredFamily = 'b534a9f0-9a3a-4b36-8177-1138201ab345';
    const revokedFamily = 'b534a9f0-9a3a-4b36-8177-1138201ab346';
    const bound = { ...actor, sessionFamilyId: family };
    const tab = { ...bound };
    const expired = { ...actor, sessionFamilyId: expiredFamily };
    const revoked = { ...actor, sessionFamilyId: revokedFamily };
    const wrongOwner = { ...bound, userId: 2 };
    prisma.user.findMany.mockResolvedValue([user, { ...user, id: 2 }]);
    prisma.authSession.findMany.mockResolvedValue([
      { userId: 1, familyId: family, expiresAt: new Date(Date.now() + 60000) },
      {
        userId: 1,
        familyId: expiredFamily,
        expiresAt: new Date(Date.now() - 1000),
      },
    ]);
    const result = await service.currentIdentities([
      bound,
      tab,
      expired,
      revoked,
      wrongOwner,
      actor,
    ]);
    expect([...result]).toEqual([bound, tab, actor]);
    expect(prisma.authSession.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.authSession.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          familyId: { in: [family, expiredFamily, revokedFamily] },
          revokedAt: null,
          expiresAt: { gt: expect.any(Date) },
        },
      }),
    );
  });

  it('rejects invalid role/school pairs in both single and batched checks', async () => {
    const linkedPlatform = { ...actor, role: UserRole.SUPER_ADMIN };
    const detachedTeacher = { ...actor, userId: 2, institutionId: null };
    const globalPlatform = {
      ...actor,
      userId: 3,
      role: UserRole.SUPER_ADMIN,
      institutionId: null,
    };
    const rows = [
      { ...user, role: UserRole.SUPER_ADMIN },
      { ...user, id: 2, institutionId: null, institution: null },
      {
        ...user,
        id: 3,
        role: UserRole.SUPER_ADMIN,
        institutionId: null,
        institution: null,
      },
    ];
    prisma.user.findUnique
      .mockResolvedValueOnce(rows[0])
      .mockResolvedValueOnce(rows[1])
      .mockResolvedValueOnce(rows[2]);
    await expect(service.assertCurrent(linkedPlatform)).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(service.assertCurrent(detachedTeacher)).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(
      service.assertCurrent(globalPlatform),
    ).resolves.toBeUndefined();
    prisma.user.findMany.mockResolvedValue(rows);
    expect(
      await service.currentIdentities([
        linkedPlatform,
        detachedTeacher,
        globalPlatform,
      ]),
    ).toEqual(new Set([globalPlatform]));
  });

  it('bounds family queries to 500 even with many devices of a single user', async () => {
    const actors = Array.from({ length: 501 }, (_, i) => ({
      ...actor,
      sessionFamilyId: `b534a9f0-9a3a-4b36-8177-${String(i).padStart(12, '0')}`,
    }));
    prisma.user.findMany.mockResolvedValue([user]);
    prisma.authSession.findMany.mockResolvedValue([]);
    expect(await service.currentIdentities(actors)).toEqual(new Set());
    expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.authSession.findMany).toHaveBeenCalledTimes(2);
    expect(
      prisma.authSession.findMany.mock.calls.map(
        ([query]) => query.where.familyId.in.length,
      ),
    ).toEqual([500, 1]);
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
