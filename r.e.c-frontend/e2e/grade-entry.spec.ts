import { test, expect, type Page } from '@playwright/test';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';
import { displayName, loadE2eFixture } from './fixtures/load-fixture';
import { testUser } from './fixtures/users';

test.describe('Ingreso de notas (PROFESOR)', () => {
  test('guarda 4.2 y el valor sigue tras recargar', async ({ page }) => {
    test.setTimeout(60_000);
    const fixture = loadE2eFixture();
    const student = displayName(fixture.users.nota);
    let offeringGets=0;
    page.on('request',req=>{if(req.method()==='GET'&&/academic\/groups\/\d+\/offerings/.test(req.url())) offeringGets++;});

    await page.goto('/docente/gestion-academica');
    await dismissWelcomeIfPresent(page);
    await expect(page.getByLabel('Grupo activo')).toContainText(
      fixture.teacherGroupLabel,
      { timeout: 20_000 },
    );
    await expect(
      page.getByText('No tienes grupos asignados'),
    ).toHaveCount(0);

    await page.getByRole('button', { name: student }).click();
    const legacy = page.locator('details').filter({hasText:'Registros anteriores sin período confirmado'});
    await expect(legacy).toBeVisible();
    await legacy.locator('summary').click();
    await expect(legacy).toContainText('Nota final: 1.25');
    await page.getByRole('button', { name: fixture.subject, exact: true }).click();
    // A legacy grade must not populate the current period editor.
    await expect(page.getByPlaceholder('Nota')).toHaveCount(0);
    await page.getByRole('button', { name: 'Nueva evaluación' }).click();
    await page.getByPlaceholder('Título de la evaluación').fill('Quiz E2E');
    await page.getByPlaceholder('Nota').fill('4.2');
    // The server accepts the write. Losing the following GET must not
    // create a second evaluation when the teacher retries.
    let writes = 0;
    page.on('request', req => {
      if (req.method() === 'POST' && req.url().endsWith('/academic')) writes++;
    });
    await page.route('**/api/rec/performance/groups/*/students-academic?*',
      route => route.fulfill({ status: 502, json: { message: 'Fallo de lectura' } }),
      { times: 1 });
    const save = page.waitForRequest(req => req.method()==='POST' && req.url().includes('/performance/groups/') && req.url().endsWith('/academic'));
    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    expect((await save).postDataJSON().expectedAcademicPeriodId).toBeGreaterThan(0);
    await expect(page.getByText('Cambios guardados. No se pudo actualizar la vista.')).toBeVisible();
    await expect(page.getByPlaceholder('Nota')).toHaveValue('4.2');
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
    await page.getByRole('button', { name: 'Reintentar actualización' }).click();
    await expect(
      page.getByText('Gestión académica actualizada correctamente'),
    ).toBeVisible();

    expect(writes).toBe(1);
    await expect(page.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
    await page.reload();
    await expect(page.getByLabel('Grupo activo')).toContainText(
      fixture.teacherGroupLabel,
      { timeout: 20_000 },
    );
    await page.getByRole('button', { name: student }).click();
    await page.getByRole('button', { name: fixture.subject, exact: true }).click();
    await expect(page.getByPlaceholder('Título de la evaluación')).toHaveValue(
      'Quiz E2E',
    );
    await expect(page.getByPlaceholder('Nota')).toHaveValue('4.2');
    expect(offeringGets).toBe(0);
  });

  test.describe('sin sesión de docente', () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test('ESTUDIANTE no entra a gestión docente ni asigna materias', async ({
      page,
    }) => {
      test.setTimeout(60_000);
      const user = testUser('ESTUDIANTE');

      await page.goto('/login');
      await page.fill('#login-email', user.email);
      await page.fill('#login-password', user.password);
      await page.getByRole('button', { name: 'Ingresar' }).click();
      await expect(page).toHaveURL(/\/estudiante/, { timeout: 30_000 });
      await dismissWelcomeIfPresent(page);

      await page.goto('/docente/gestion-academica');
      await expect(page).toHaveURL(/\/estudiante/, { timeout: 15_000 });

      const denied = await page.request.post(
        '/api/rec/academic/teachers/assign',
        {
          data: { teacherId: 1, groupId: 1, subjectId: 1 },
        },
      );
      expect(denied.status()).toBe(403);
    });
  });
});

