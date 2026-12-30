import * as bcrypt from 'bcryptjs';
import {
  hashRefreshToken,
  matchesRefreshToken,
} from '../../../src/auth/refresh-token-hash.util';

describe('refresh token hashing', () => {
  it('hashes the entire token, including bytes beyond bcrypt limit', async () => {
    const prefix = 'x'.repeat(72);
    const first = prefix + 'a';
    const second = prefix + 'b';
    const digest = hashRefreshToken(first);
    expect(digest).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(digest).not.toBe(hashRefreshToken(second));
    await expect(matchesRefreshToken(first, digest)).resolves.toBe(true);
    await expect(matchesRefreshToken(second, digest)).resolves.toBe(false);
  });

  it('keeps legacy bcrypt sessions compatible and rejects malformed hashes', async () => {
    const legacy = await bcrypt.hash('legacy-refresh', 4);
    await expect(matchesRefreshToken('legacy-refresh', legacy)).resolves.toBe(
      true,
    );
    await expect(matchesRefreshToken('other-refresh', legacy)).resolves.toBe(
      false,
    );
    await expect(
      matchesRefreshToken('legacy-refresh', 'sha256:invalid'),
    ).resolves.toBe(false);
  });
});
