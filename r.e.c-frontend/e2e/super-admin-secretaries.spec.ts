import { expect, test } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';

test('P0 plataforma: apertura de colegio, recuperación de Secretaría y contraseña temporal sin exponer secretos', async ({page, browser}) => {
  test.setTimeout(120_000);
  const fixture=loadE2eFixture();
  const label='Ciclo40 colegio '+Date.now();
  const email='c40-'+Date.now()+'@e2e.test';
  const firstPassword=' InicialSegura2027! ';
  const nextPassword=' TemporalSegura2027! ';
  await page.setViewportSize({width:390,height:844});
  await page.goto('/acceso-secretaria');
  await page.locator('#secretaria-email').fill(fixture.users.superAdmin.email);
  await page.locator('#secretaria-password').fill(fixture.password);
  await page.getByRole('button',{name:'Ingresar'}).click();
  await expect(page).toHaveURL(/\/super-admin$/);
  await page.getByRole('textbox',{name:'Nombre de la institución'}).fill(label);
  await page.getByRole('textbox',{name:'Nombres de secretaría 1'}).fill('Cuenta');
  await page.getByRole('textbox',{name:'Apellidos de secretaría 1'}).fill('Sintética');
  await page.getByRole('textbox',{name:'Correo de secretaría 1'}).fill(email);
  await page.getByLabel('Contraseña inicial de secretaría 1').fill(firstPassword);
  const createdResponse=page.waitForResponse(r=>r.url().endsWith('/institutions/provision')&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Provisionar',exact:true}).click();
  const created=await createdResponse;
  expect(created.status()).toBe(201);
  const payload=await created.json() as {institution:{publicId:string};secretarias:{publicId:string;mustChangePassword:boolean}[]};
  expect(payload.secretarias).toHaveLength(1);
  expect(payload.secretarias[0].mustChangePassword).toBe(true);
  expect(payload.secretarias[0]).not.toHaveProperty('password');
  expect(payload.secretarias[0]).not.toHaveProperty('codigo');
  await expect(page.getByRole('status').filter({hasText:'deben cambiar su contraseña'})).toBeVisible();

  const search=page.getByRole('textbox',{name:'Buscar colegio'});
  await search.fill(label);
  const trigger=page.getByRole('button',{name:`Cuentas de Secretaría de ${label}`});
  const listPath=`**/api/rec/institutions/${payload.institution.publicId}/secretarias*`;
  let reads=0;
  await page.route(listPath,async route=>{
    reads++;
    if(reads===1)return route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({message:'Fallo sintético de carga'})});
    await route.continue();
  });
  await trigger.click();
  const panel=page.getByRole('region',{name:`Cuentas de Secretaría · ${label}`});
  await expect(panel.getByRole('alert')).toContainText('Fallo sintético de carga');
  await panel.getByRole('button',{name:'Actualizar cuentas'}).click();
  await expect(panel.getByText(email,{exact:true})).toBeVisible();
  await expect(panel.getByText('Cambio de contraseña pendiente')).toBeVisible();
  for(const width of [320,390,768,1024,1440]){
    await page.setViewportSize({width,height:844});
    await expect(panel).toBeVisible();
    await expect.poll(()=>panel.evaluate(el=>el.scrollWidth-el.clientWidth),{message:`Panel sin overflow en ${width}px`}).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({width:390,height:844});

  // Archive via existing scoped administration API, then recover through UI.
  const archived=await page.request.delete('/api/rec/users/'+payload.secretarias[0].publicId);
  expect(archived.status()).toBe(200);
  await panel.getByRole('button',{name:'Actualizar cuentas'}).click();
  await expect(panel.getByText('Archivada',{exact:true})).toBeVisible();
  page.once('dialog',d=>{expect(d.message()).toContain('no se recuperan');return d.accept()});
  const restoredResponse=page.waitForResponse(r=>r.url().endsWith('/admin/restore/secretaries/'+payload.secretarias[0].publicId)&&r.request().method()==='PATCH');
  await panel.getByRole('button',{name:'Restaurar cuenta de Cuenta Sintética'}).click();
  const restored=await restoredResponse;
  expect(restored.status()).toBe(200);
  expect(await restored.json()).toMatchObject({requiresPasswordReset:true});
  await expect(panel.getByRole('status').filter({hasText:'Cuenta restaurada'})).toBeVisible();
  const field=panel.getByLabel('Contraseña temporal',{exact:true});
  const confirm=panel.getByLabel('Confirmar contraseña temporal',{exact:true});
  await field.fill(nextPassword);
  await confirm.fill('No coincide');
  const assign=panel.getByRole('button',{name:'Asignar contraseña temporal'});
  await expect(assign).toBeDisabled();
  await confirm.fill(nextPassword);
  page.once('dialog',d=>{expect(d.message()).toContain('cerrarán sus sesiones');return d.accept()});
  const resetResponse=page.waitForResponse(r=>r.url().endsWith('/users/'+payload.secretarias[0].publicId+'/password')&&r.request().method()==='PATCH');
  await assign.click();
  expect((await resetResponse).status()).toBe(200);
  await expect(panel.getByRole('status').filter({hasText:'Contraseña temporal asignada'})).toBeVisible();
  await expect(field).toHaveCount(0);
  await panel.getByRole('button',{name:'Cerrar panel'}).click();
  await expect(panel).toHaveCount(0);
  await expect(trigger).toBeFocused();
  // New credentials work; the initial password cannot be revived.
  const isolated=await browser.newContext({baseURL:page.url()});
  try{
    expect((await isolated.request.post('/api/rec/auth/login',{data:{email,password:firstPassword}})).status()).toBe(401);
    expect((await isolated.request.post('/api/rec/auth/login',{data:{email,password:nextPassword.trim()}})).status()).toBe(401);
    const fresh=await isolated.request.post('/api/rec/auth/login',{data:{email,password:nextPassword}});
    expect(fresh.status()).toBe(201);
    expect((await fresh.json()).user.mustChangePassword).toBe(true);
  }finally{
    await isolated.close();
  }
});