test('P0: docente comparte la ayuda accesible y mantiene controles independientes', async ({
  page,
}) => {
  const fixture = loadE2eFixture();
  await page.goto('/docente/gestion-academica');
  await dismissWelcomeIfPresent(page);
  await expect(page.getByLabel('Grupo activo')).toContainText(
    fixture.teacherGroupLabel,
    { timeout: 20_000 },
  );
  const groupHelp = page.getByRole('button', {
    name: 'Información sobre cobertura del grupo',
  });
  await groupHelp.focus();
  await expect(
    page.locator('[role="tooltip"][data-state="open"]'),
  ).toContainText('Porcentaje de estudiantes');
  await page.keyboard.press('Escape');
  await expect(page.locator('[role="tooltip"][data-state="open"]')).toHaveCount(
    0,
  );
  await page
    .getByRole('button', { name: displayName(fixture.users.nota) })
    .click();
  const subject = page.getByRole('button', {
    name: fixture.subject,
    exact: true,
  });
  await expect(subject).toHaveAttribute('aria-expanded', 'false');
  await subject.focus();
  await page.keyboard.press('Enter');
  await expect(subject).toHaveAttribute('aria-expanded', 'true');
  await expect(
    page.getByRole('button', { name: 'Nueva evaluación' }),
  ).toBeVisible();
  await expect(page.locator('button button')).toHaveCount(0);
});

test('P0: docente conserva borrador de nota al cambiar el filtro de período', async ({
  page,
}) => {
  const fixture = loadE2eFixture();
  await page.goto('/docente/gestion-academica');
  await dismissWelcomeIfPresent(page);
  await expect(page.getByLabel('Grupo activo')).toContainText(
    fixture.teacherGroupLabel,
    { timeout: 20_000 },
  );
  await page
    .getByRole('button', { name: displayName(fixture.users.nota) })
    .click();
  await page
    .getByRole('button', { name: fixture.subject, exact: true })
    .click();
  await page.getByRole('button', { name: 'Nueva evaluación' }).click();
  await page
    .getByPlaceholder('Título de la evaluación')
    .last()
    .fill('Borrador local QA');
  await page.getByPlaceholder('Nota').last().fill('4.25');
  const filter = page.getByLabel('Corte (filtro)');
  await filter.selectOption('2');
  await filter.selectOption('all');
  await expect(
    page.getByPlaceholder('Título de la evaluación').last(),
  ).toHaveValue('Borrador local QA');
  await expect(page.getByPlaceholder('Nota').last()).toHaveValue('4.25');
});

