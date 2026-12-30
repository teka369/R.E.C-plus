import { expect, test, type BrowserContext } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';
import { LoginPage } from './pages/LoginPage';

const newPassword = 'NewSyntheticPassword20!';
const oldPassword = 'OriginalSynthetic20!';
const cases = [
  {
    role: 'ESTUDIANTE',
    path: '/estudiante',
    passwordPath: '/estudiante/cambiar-contrasena',
    temporary: false,
  },
  {
    role: 'PROFESOR',
    path: '/docente',
    passwordPath: '/docente/cambiar-contrasena',
    temporary: true,
  },
  {
    role: 'SECRETARIA',
    path: '/secretaria',
    passwordPath: '/profile',
    temporary: true,
  },
] as const;
type Case = (typeof cases)[number];

async function issue(context: BrowserContext, email: string, password: string) {
  const login = await context.request.post('/api/rec/auth/login', {
    data: { email, password },
  });
  expect(login.status()).toBe(201);
  return login.json();
}
async function createUser(context: BrowserContext, item: Case) {
  const f = loadE2eFixture();
  const admin = await issue(context, f.users.secretaria.email, f.password);
  expect(
    (
      await context.request.post('/api/auth/session', {
        data: { token: admin.access_token, refreshToken: admin.refresh_token },
      })
    ).ok(),
  ).toBe(true);
  const email = `credential-lifecycle-${item.role.toLowerCase()}@test.edu`;
  const res = await context.request.post('/api/rec/users', {
    data: {
      nombres: 'Prueba',
      apellidos: 'Credenciales',
      email,
      role: item.role,
      ...(!item.temporary ? { password: oldPassword } : {}),
    },
  });
  expect(res.status()).toBe(201);
  const created = await res.json();
  const password = item.temporary ? created.temporaryPassword : oldPassword;
  expect(password).toBeTruthy();
  await context.clearCookies();
  return { email, password, publicId: created.publicId };
}

for (const item of cases) {
  test(`P0 cambio de contraseña real: ${item.role}, revoca otras sesiones y reingresa`, async ({
    page,
    context,
  }) => {
    test.setTimeout(90_000);
    const created = await createUser(context, item);
    const other = await issue(context, created.email, created.password);
    const loginPage = new LoginPage(page);
    const admin = item.role === 'SECRETARIA';
    const loginRoute = admin ? '/acceso-secretaria' : '/login';
    await (admin
      ? loginPage.loginAsSecretaria(created.email, created.password)
      : loginPage.loginAsStudentOrTeacher(created.email, created.password));
    if (item.temporary)
      await expect(page).toHaveURL(new RegExp(item.passwordPath + '$'), {
        timeout: 30_000,
      });
    else {
      await expect(page).toHaveURL(new RegExp(item.path + '$'), {
        timeout: 30_000,
      });
      await dismissWelcomeIfPresent(page, 8_000);
      await page.goto(item.passwordPath);
    }
    await dismissWelcomeIfPresent(page, 2_000);
    if (admin) {
      await expect(page.getByLabel('Correo', { exact: true })).toHaveAttribute(
        'readonly',
        '',
      );
      await page
        .getByRole('button', { name: 'Cambiar Contraseña', exact: true })
        .click();
    }
    const current = page.getByLabel('Contraseña actual', { exact: true });
    const fresh = page.getByLabel('Nueva contraseña', { exact: true });
    const confirm = page.getByLabel('Confirmar nueva contraseña', {
      exact: true,
    });
    await expect(current).toBeVisible();
    await current.fill('IncorrectPassword!');
    await fresh.fill(newPassword);
    await confirm.fill(newPassword);
    await page
      .getByRole('button', { name: 'Guardar nueva contraseña' })
      .click();
    await expect(
      page.getByRole('alert').filter({ hasText: /contraseña actual/i }),
    ).toBeVisible();
    await current.fill(created.password);
    await page
      .getByRole('button', { name: 'Guardar nueva contraseña' })
      .click();
    await expect(page).toHaveURL(
      new RegExp(loginRoute + '\\?reauth=1&passwordChanged=1$'),
      { timeout: 30_000 },
    );
    await expect(
      page.getByRole('status').filter({ hasText: 'Contraseña actualizada' }),
    ).toBeVisible();
    expect(
      (await context.cookies()).some(
        (c) => c.name === 'rec_refresh' && c.value,
      ),
    ).toBe(false);
    expect(
      (
        await context.request.post('/api/rec/auth/refresh', {
          data: { refresh_token: other.refresh_token },
        })
      ).status(),
    ).toBe(401);
    await (admin
      ? loginPage.loginAsSecretaria(created.email, newPassword)
      : loginPage.loginAsStudentOrTeacher(created.email, newPassword));
    await expect(page).toHaveURL(new RegExp(item.path + '$'), {
      timeout: 30_000,
    });
  });
}
