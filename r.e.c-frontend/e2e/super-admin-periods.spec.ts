import { expect, test } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';

test('P0 superadmin: configura período desde móvil, recupera errores y habilita ofertas de su colegio', async ({ page, browser, baseURL }) => {
  test.setTimeout(90_000);
  const fixture = loadE2eFixture();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/acceso-secretaria');
  await page.locator('#secretaria-email').fill(fixture.users.superAdmin.email);
  await page.locator('#secretaria-password').fill(fixture.password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/\/super-admin$/);
  const button = page.getByRole('button', { name: `Períodos de ${fixture.rollover.institution}` });
  let failRead = true;
  let failCreate = true;
  let postRequests = 0;
  await page.route('**/api/rec/institutions/*/periods', async route => {
    if (route.request().method() === 'POST') postRequests++;
    if (route.request().method() === 'GET' && failRead) {
      failRead = false;
      await route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({message:'Lectura sintética fallida'})});
    } else if (route.request().method() === 'POST' && failCreate) {
      failCreate = false;
      await route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({message:'Creación sintética fallida'})});
    } else {
      if (route.request().method() === 'POST') failRead = true;
      await route.continue();
    }
  });
  await button.click();
  const panel = page.getByRole('region', { name: `Períodos académicos · ${fixture.rollover.institution}` });
  await expect(panel.getByRole('alert')).toContainText('Lectura sintética fallida');
  await expect(panel.getByText(/aún no tiene períodos/)).toHaveCount(0);
  await expect(panel.getByRole('button',{name:'Crear período activo'})).toBeDisabled();
  await panel.getByRole('button',{name:'Reintentar consulta'}).click();
  const old = panel.getByRole('listitem').filter({hasText:fixture.rollover.oldPeriod});
  await expect(old.getByText('Activo',{exact:true})).toBeVisible();
  await expect(old.getByRole('button',{name:'Eliminar borrador'})).toHaveCount(0);
  // Editing an existing period from the mobile panel uses the validated route.
  await old.getByRole('button',{name:'Editar'}).click();
  const editor=old.locator('form');
  await editor.getByLabel('Fecha de fin').fill('2027-03-30');
  const saved=page.waitForResponse(r=>r.request().method()==='PATCH'&&/\/institutions\/[^/]+\/periods\/\d+$/.test(new URL(r.url()).pathname));
  await editor.getByRole('button',{name:'Guardar cambios'}).click();
  expect((await saved).status()).toBe(200);
  await expect(panel.getByRole('status').filter({hasText:'Período actualizado'})).toBeVisible();
  await expect(old.getByText(/30\/0?3\/2027/)).toBeVisible();


  await panel.getByLabel('Nombre del período').fill('Rollover nuevo E2E');
  await panel.getByLabel('Código',{exact:true}).fill('ROLL-NEW');
  await panel.getByLabel('Fecha de inicio').fill('2027-04-01');
  await panel.getByLabel('Fecha de fin').fill('2027-06-30');
  const confirm = () => page.once('dialog', dialog => {
    expect(dialog.message()).toContain('No se copiarán matrículas, evaluaciones ni notas');
    return dialog.accept();
  });
  confirm();
  await panel.getByRole('button',{name:'Crear período activo'}).click();
  await expect(panel.getByRole('alert')).toContainText('Creación sintética fallida');
  await expect(panel.getByLabel('Código',{exact:true})).toHaveValue('ROLL-NEW');
  await expect(old.getByText('Activo',{exact:true})).toBeVisible();
  confirm();
  const response = page.waitForResponse(r => r.request().method()==='POST' && /\/institutions\/[^/]+\/periods$/.test(new URL(r.url()).pathname));
  await panel.getByRole('button',{name:'Crear período activo'}).click();
  const createdResponse = await response;
  expect(createdResponse.status()).toBe(201);
  const created = await createdResponse.json() as { id: number };
  await expect(panel.getByRole('status').filter({hasText:'Período creado y activado'})).toBeVisible();
  await expect(panel.getByRole('alert')).toContainText('El cambio se guardó, pero no se pudo actualizar la lista');
  await expect(panel.getByRole('button',{name:'Crear período activo'})).toBeDisabled();
  await panel.getByRole('button',{name:'Reintentar consulta'}).click();
  await expect(old.getByText('Cerrado',{exact:true})).toBeVisible();
  expect(postRequests).toBe(2);
  await expect(panel.getByRole('listitem').filter({hasText:'Rollover nuevo E2E'}).getByText('Activo',{exact:true})).toBeVisible();
  await expect(panel.getByRole('button',{name:'Eliminar borrador'})).toHaveCount(0);

  // Verify true BFF/API→database with the institution's own secretary; platform
  // administration must not grant access to individual academic records.
  const secretary = await browser.newContext({ baseURL });
  try {
    const login = await secretary.request.post('/api/rec/auth/login',{data:{email:fixture.rollover.secretaryEmail,password:fixture.password}});
    expect(login.status()).toBe(201);
    const auth = await login.json();
    expect((await secretary.request.post('/api/auth/session',{data:{token:auth.access_token,refreshToken:auth.refresh_token}})).ok()).toBeTruthy();
    const groups = await secretary.request.get('/api/rec/academic/groups');
    expect(groups.ok()).toBeTruthy();
    const group = (await groups.json()).data.find((g:{nombre:string})=>g.nombre===fixture.rollover.group);
    expect(group).toBeTruthy();
    const offerings = await secretary.request.get(`/api/rec/academic/groups/${group.id}/offerings`);
    expect(offerings.ok()).toBeTruthy();
    const data = await offerings.json();
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({academicPeriodId:created.id,subject:{nombre:fixture.rollover.subject},academicEvaluations:[]});
    expect(data[0].teacherAssignments).toHaveLength(1);
  } finally { await secretary.close(); }

  for (const width of [320,390,768,1024,1440]) {
    await page.setViewportSize({width,height:844});
    await expect(panel).toBeVisible();
    try {
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),{message:`Desbordamiento a ${width}px`}).toBeLessThanOrEqual(1);
    } catch (error) {
      console.log(await page.evaluate(() => [...document.querySelectorAll('main *')].filter(el => el.getBoundingClientRect().right > window.innerWidth + 1).slice(0,10).map(el => ({ tag:el.tagName,cls:el.className,width:el.getBoundingClientRect().width,right:el.getBoundingClientRect().right }))));
      throw error;
    }
  }
  await panel.getByRole('button',{name:'Cerrar panel'}).click();
  await expect(panel).toHaveCount(0);
  await button.click();
  await expect(panel.getByText('Rollover nuevo E2E',{exact:true})).toBeVisible();
});