test('P0: una nota individual no cambia la evaluación compartida de otro estudiante', async ({page})=>{
  test.setTimeout(60000);
  const fixture=loadE2eFixture();
  await page.goto('/docente/gestion-academica');
  await dismissWelcomeIfPresent(page);
  const group=page.getByLabel('Grupo activo');
  await expect(group).toContainText(fixture.teacherGroupLabel,{timeout:20000});
  const groupId=Number(await group.inputValue());
  const overviewResponse=await page.request.get(`/api/rec/performance/groups/${groupId}/students-academic?v=2`);
  expect(overviewResponse.ok()).toBeTruthy();
  const overview=await overviewResponse.json();
  const studentId=(email:string)=>overview.students.find((entry:{student:{email:string}})=>entry.student.email===email).student.id as number;
  const first=studentId(fixture.users.nota.email),second=studentId(fixture.users.asistencia.email);
  const subjectId=overview.subjects.find((subject:{nombre:string})=>subject.nombre===fixture.subject).id as number;
  const offerings=await page.request.get(`/api/rec/academic/groups/${groupId}/offerings?periodId=${overview.academicPeriod.id}`);
  expect(offerings.ok()).toBeTruthy();
  const offering=(await offerings.json()).find((row:{subjectId:number})=>row.subjectId===subjectId);
  const created=await page.request.post(`/api/rec/academic/offerings/${offering.id}/evaluations`,{data:{titulo:'Compartida QA',porcentaje:50}});
  expect(created.status()).toBe(201);
  const evaluation=await created.json();
  const post=(id:number,grade:number|null)=>page.request.post(`/api/rec/performance/groups/${groupId}/students/${id}/subjects/${subjectId}/academic`,{
    data:{expectedOfferingId:offering.id,evaluations:[{evaluationId:evaluation.id,title:evaluation.titulo,updateMetadata:false,grade}]},
  });
  try{
    expect((await post(first,4)).status()).toBe(201);
    expect((await post(second,3)).status()).toBe(201);
    const open=async()=>{
      await page.reload();
      await expect(group).toContainText(fixture.teacherGroupLabel,{timeout:20000});
      await page.getByRole('button',{name:displayName(fixture.users.nota)}).click();
      await page.getByRole('button',{name:fixture.subject,exact:true}).click();
      const titles=page.getByPlaceholder('Título de la evaluación');
      await expect(titles.first()).toBeVisible();
      const values=await titles.evaluateAll(nodes=>nodes.map(node=>(node as HTMLInputElement).value));
      const index=values.indexOf('Compartida QA');
      expect(index).toBeGreaterThanOrEqual(0);
      return {title:titles.nth(index),grade:page.getByPlaceholder('Nota').nth(index)};
    };
    let row=await open();
    await row.title.fill('Cambio que afecta a todos');
    const rejected=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/performance/groups/')&&r.url().endsWith('/academic'));
    await page.getByRole('button',{name:'Guardar cambios'}).click();
    expect((await rejected).status()).toBe(409);
    await expect(page.getByText(/esta evaluación tiene notas de otros estudiantes/i)).toBeVisible();
    await expect(row.title).toHaveValue('Cambio que afecta a todos');
    row=await open();
    await row.grade.fill('4.6');
    const saved=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/performance/groups/')&&r.url().endsWith('/academic'));
    await page.getByRole('button',{name:'Guardar cambios'}).click();
    const result=await saved;
    expect(result.status()).toBe(201);
    const payload=result.request().postDataJSON();
    expect(payload.evaluations.find((entry:{evaluationId:number})=>entry.evaluationId===evaluation.id).updateMetadata).toBe(false);
    await expect(page.getByText('Gestión académica actualizada correctamente')).toBeVisible();
    const other=await page.request.get(`/api/rec/performance/groups/${groupId}/students-academic?v=2`);
    expect(other.ok()).toBeTruthy();
    const otherGrade=(await other.json()).students.find((entry:{student:{id:number}})=>entry.student.id===second).records.find((rec:{subjectId:number})=>rec.subjectId===subjectId).evaluaciones.find((ev:{evaluationId:number})=>ev.evaluationId===evaluation.id);
    expect(otherGrade).toMatchObject({titulo:'Compartida QA',porcentaje:50,nota:3});
  }finally{
    expect((await post(first,null)).status()).toBe(201);
    expect((await post(second,null)).status()).toBe(201);
    expect((await page.request.delete(`/api/rec/academic/evaluations/${evaluation.id}`)).status()).toBe(200);
  }
});

