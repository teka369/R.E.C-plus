import { expect, test, type BrowserContext } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { disposeUsedAcademicGroup } from './fixtures/dispose-academic-group';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

async function login(context: BrowserContext, role: 'profesor' | 'secretaria') {
  const fixture = loadE2eFixture();
  const res = await context.request.post('/api/rec/auth/login', {data:{email:fixture.users[role].email,password:fixture.password}});
  expect(res.status()).toBe(201);
  const pair = await res.json();
  expect((await context.request.post('/api/auth/session',{data:{token:pair.access_token,refreshToken:pair.refresh_token}})).ok()).toBeTruthy();
  const me = await context.request.get('/api/rec/users/me');
  expect(me.ok()).toBeTruthy();
  return Number((await me.json()).id);
}

test('P0 material creation limits subject selector to exact assigned group and retries failed assignment load', async ({page, context, browser}) => {
  test.setTimeout(90_000);
  const f = loadE2eFixture();
  const teacherId = await login(context,'profesor');
  const staff = await browser.newContext();
  await login(staff,'secretaria');
  const assignments = await (await context.request.get(`/api/rec/academic/teachers/${teacherId}/assignments`)).json();
  const first = assignments.find((row:{group:{nombre:string};subject:{nombre:string}})=>row.group.nombre===f.group&&row.subject.nombre===f.subject);
  expect(first).toBeTruthy();
  const request = staff.request;
  const groupResponse = await request.post('/api/rec/academic/groups',{data:{nombre:'Ciclo33 grupo alterno',gradeId:first.group.grade.id}});
  expect(groupResponse.status()).toBe(201);
  const groupId = Number((await groupResponse.json()).id);
  const subjectResponse = await request.post('/api/rec/academic/subjects',{data:{nombre:'Ciclo33 materia alterna'}});
  expect(subjectResponse.status()).toBe(201);
  const subjectId = Number((await subjectResponse.json()).id);
  const groupSubject = await request.post('/api/rec/academic/group-subjects',{data:{groupId,subjectId}});
  expect(groupSubject.status()).toBe(201);
  const assigned = await request.post('/api/rec/academic/teachers/assign',{data:{teacherId,groupId,subjectId}});
  expect(assigned.status()).toBe(201);
  const assignmentId = Number((await assigned.json()).id);
  try {
    let fail = true;
    let assignmentGets = 0;
    await page.route('**/api/rec/academic/teachers/*/assignments',route=>{
      assignmentGets++;
      if (!fail) return route.continue();
      fail=false;
      return route.fulfill({status:502,json:{message:'Fallo sintético'}});
    });
    await page.goto('/docente/materiales/crear');
    await dismissWelcomeIfPresent(page);
    await expect(page.getByRole('alert').filter({hasText:'No se pudieron cargar tus asignaciones'})).toBeVisible();
    await expect(page.getByText('Secretaría todavía no te asignó')).toHaveCount(0);
    await expect(page.getByRole('button',{name:'Crear material',exact:true})).toHaveCount(0);
    await page.getByRole('button',{name:'Reintentar asignaciones'}).click();
    const group = page.getByLabel('Grupo',{exact:true});
    const subject = page.getByLabel('Materia',{exact:true});
    await expect(group).toBeVisible();
    await expect(subject).toBeDisabled();
    await group.selectOption(String(first.group.id));
    await expect(subject.locator(`option[value="${subjectId}"]`)).toHaveCount(0);
    await subject.selectOption(String(first.subject.id));
    await page.getByLabel('Título',{exact:true}).fill('Material sintético ciclo33');
    await page.getByLabel('URL del recurso',{exact:true}).fill('https://example.com/recurso');
    const submit = page.getByRole('button',{name:'Crear material',exact:true});
    await expect(submit).toBeEnabled();
    await group.selectOption(String(groupId));
    await expect(subject).toHaveValue('');
    await expect(subject.locator(`option[value="${first.subject.id}"]`)).toHaveCount(0);
    await expect(submit).toBeDisabled();
    await subject.selectOption(String(subjectId));
    await expect(submit).toBeEnabled();
    for(const width of [320,390,768,1024,1440]){
      await page.setViewportSize({width,height:900});
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth)).toBeLessThanOrEqual(0);
    }
    expect(assignmentGets).toBe(2);
  } finally {
    expect((await request.delete(`/api/rec/academic/teachers/assignments/${assignmentId}`)).ok()).toBeTruthy();
    expect((await request.delete(`/api/rec/academic/group-subjects/${Number((await groupSubject.json()).id)}`)).ok()).toBeTruthy();
    await disposeUsedAcademicGroup(request, groupId, 'Ciclo33 grupo alterno');
    expect((await request.delete(`/api/rec/academic/subjects/${subjectId}`)).ok()).toBeTruthy();
    await staff.close();
  }
});

