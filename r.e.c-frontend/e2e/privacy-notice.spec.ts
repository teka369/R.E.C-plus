import { expect, test } from "@playwright/test";
import { PRIVACY_NOTICE } from "../lib/privacyNotice";

for (const origin of ["/", "/login", "/acceso-secretaria", "/Contacto"]) {
  test(`privacy information is reachable before sharing data from ${origin}`, async ({ page, context }) => {
    expect(await context.cookies()).toEqual([]);
    await page.goto(origin);
    const link = page.getByRole("link", { name: PRIVACY_NOTICE.label, exact: true }).first();
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", PRIVACY_NOTICE.href);

    if (origin !== "/") {
      const beforeFirstInput = await link.evaluate(element => {
        const input = document.querySelector("main input, section input");
        return input !== null &&
          Boolean(element.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING);
      });
      expect(beforeFirstInput).toBe(true);
    }

    await link.focus();
    await expect(link).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/privacidad$/);
    await expect(page.getByRole("heading", { level: 1, name: PRIVACY_NOTICE.label })).toBeVisible();
    await expect(page.getByText(PRIVACY_NOTICE.revision, { exact: false })).toBeVisible();
    await expect(page.getByText("La política de tratamiento y el aviso de privacidad definitivos están pendientes de aprobación.", { exact: false })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Tus derechos" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Contacto general \(no es el canal formal/ })).toHaveAttribute("href", "/Contacto");
    await expect(page.locator("main input, main textarea, main form")).toHaveCount(0);
  });
}

test("privacy information is readable without JavaScript on mobile", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false, viewport: { width: 320, height: 760 } });
  try {
    const page = await context.newPage();
    const response = await page.goto(PRIVACY_NOTICE.href);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: PRIVACY_NOTICE.label })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  } finally {
    await context.close();
  }
});