test('P0: competencias guarda solo la celda modificada y conserva borradores de otras filas', async ({page,browser,baseURL})=>{
  test.setTimeout(90000);
  const fixture=loadE2eFixture();
  const secretaria=await browser.newContext({storageState:'e2e/.auth/secretaria-storage.json',baseURL});
  const previous=await secretaria.request.get('/api/rec/academic/grading-policy');
  expect(previous.ok()).toBeTruthy();
  const prior=await previous.json();
  const policy=await secretaria.request.put('/api/rec/academic/grading-policy',{data:{gradingMode:'COMPETENCY',competencyWeights:prior.competencyWeights}});
  expect(policy.ok()).toBeTruthy();
  const created:Array<{id:number;title:string}>=[];
  let groupId=0,offeringId=0,subjectId=0;
  let firstId=0,secondId=0;
  let releaseFirst:()=>void=()=>{};
  try{
    await page.goto('/docente/gestion-academica');
    await dismissWelcomeIfPresent(page);
    const group=page.getByLabel('Grupo activo');
    await expect(group).toContainText(fixture.teacherGroupLabel,{timeout:20000});
    groupId=Number(await group.inputValue());
    const overview=await (await page.request.get(`/api/rec/performance/groups/${groupId}/students-academic?v=2`)).json();
    expect(overview.gradingMode).toBe('COMPETENCY');
    subjectId=overview.subjects.find((s:{nombre:string})=>s.nombre===fixture.subject).id;
    firstId=overview.students.find((s:{student:{email:string}})=>s.student.email===fixture.users.nota.email).student.id;
    secondId=overview.students.find((s:{student:{email:string}})=>s.student.email===fixture.users.asistencia.email).student.id;
    const rows=await (await page.request.get(`/api/rec/academic/groups/${groupId}/offerings?periodId=${overview.academicPeriod.id}`)).json();
    offeringId=rows.find((o:{subjectId:number})=>o.subjectId===subjectId).id;
    await page.getByRole('button',{name:displayName(fixture.users.nota)}).click();
    await expect(page.getByText(/Modo competencias/).first()).toBeVisible({timeout:20000});
    await page.getByLabel('Corte (filtro)').selectOption('2');
    await expect(page.getByText('La tabla y sus promedios incluyen todos los cortes.', {exact:false})).toBeVisible();
    for(const title of ['Competencia QA A','Competencia QA B']){
      const cut = title.endsWith('A') ? 2 : 3;
      const select = page.getByLabel('Corte de la evaluación');
      await expect(select).toHaveValue('2');
      if (cut === 3) await select.selectOption('3');
      await page.getByPlaceholder('Título',{exact:true}).fill(title);
      const result=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes(`/offerings/${offeringId}/evaluations`));
      await page.getByRole('button',{name:'Agregar evaluación'}).click();
      const response=await result;
      expect(response.status()).toBe(201);
      const ev=await response.json();
      expect(ev.termSlot).toBe(cut);
      created.push({id:ev.id,title});
      await expect(page.getByRole("columnheader").filter({hasText:title})).toContainText(`Corte ${cut}`);
      await expect(page.getByLabel(`Nota de ${displayName(fixture.users.nota)} · ${title}`,{exact:true})).toBeVisible();
    }
    const first=page.getByLabel(`Nota de ${displayName(fixture.users.nota)} · Competencia QA A`,{exact:true});
    const second=page.getByLabel(`Nota de ${displayName(fixture.users.asistencia)} · Competencia QA B`,{exact:true});
    let held=false;
    const gate=new Promise<void>(resolve=>{releaseFirst=resolve});
    await page.route('**/api/rec/performance/groups/**/academic',async route=>{
      if(!held&&route.request().method()==='POST'&&route.request().url().includes(`/students/${firstId}/`)){
        held=true;
        const response=await route.fetch();
        await gate;
        await route.fulfill({response});
      }else await route.continue();
    });
    await first.fill('4.2');
    const firstRequest=page.waitForRequest(r=>r.method()==='POST'&&r.url().includes(`/students/${firstId}/subjects/`));
    const firstResponse=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes(`/students/${firstId}/subjects/`));
    await second.click();
    const payload=(await firstRequest).postDataJSON();
    expect(payload.evaluations).toEqual([{evaluationId:created[0].id,title:created[0].title,updateMetadata:false,grade:4.2}]);
    expect(payload.inasistenciasJustificadas).toBeUndefined();
    await second.fill('3.6');
    // Allow the first refresh only after the other row has an uncommitted draft.
    const refreshed=page.waitForResponse(r=>r.request().method()==='GET'&&r.url().includes(`/groups/${groupId}/students-academic`));
    releaseFirst();
    expect((await firstResponse).status()).toBe(201);
    await refreshed;
    await expect(first).toBeEnabled();
    await expect(second).toHaveValue('3.6');
    await page.route('**/api/rec/performance/groups/*/students-academic?*',
      route => route.fulfill({ status: 502, json: { message: 'Lectura interrumpida' } }),
      { times: 1 });
    const secondResponse=page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes(`/students/${secondId}/subjects/`));
    await page.getByText('Resumen por categoría (grupo)').click();
    const saved=await secondResponse;
    expect(saved.status()).toBe(201);
    expect(saved.request().postDataJSON().evaluations).toEqual([{evaluationId:created[1].id,title:created[1].title,updateMetadata:false,grade:3.6}]);
    await expect(second).toBeEnabled();
    const retry = page.getByRole('button', { name: 'Reintentar actualización' });
    await expect(retry).toBeVisible();
    let repeated = 0;
    page.on('request', req => {
      if (req.method() === 'POST' && req.url().endsWith('/academic')) repeated++;
    });
    await retry.click();
    await expect(retry).toBeHidden();
    await expect(second).toHaveValue('3.6');
    expect(repeated).toBe(0);
    const persisted = await (await page.request.get(`/api/rec/performance/groups/${groupId}/students-academic?v=2`)).json();
    for (const [id, evaluation, cut] of [[firstId, created[0].id, 2], [secondId, created[1].id, 3]]) {
      const entry = persisted.students.find((s: {student:{id:number}}) => s.student.id === id);
      const record = entry.records.find((r: {subjectId:number}) => r.subjectId === subjectId);
      expect(record.evaluaciones.find((ev: {evaluationId:number}) => ev.evaluationId === evaluation).termSlot).toBe(cut);
    }


    // The server commits, but the browser loses the POST response. A second
    // blur cannot resend the row; verification reads the values first.
    await page.route('**/api/rec/performance/groups/**/academic', async route => {
      const result = await route.fetch();
      expect(result.status()).toBe(201);
      await route.abort('failed');
    }, { times: 1 });
    await first.fill('4.5');
    await page.getByText('Resumen por categoría (grupo)').click();
    const check = page.getByRole('button', { name: 'Comprobar notas', exact: true });
    await expect(check).toBeVisible();
    await expect(first).toBeDisabled();
    expect(repeated).toBe(1);
    await check.click();
    await expect(page.getByText('Los valores consultados coinciden con tu borrador.')).toBeVisible();
    await page.getByRole('button', { name: 'Usar valores del servidor' }).click();
    await expect(first).toHaveValue('4.5');
    await expect(first).toBeEnabled();
    expect(repeated).toBe(1);

    // A write that never reaches the server must also be checked rather than
    // replayed on blur. The user can inspect the discrepancy and discard.
    await page.route('**/api/rec/performance/groups/**/academic', route => route.abort('failed'), { times: 1 });
    await first.fill('4.7');
    await page.getByText('Resumen por categoría (grupo)').click();
    await expect(check).toBeVisible();
    await check.click();
    await expect(page.getByText('Los valores del servidor son distintos. Revisa antes de decidir.')).toBeVisible();
    await expect(page.getByText('Competencia QA A: borrador 4.7 · servidor 4.5')).toBeVisible();
    await expect(first).toBeDisabled();
    await page.getByRole('button', { name: 'Usar valores del servidor' }).click();
    await expect(first).toHaveValue('4.5');
    expect(repeated).toBe(2);
    await page.reload();
    await page.getByRole('button',{name:displayName(fixture.users.nota)}).click();
    await expect(first).toHaveValue('4.5');
    await expect(second).toHaveValue('3.6');
  }finally{
    releaseFirst();
    await page.unrouteAll({behavior:'wait'});
    // Restore policy first so recomputation during fixture cleanup uses the original mode.
    expect((await secretaria.request.put('/api/rec/academic/grading-policy',{data:prior})).ok()).toBeTruthy();
    if(groupId&&offeringId&&subjectId&&firstId&&secondId&&created.length){
      for(const id of [firstId,secondId]){
        const cleanup=await page.request.post(`/api/rec/performance/groups/${groupId}/students/${id}/subjects/${subjectId}/academic`,{
          data:{expectedOfferingId:offeringId,evaluations:created.map(ev=>({evaluationId:ev.id,title:ev.title,updateMetadata:false,grade:null}))},
        });
        expect(cleanup.status()).toBe(201);
      }
      for(const ev of created) expect((await page.request.delete(`/api/rec/academic/evaluations/${ev.id}`)).status()).toBe(200);
    }
    await secretaria.close();
  }
});

