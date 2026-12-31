import { expect, test } from '@playwright/test';
import { parseImportCsv, parseImportFile, parseImportJson, validateImport } from '../lib/bulk-import';
import { loadE2eFixture } from './fixtures/load-fixture';

test('import parser preserves quoted CSV, row numbers, explicit roles and password bytes', async () => {
  const header = 'nombres,apellidos,email,role,password';
  const rows = parseImportCsv('\uFEFF' + header + '\r\n" Ana, María ","A ""B""",TEST@Example.edu,profesor," a b c d "\r\n\r\n"Dos\nLíneas",Pérez,other@example.edu,ERROR,\r\n');
  expect(rows).toEqual([
    { nombres: 'Ana, María', apellidos: 'A "B"', email: 'test@example.edu', role: 'PROFESOR', password: ' a b c d ', row: 2 },
    { nombres: 'Dos\nLíneas', apellidos: 'Pérez', email: 'other@example.edu', role: 'ERROR', password: undefined, row: 4 },
  ]);
  expect(parseImportCsv('nombres;apellidos;email;role\nAna;Pérez;a@example.edu;ESTUDIANTE')[0]).toMatchObject({ row: 2, role: 'ESTUDIANTE' });
  const invalid = parseImportJson(JSON.stringify([
    { nombres: 'Ana', apellidos: 'B', email: 'X@Example.edu', role: 'inventado' },
    { nombres: 'Ana', apellidos: 'B', email: 'x@example.edu', password: '😃'.repeat(19) },
  ]));
  const issues = validateImport(invalid, new Set(), new Set());
  for (const row of issues) {
    expect(row).toContain('Selecciona un rol válido.');
    expect(row).toContain('Correo duplicado en el archivo.');
  }
  expect(issues[1]).toContain('La contraseña es demasiado larga. Usa una de hasta 72 bytes.');
  expect(() => parseImportCsv(header + '\n"sin cerrar,X,x@example.edu,PROFESOR')).toThrow(/comillas sin cerrar/);
  expect(() => parseImportCsv('nombres,apellidos,email\nA,B,x@example.edu')).toThrow(/encabezados/);
  expect(() => parseImportCsv(header + '\nA,B,C,x@example.edu,PROFESOR,algo')).toThrow(/columnas/);
  expect(() => parseImportJson(JSON.stringify(Array.from({ length: 201 }, () => ({}))))).toThrow(/200/);
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('usuarios');
  sheet.addRow(['nombres', 'apellidos', 'email', 'role']);
  sheet.getRow(5).values = ['Ana', 'Pérez', 'ana@example.edu', 'PROFESOR'];
  const bytes = await wb.xlsx.writeBuffer();
  const parsed = await parseImportFile(new File([new Uint8Array(bytes)], 'users.xlsx'));
  expect(parsed).toEqual([{ nombres: 'Ana', apellidos: 'Pérez', email: 'ana@example.edu', role: 'PROFESOR', password: undefined, row: 5 }]);
});