test('P0 grading configuration never presents guessed defaults after a failed read', async ({page,context})=>{
  await login(context,'secretaria');
  const priorResponse=await context.request.get('/api/rec/academic/grading-policy');
  expect(priorResponse.ok()).toBeTruthy();
  const prior=await priorResponse.json();
  let fail=true;
  let writes=0;
  await page.route('**/api/rec/academic/grading-policy',route=>{
    if(route.request().method()!=='GET'){writes++;return route.continue();}
    if(!fail)return route.continue();
    fail=false;
    return route.fulfill({status:502,json:{message:'Fallo sintético'}});
  });
  await page.goto('/secretaria/academico?tab=estructura');
  await dismissWelcomeIfPresent(page);
  const config=page.locator('#sec-modelo-calificacion');
  await expect(config.getByRole('alert')).toContainText('No se pudo cargar la política');
  await expect(config.getByRole('button',{name:'Guardar configuración'})).toHaveCount(0);
  await config.getByRole('button',{name:'Reintentar política'}).click();
  const selected=config.getByRole('button',{name:prior.gradingMode==='COMPETENCY'?/Evaluación por Competencias/:/Evaluación Simple/});
  const other=config.getByRole('button',{name:prior.gradingMode==='COMPETENCY'?/Evaluación Simple/:/Evaluación por Competencias/});
  await expect(selected).toHaveAttribute('aria-pressed','true');
  await expect(selected).toContainText('Modo actual');
  await other.click();
  await expect(other).toHaveAttribute('aria-pressed','true');
  await expect(selected).toContainText('Modo actual');
  await expect(other).not.toContainText('Modo actual');
  expect(writes).toBe(0);
  expect(await (await context.request.get('/api/rec/academic/grading-policy')).json()).toEqual(prior);
});

test('P0 grading configuration requires an explicit repair proposal for malformed saved weights', async ({ page, context }) => {
  await login(context, 'secretaria');
  let writes = 0;
  await page.route('**/api/rec/academic/grading-policy', async route => {
    if (route.request().method() === 'GET')
      return route.fulfill({ json: { gradingMode: 'COMPETENCY', competencyWeights: { COGNITIVE: -10, PROCEDURAL: 110 } } });
    writes++;
    expect(route.request().postDataJSON()).toEqual({
      gradingMode: 'COMPETENCY',
      competencyWeights: { COGNITIVE: 30, PROCEDURAL: 30, ATTITUDINAL: 30, SELF_EVAL: 5, CO_EVAL: 5 },
    });
    return route.fulfill({ json: { id: 1 } });
  });
  await page.goto('/secretaria/academico?tab=estructura');
  await dismissWelcomeIfPresent(page);
  const config = page.locator('#sec-modelo-calificacion');
  const save = config.getByRole('button', { name: 'Guardar configuración' });
  await expect(config.getByRole('alert')).toContainText('Los pesos guardados no son válidos');
  await expect(save).toBeDisabled();
  await expect(config.getByRole('slider')).toHaveCount(0);
  await config.getByRole('button', { name: 'Preparar pesos predeterminados' }).click();
  await expect(config.getByRole('alert')).toContainText('pesos de propuesta');
  await expect(config.getByRole('slider')).toHaveCount(5);
  await expect(save).toBeEnabled();
  expect(writes).toBe(0);
  await save.click();
  await expect(config.getByRole('status')).toContainText('Configuración guardada correctamente');
  await expect(config.getByRole('alert')).toHaveCount(0);
  expect(writes).toBe(1);
});