test('Promedio docente ponderado, peso borrado y corte vacío sin arrastrar la definitiva', async ({ page }) => {
  const fixture = loadE2eFixture();
  await page.goto('/docente/gestion-academica');
  await dismissWelcomeIfPresent(page);
  await expect(page.getByLabel('Grupo activo')).toContainText(fixture.teacherGroupLabel, { timeout: 20_000 });
  await page.getByRole('button', { name: displayName(fixture.users.asistencia) }).click();
  const card = page.getByRole('button', { name: fixture.subject, exact: true });
  await card.click();
  const filter = page.getByLabel('Corte (filtro)');
  await filter.selectOption('3');
  for (const [title, weight, value] of [['Prueba A', '80', '2'], ['Prueba B', '20', '4']]) {
    await page.getByRole('button', { name: 'Nueva evaluación' }).click();
    await page.getByPlaceholder('Título de la evaluación').last().fill(title);
    await page.getByLabel('Peso de ' + title).fill(weight);
    await page.getByPlaceholder('Nota', { exact: true }).last().fill(value);
  }
  await expect(card).toHaveAccessibleDescription(/2\.40 · En riesgo/);
  await filter.selectOption('4');
  await expect(card).toHaveAccessibleDescription(/Sin notas en este corte/);
  await filter.selectOption('3');
  await page.getByLabel('Peso de Prueba B').clear();
  await expect(card).toHaveAccessibleDescription(/2\.00 · En riesgo/);
  await expect(page.getByText(/Notas sin peso positivo que no cuentan/)).toBeVisible();
});