test('P0 bulk UI blocks invalid roles, verifies exact school emails and registers only selected valid rows', async ({ page, context }) => {
  test.setTimeout(120_000);
  const fixture = loadE2eFixture();
  const login = await context.request.post('/api/rec/auth/login', { data: { email: fixture.users.secretaria.email, password: fixture.password } });
  expect(login.status()).toBe(201);
  const pair = await login.json();
  expect((await context.request.post('/api/auth/session', { data: { token: pair.access_token, refreshToken: pair.refresh_token } })).ok()).toBe(true);
  const email = 'c36.import.selected@e2e.test';
  let createdPublicId: string | null = null;
  const writes: unknown[] = [];
  let failedOnce = false;
  await page.route('**/api/rec/users/bulk/preflight', async (route) => {
    if (!failedOnce) {
      failedOnce = true;
      await route.fulfill({ status: 502, body: '{"message":"synthetic preflight outage"}', contentType: 'application/json' });
    } else await route.continue();
  });
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/rec/users/bulk') writes.push(request.postDataJSON());
  });
  try {
    await page.goto('/secretaria/registro-masivo');
    const values = [
      'nombres,apellidos,email,role',
      'Rol,Incorrecto,c36.invalid@e2e.test,NO_EXISTE',
      `"Ana, María",Gómez,${email},PROFESOR`,
      `Existente,Alumno,${fixture.users.estudiante.email},ESTUDIANTE`,
      'Dupe,Uno,c36.duplicate@e2e.test,ESTUDIANTE',
      'Dupe,Dos,C36.DUPLICATE@e2e.test,ESTUDIANTE',
      ...Array.from({ length: 17 }, (_, i) => `Alumno,Prueba,c36.other.${i}@e2e.test,ESTUDIANTE`),
      'Sin,Rol,c36.no-role@e2e.test,',
    ];
    await page.getByLabel('Archivo de usuarios').setInputFiles({ name: 'usuarios.csv', mimeType: 'text/csv', buffer: Buffer.from(values.join('\n')) });
    await expect(page.getByText('No se pudieron comprobar los correos.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Registrar \(/ })).toBeDisabled();
    await page.getByRole('button', { name: 'Reintentar comprobación' }).click();
    await expect(page.getByText('Correo ya reservado en tu institución.')).toBeVisible();
    await expect(page.getByLabel('Rol fila 2', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('Seleccionar fila 2', { exact: true })).toBeDisabled();
    await expect(page.getByLabel('Nombres fila 3', { exact: true })).toHaveValue('Ana, María');
    await expect(page.getByText('Correo duplicado en el archivo.')).toHaveCount(2);
    await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
    await expect(page.getByLabel('Rol fila 24', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('Seleccionar fila 24', { exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Anterior', exact: true }).click();
    await page.getByLabel('Seleccionar fila 3', { exact: true }).check();
    await expect(page.getByRole('button', { name: 'Registrar (1 fila válida)' })).toBeEnabled();
    await page.getByRole('button', { name: 'Registrar (1 fila válida)' }).click();
    await expect(page.getByText('Creados: 1 · Fallidos: 0')).toBeVisible({ timeout: 30_000 });
    expect(writes).toHaveLength(1);
    expect(writes[0]).toEqual([{ nombres: 'Ana, María', apellidos: 'Gómez', email, role: 'PROFESOR' }]);
    const lookup = await context.request.get('/api/rec/users', { params: { q: email, limit: 10 } });
    expect(lookup.ok()).toBe(true);
    const exact = (await lookup.json()).data.find((u: { email: string }) => u.email === email);
    expect(exact).toMatchObject({ nombres: 'Ana, María', role: 'PROFESOR' });
    createdPublicId = exact.publicId;
    const resultHeading = page.getByRole('heading', { name: '3. Resultado' }).locator('..');
    await expect(resultHeading.getByRole('row').nth(1).getByRole('cell').first()).toHaveText('3');
    await expect(page.getByLabel('Seleccionar fila 3', { exact: true })).toBeDisabled();
    await expect(page.getByText('Registrado', { exact: true })).toBeVisible();
    // Replacing the file cannot reuse the old selection or editable DOM.
    await page.getByLabel('Archivo de usuarios').setInputFiles({ name: 'other.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([{ nombres: 'Nuevo', apellidos: 'Archivo', email: 'c36.new@e2e.test', role: 'ESTUDIANTE' }])) });
    await expect(page.getByLabel('Nombres fila 1', { exact: true })).toHaveValue('Nuevo');
    await expect(page.getByRole('button', { name: 'Registrar (1 fila válida)' })).toBeEnabled();
    await expect(page.getByLabel('Seleccionar fila 1', { exact: true })).not.toBeChecked();
    expect(writes).toHaveLength(1);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    }
  } finally {
    if (createdPublicId) await context.request.delete('/api/rec/users/' + createdPublicId);
  }
});
