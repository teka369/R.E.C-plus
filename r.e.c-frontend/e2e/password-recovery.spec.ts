import { test, expect } from '@playwright/test';
import { PasswordRecoveryPage } from './pages/PasswordRecoveryPage';

/**
 * TEST 6 — Recuperación de contraseña P0
 *
 * No requiere sesión activa.
 * Usa route mocking para simular respuestas del backend.
 */
test.describe('TEST 6 — Recuperación de contraseña', () => {
  test('Recuperación por email: muestra confirmación de envío', async ({ page }) => {
    const recoveryPage = new PasswordRecoveryPage(page);

    // Mock the backend POST /auth/forgot-password
    await page.route('**/auth/forgot-password', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Email sent' }),
      });
    });

    await recoveryPage.goto();

    // Submit email
    await recoveryPage.submitEmail('student@test.edu');

    // Should show confirmation message
    await recoveryPage.expectEmailSentConfirmation();
  });

  test('Recuperación por código ya no está en la UI', async ({ page }) => {
    const recoveryPage = new PasswordRecoveryPage(page);
    await recoveryPage.goto();
    await expect(page.getByText(/usa tu código/i)).toHaveCount(0);
    await expect(page.locator('#forgot-codigo')).toHaveCount(0);
  });

  test('Reset de contraseña: formulario completo con token válido', async ({ page }) => {
    const recoveryPage = new PasswordRecoveryPage(page);
    const fakeToken = 'valid-reset-token';

    // Mock the backend POST /auth/reset-password
    await page.route('**/auth/reset-password', async (route) => {
      const body = route.request().postDataJSON() as { token?: string; password?: string };
      if (body.token === fakeToken && body.password) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Password reset successful' }),
        });
      } else {
        await route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: JSON.stringify({ message: 'Invalid token' }),
        });
      }
    });

    await recoveryPage.gotoResetPage(fakeToken);

    // Fill new password
    await recoveryPage.fillNewPassword('NewSecurePass123!', 'NewSecurePass123!');

    await recoveryPage.submitReset();

    // Should show success message
    await recoveryPage.expectResetSuccess();
  });

  test('Reset: consume el token de sesión una sola vez y admite editarlo', async ({ page }) => {
    await page.goto('/forgot-password');
    await page.evaluate(() => sessionStorage.setItem('rec_password_reset_token', 'stored-token'));
    await page.goto('/reset-password');
    const tokenInput = page.getByLabel('Token de recuperación');
    await expect(tokenInput).toHaveValue('stored-token');
    expect(await page.evaluate(() => sessionStorage.getItem('rec_password_reset_token'))).toBeNull();

    await page.reload();
    await expect(tokenInput).toHaveValue('');
    await tokenInput.fill('  manually-corrected-token  ');
    await page.getByLabel('Nueva contraseña', { exact: true }).fill('NewSecurePass123!');
    await page.getByLabel('Confirmar contraseña').fill('NewSecurePass123!');

    let submittedToken: string | undefined;
    await page.route('**/auth/reset-password', async (route) => {
      submittedToken = route.request().postDataJSON().token;
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.getByRole('button', { name: 'Restablecer contraseña' }).click();
    await expect(page.getByRole('heading', { name: 'Contraseña actualizada' })).toBeVisible();
    expect(submittedToken).toBe('manually-corrected-token');
  });

  test('Reset: permite escribir el token si sessionStorage está bloqueado', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'sessionStorage', {
        configurable: true,
        get() { throw new DOMException('Storage disabled', 'SecurityError'); },
      });
    });
    await page.goto('/reset-password');
    await page.getByRole('button', { name: 'Restablecer contraseña' }).click();
    await expect(page.locator('form').getByRole('alert')).toContainText('Ingresa el token');
    await page.getByLabel('Token de recuperación').fill('manual-token');
    await page.getByRole('button', { name: 'Restablecer contraseña' }).click();
    await expect(page.locator('form').getByRole('alert')).toContainText('al menos 8 caracteres');
  });

  test('Reset de contraseña: token inválido muestra error', async ({ page }) => {
    const recoveryPage = new PasswordRecoveryPage(page);

    await page.route('**/auth/reset-password', async (route) => {
      await route.fulfill({
        status: 400,
        contentType: 'application/json',
        body: JSON.stringify({
          message: 'El enlace de restablecimiento es inválido o ha expirado.',
        }),
      });
    });

    await recoveryPage.gotoResetPage('token-invalido');
    await recoveryPage.fillNewPassword('NewSecurePass123!', 'NewSecurePass123!');
    await recoveryPage.submitReset();

    await expect(
      page.getByText('El enlace de restablecimiento es inválido o ha expirado.'),
    ).toBeVisible({ timeout: 10_000 });
  });
});