async function syntheticAssignments(page: Page, gradeInputMax = 5) {
  const math = { id: 11, nombre: 'Álgebra' };
  const art = { id: 12, nombre: 'Artes' };
  const a = { id: 91, nombre: '8A' };
  const b = { id: 92, nombre: '8B' };
  const selected = { id: 93, nombre: '8C' };
  const requests: string[] = [];
  const records: object[] = [];
  await page.route('**/api/rec/academic/teachers/*/assignments', route => route.fulfill({
    json: [
      { id: 1, group: a, subject: math },
      { id: 2, group: b, subject: math },
      { id: 3, group: b, subject: art },
      { id: 4, group: selected, subject: math, curriculumActive: false },
    ],
  }));
  await page.route('**/api/rec/performance/groups/*/students-academic?*', route => {
    const path = new URL(route.request().url()).pathname;
    requests.push(path);
    return route.fulfill({ json: {
      group: path.includes('/92/') ? b : a,
      subjects: [math, art],
      students: [
        { student: { id: 41, nombres: 'Ana', apellidos: 'Mora' }, records },
        { student: { id: 42, nombres: 'Leo', apellidos: 'Ríos' }, records: [] },
      ],
      gradingMode: 'SIMPLE',
      gradeInputMax,
      academicPeriod: { id: 8, estado: 'ACTIVE', nombre: 'Período de prueba' },
    } });
  });
  return { requests, records };
}

test('Notas abre la asignación elegida, conserva borradores y rechaza enlaces ajenos o incompletos', async ({ page }) => {
  test.setTimeout(75_000);
  const { requests } = await syntheticAssignments(page);
  await page.goto('/docente');
  await dismissWelcomeIfPresent(page);
  const link = page.getByRole('link', { name: 'Notas de Artes · 8B', exact: true });
  await expect(link).toBeVisible({ timeout: 20_000 });
  await link.click();
  const group = page.getByRole('combobox', { name: 'Grupo activo' });
  await expect(group).toHaveValue('92', { timeout: 20_000 });
  const art = page.getByRole('button', { name: 'Artes', exact: true });
  await expect(art).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('button', { name: 'Álgebra', exact: true })).toHaveAttribute('aria-expanded', 'false');
  expect(requests.every(path => path.includes('/92/'))).toBe(true);
  await page.getByRole('button', { name: 'Nueva evaluación' }).click();
  const grade = page.getByPlaceholder('Nota', { exact: true });
  await grade.fill('0');
  await page.getByRole('button', { name: /Ríos, Leo/ }).click();
  await expect(grade).toHaveCount(0);
  await page.getByRole('button', { name: /Mora, Ana/ }).click();
  await expect(grade).toHaveValue('0');
  await group.selectOption('91');
  await expect(art).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Álgebra', exact: true })).toBeVisible();
  await group.selectOption('92');
  await art.click();
  await expect(grade).toHaveValue('0');

  for (const query of ['groupId=91&subjectId=12', 'groupId=93&subjectId=11',
    'groupId=92&groupId=91&subjectId=11', 'subjectId=12']) {
    const count = requests.length;
    await page.goto('/docente/gestion-academica?' + query);
    await expect(page.getByText(/El enlace no corresponde/)).toBeVisible();
    await expect(group).toHaveValue('');
    await expect(art).toHaveCount(0);
    expect(requests).toHaveLength(count);
  }
  await group.selectOption('91');
  await expect(page.getByRole('button', { name: 'Álgebra', exact: true })).toBeVisible();
});

