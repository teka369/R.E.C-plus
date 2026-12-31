import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtStrategy } from '../../../src/auth/jwt.strategy';
import { UserRole } from '../../../src/users/dto/user-role.enum';

describe('JWT strategy identity scope', () => {
  const identities = { assertCurrent: jest.fn() };
  const strategy = new JwtStrategy(
    new ConfigService({ JWT_SECRET: 'synthetic-test-secret' }),
    identities as never,
  );
  const payload = {
    sub: 1,
    role: UserRole.PROFESOR,
    email: 'synthetic@test.edu',
    institutionId: 1,
    exp: Math.floor(Date.now() / 1000) + 600,
  };
  beforeEach(() => jest.clearAllMocks());

  it.each([
    { role: UserRole.SUPER_ADMIN, institutionId: 1 },
    { role: UserRole.SECRETARIA, institutionId: null },
    { role: UserRole.PROFESOR, institutionId: null },
    { role: UserRole.ESTUDIANTE, institutionId: null },
  ])('rejects malformed signed scope before any lookup: %j', async (scope) => {
    await expect(strategy.validate({ ...payload, ...scope })).rejects.toThrow(
      UnauthorizedException,
    );
    expect(identities.assertCurrent).not.toHaveBeenCalled();
  });

  it('checks a well-scoped family-bound JWT through the current identity service', async () => {
    const sessionFamilyId = 'b534a9f0-9a3a-4b36-8177-1138201ab344';
    await expect(
      strategy.validate({ ...payload, sessionFamilyId }),
    ).resolves.toMatchObject({
      userId: payload.sub,
      institutionId: payload.institutionId,
      sessionFamilyId,
    });
    expect(identities.assertCurrent).toHaveBeenCalledWith(
      expect.objectContaining({ userId: payload.sub, sessionFamilyId }),
    );
  });
});
