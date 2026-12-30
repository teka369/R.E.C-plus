import { expect, test, type BrowserContext } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';

async function login(
  context: BrowserContext,
  role: 'estudiante' | 'profesor' = 'estudiante',
) {
  const f = loadE2eFixture();
  const res = await context.request.post('/api/rec/auth/login', {
    data: { email: f.users[role].email, password: f.password },
  });
  expect(res.status()).toBe(201);
  return res.json();
}
test('P0 BFF: una pareja access/refresh de distintas cuentas no se acepta', async ({
  context,
}) => {
  const a = await login(context);
  const b = await login(context, 'profesor');
  const res = await context.request.post('/api/auth/session', {
    data: { token: a.access_token, refreshToken: b.refresh_token },
  });
  expect(res.status()).toBe(401);
  expect(
    (await context.cookies()).find((c) => c.name === 'rec_refresh'),
  ).toBeUndefined();
});

test('P0 BFF: rechaza tokens de dos inicios de sesión del mismo usuario sin alterar cookies', async ({
  context,
}) => {
  const first = await login(context);
  const second = await login(context);
  expect(
    (
      await context.request.post('/api/auth/session', {
        data: { token: first.access_token, refreshToken: first.refresh_token },
      })
    ).status(),
  ).toBe(200);
  const old = (await context.cookies()).find(
    (c) => c.name === 'rec_refresh',
  )!.value;
  const res = await context.request.post('/api/auth/session', {
    data: { token: first.access_token, refreshToken: second.refresh_token },
  });
  expect(res.status()).toBe(401);
  expect(
    res.headersArray().filter((h) => h.name.toLowerCase() === 'set-cookie'),
  ).toHaveLength(0);
  expect(
    (await context.cookies()).find((c) => c.name === 'rec_refresh')!.value,
  ).toBe(old);
  expect((await context.request.get('/api/rec/users/me')).status()).toBe(200);
});

test('P0 BFF: cerrar sesión invalida inmediatamente access copiado, incluso si solo se persistió access', async ({
  context,
  baseURL,
}) => {
  const first = await login(context);
  const second = await login(context);
  const persist = (token: string, refreshToken?: string) =>
    context.request.post('/api/auth/session', {
      data: { token, refreshToken },
    });
  expect((await persist(first.access_token)).status()).toBe(200);
  expect(
    (await context.cookies()).find((c) => c.name === 'rec_refresh'),
  ).toBeUndefined();
  expect((await context.request.get('/api/rec/users/me')).status()).toBe(200);
  const close = await context.request.delete('/api/auth/session');
  expect(close.status()).toBe(200);
  expect(await close.json()).toMatchObject({
    revocation: 'confirmed',
    localCleared: true,
  });
  // Reinsert the old synthetic cookie to simulate a copied token; the
  // actual BFF proxy/Nest guard, not middleware routing, must deny it.
  await context.addCookies([
    { name: 'rec_token', value: first.access_token, url: baseURL! },
  ]);
  expect((await context.request.get('/api/rec/users/me')).status()).toBe(401);
  expect(
    (
      await context.request.post('/api/rec/auth/refresh', {
        data: { refresh_token: first.refresh_token },
      })
    ).status(),
  ).toBe(401);
  expect(
    (await persist(second.access_token, second.refresh_token)).status(),
  ).toBe(200);
  expect((await context.request.get('/api/rec/users/me')).status()).toBe(200);
});

test('P0 BFF: refresh mantiene access anterior vigente hasta cerrar la familia', async ({
  context,
  baseURL,
}) => {
  const first = await login(context);
  expect(
    (
      await context.request.post('/api/auth/session', {
        data: { token: first.access_token, refreshToken: first.refresh_token },
      })
    ).status(),
  ).toBe(200);
  expect((await context.request.post('/api/auth/refresh')).status()).toBe(200);
  const successor = (await context.cookies()).find(
    (c) => c.name === 'rec_token',
  )!.value;
  await context.addCookies([
    { name: 'rec_token', value: first.access_token, url: baseURL! },
  ]);
  expect((await context.request.get('/api/rec/users/me')).status()).toBe(200);
  expect((await context.request.delete('/api/auth/session')).status()).toBe(
    200,
  );
  for (const token of [first.access_token, successor]) {
    await context.addCookies([
      { name: 'rec_token', value: token, url: baseURL! },
    ]);
    expect((await context.request.get('/api/rec/users/me')).status()).toBe(401);
  }
});

test('P0 BFF: cookies antiguas mezcladas no renuevan ni cierran la familia ajena', async ({
  context,
  baseURL,
}) => {
  const first = await login(context);
  const other = await login(context, 'profesor');
  expect(
    (
      await context.request.post('/api/auth/session', {
        data: { token: first.access_token, refreshToken: first.refresh_token },
      })
    ).status(),
  ).toBe(200);
  const refreshCookie = (await context.cookies()).find(
    (c) => c.name === 'rec_refresh',
  )!;
  await context.addCookies([{ ...refreshCookie, value: other.refresh_token }]);
  expect((await context.request.post('/api/auth/refresh')).status()).toBe(401);
  expect(
    (await context.cookies()).find((c) => c.name === 'rec_refresh')?.value,
  ).toBe(other.refresh_token);
  const close = await context.request.delete('/api/auth/session');
  expect(close.status()).toBe(200);
  expect(await close.json()).toMatchObject({ revocation: 'confirmed' });
  await context.addCookies([
    { name: 'rec_token', value: first.access_token, url: baseURL! },
  ]);
  expect((await context.request.get('/api/rec/users/me')).status()).toBe(401);
  // Original token of the unrelated professor has neither been rotated nor
  // revoked by the mismatched cookie requests.
  const rotate = await context.request.post('/api/rec/auth/refresh', {
    data: { refresh_token: other.refresh_token },
  });
  expect(rotate.status()).toBe(201);
});