test('Una respuesta perdida se comprueba solo con lectura y no reenvía el borrador', async ({ page }) => {
  test.setTimeout(60_000);
  const { records } = await syntheticAssignments(page);
  let writes = 0;
  await page.route('**/api/rec/performance/groups/*/students/*/subjects/*/academic', route => {
    writes++;
    return route.abort('failed');
  });
  await page.goto('/docente/gestion-academica?groupId=92&subjectId=12');
  await dismissWelcomeIfPresent(page);
  await page.getByRole('button', { name: 'Nueva evaluación' }).click();
  const grade = page.getByPlaceholder('Nota', { exact: true });
  await grade.fill('3.7');
  const save = page.getByRole('button', { name: 'Guardar cambios' });
  // Two submit events in one task, before disabled controls have painted.
  await save.evaluate(node => {
    const form = node.closest('form')!;
    form.requestSubmit();
    form.requestSubmit();
  });
  const verify = page.getByRole('button', { name: 'Comprobar guardado' });
  await expect(verify).toBeVisible();
  await expect(save).toBeDisabled();
  await verify.click();
  await expect(page.getByText(/El registro consultado no muestra cambios/)).toBeVisible();
  await expect(grade).toHaveValue('3.7');
  expect(writes).toBe(1);

  await save.click();
  await expect(verify).toBeVisible();
  records.push({
    id: 'synthetic', subjectId: 12, updatedAt: '2027-01-01T12:00:00.000Z',
    evaluaciones: [{ evaluationId: 1, titulo: 'Taller', nota: 4, termSlot: 1 }],
  });
  await verify.click();
  await expect(page.getByText(/El registro cambió en el servidor/)).toBeVisible();
  await expect(grade).toHaveValue('3.7');
  await expect(save).toBeDisabled();
  await page.getByRole('button', { name: 'Descartar borrador y usar datos del servidor' }).click();
  await expect(grade).toHaveValue('4');
  expect(writes).toBe(2);
});


test('Escala más baja: editar observaciones no reenvía notas históricas y la captura respeta el límite', async ({ page }) => {
  const { records } = await syntheticAssignments(page, 4);
  records.push({
    id: 'historical', subjectId: 12, updatedAt: '2027-01-01T12:00:00.000Z', notaFinal: 4.8,
    evaluaciones: [
      { evaluationId: 1, titulo: 'Histórica', nota: 4.6, termSlot: 1 },
      { evaluationId: 2, titulo: 'Actual', nota: 3, termSlot: 1 },
    ],
  });
  const payloads: Array<{ evaluations: Array<{ evaluationId: number; grade: number }>; observaciones?: string }> = [];
  await page.route('**/api/rec/performance/groups/*/students/*/subjects/*/academic', route => {
    payloads.push(route.request().postDataJSON());
    return route.fulfill({ status: 422, json: { message: 'Simulación de rechazo; el borrador se conserva' } });
  });
  await page.goto('/docente/gestion-academica?groupId=92&subjectId=12');
  await dismissWelcomeIfPresent(page);
  const grades = page.getByPlaceholder('Nota', { exact: true });
  await expect(grades).toHaveCount(2);
  await expect(grades.first()).toHaveValue('4.6');
  await expect(grades.last()).toHaveAttribute('max', '4');
  await expect(page.getByText('Evaluaciones (captura 0–4)', { exact: true })).toBeVisible();
  await page.getByPlaceholder('Observaciones sobre el desempeño del estudiante en esta materia...').fill('Seguimiento');
  const save = page.getByRole('button', { name: 'Guardar cambios' });
  await save.click();
  await expect.poll(() => payloads.length).toBe(1);
  expect(payloads[0].evaluations).toEqual([]);
  expect(payloads[0].observaciones).toBe('Seguimiento');
  await expect(save).toBeEnabled();
  await grades.first().fill('4.2');
  await expect(grades.first()).toHaveAttribute('max', '4');
  expect(await grades.first().evaluate(node => (node as HTMLInputElement).validity.rangeOverflow)).toBe(true);
  await save.click();
  expect(payloads.length).toBe(1);
  await grades.first().fill('3.8');
  await save.click();
  await expect.poll(() => payloads.length).toBe(2);
  expect(payloads[1].evaluations).toHaveLength(1);
  expect(payloads[1].evaluations[0]).toMatchObject({ evaluationId: 1, grade: 3.8 });
  await expect(grades.last()).toHaveValue('3');
});


test('Los indicadores del director usan sus materias visibles en todos los cortes y no la dirección completa', async ({ page }) => {
  const group = { id: 91, nombre: '8A', grade: { id: 9, nombre: 'Octavo' } };
  const math = { id: 11, nombre: 'Álgebra' };
  const art = { id: 12, nombre: 'Artes' };
  const retired = { id: 13, nombre: 'Archivada' };
  const record = (id: number, notaFinal: number, nota: number) => ({
    id: 'rec-' + id, subjectId: id, notaFinal, promedioMateria: nota,
    updatedAt: '2027-01-01T12:00:00.000Z',
    evaluaciones: [{ evaluationId: id, titulo: 'Parcial', orden: 1, termSlot: 1, nota, porcentaje: null }],
  });
  // A director may read Artes, but only teaches Álgebra. A stale assignment
  // to Archivada is not present in this response's active subject catalog.
  await page.route('**/api/rec/academic/teachers/*/assignments', route => route.fulfill({ json: [
    { id: 1, group, subject: math },
    { id: 2, group, subject: retired },
  ] }));
  let total = 3;
  await page.route('**/api/rec/performance/groups/*/students-academic?*', route => route.fulfill({ json: {
    group, subjects: [math, art], gradingMode: 'SIMPLE', gradeInputMax: 5,
    academicPeriod: { id: 8, nombre: 'Período QA', estado: 'ACTIVE' },
    students: [
      { student: { id: 41, nombres: 'Ana', apellidos: 'Mora' }, promedioGeneral: 3.5, records: [record(11, 2, 2), record(12, 5, 5)] },
      { student: { id: 42, nombres: 'Leo', apellidos: 'Ríos' }, promedioGeneral: 2.5, records: [{ ...record(11, 0, 4), finalSource: 'OVERRIDE', finalOverride: 0 }, record(12, 5, 5)] },
      { student: { id: 43, nombres: 'Eva', apellidos: 'Paz' }, promedioGeneral: 5, records: [record(12, 5, 5), record(13, 5, 5)] },
    ],
    stats: { totalStudents: total, passingThreshold: 3, coverageCount: 3, approvedCount: 2, groupAverage: 3.67, approvalRate: 66.67 },
  } }));
  await page.goto('/docente/gestion-academica?groupId=91&subjectId=11');
  await dismissWelcomeIfPresent(page);
  const kpis = page.locator('#tour-ges-kpis');
  await expect(kpis).toContainText('3 estudiantes · promedio 1.00 · aprobación 0% (0 de 3) · cobertura 67% (2/3)', { timeout: 20000 });
  await expect(kpis).toContainText('2 en riesgo bajo 3.00');
  await expect(page.getByRole('button', { name: /Ríos, Leo/ })).toContainText('0.00');
  await expect(page.getByRole('button', { name: /Paz, Eva/ })).toContainText('—');
  await expect(page.getByRole('button', { name: 'Artes', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Archivada', exact: true })).toHaveCount(0);

  const filter = page.getByLabel('Corte (filtro)');
  await filter.selectOption('1');
  await expect(kpis).toContainText('3 estudiantes · promedio 3.00 · aprobación 33% (1 de 3) · cobertura 67% (2/3)');
  await expect(kpis).toContainText('1 en riesgo bajo 3.00');
  await filter.selectOption('2');
  await expect(kpis).toContainText('promedio — · aprobación — (0 de 3) · cobertura 0% (0/3)');
  total = 4; // Do not show misleading enrollment KPIs on a mismatched response.
  await page.reload();
  await dismissWelcomeIfPresent(page);
  await expect(page.getByText(/No pudimos verificar la matrícula completa/)).toBeVisible();
  await expect(kpis).toHaveCount(0);
});
