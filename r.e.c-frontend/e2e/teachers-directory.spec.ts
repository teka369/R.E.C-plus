import { expect, test } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';

test('P0 directorio docente: censo completo, búsqueda paginada, asignación real y selección acotada', async ({page})=>{
  test.setTimeout(120_000);
  const fixture=loadE2eFixture();
  const targetEmail='catalog-teacher-001@e2e.test';
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/acceso-secretaria');
  await page.locator('#secretaria-email').fill(fixture.catalog.email);
  await page.locator('#secretaria-password').fill(fixture.password);
  await page.getByRole('button',{name:'Ingresar'}).click();
  await expect(page).toHaveURL(/\/secretaria$/);
  // Canonical source verifies census independently of the client rendering.
  const census=await page.request.get('/api/rec/users?role=PROFESOR&limit=1&page=1');
  expect(census.status()).toBe(200);
  expect((await census.json()).meta.total).toBe(fixture.catalog.total);
  await expect(page.getByText(`${fixture.catalog.total} docentes`,{exact:false}).first()).toBeVisible();
  await page.goto('/secretaria/docentes');
  const firstPage=page.getByText(`${fixture.catalog.total} docentes en el colegio · Página 1 de 6 · 20 visibles.`,{exact:true});
  await expect(firstPage).toBeVisible({timeout:20000});
  const table=page.getByRole('table');
  await expect(table.getByRole('row')).toHaveCount(21);
  await expect(table.getByText(targetEmail,{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Seleccionar visibles'}).click();
  await expect(page.getByText('20 seleccionados en esta vista')).toBeVisible();

  // Homepage and directory use true counts; never display a previous page
  // as though a failed next page had loaded.
  let failPage=true;
  await page.route('**/api/rec/users?*',async route=>{
    const q=new URL(route.request().url()).searchParams;
    if(failPage&&q.get('role')==='PROFESOR'&&q.get('page')==='2'&&q.get('limit')==='20'){
      failPage=false;
      await route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({message:'Página docente temporalmente caída'})});
    }else await route.continue();
  });
  await page.getByRole('button',{name:'Siguiente'}).click();
  await expect(page.getByRole('alert').filter({hasText:'Página docente temporalmente caída'})).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByText('0 seleccionados en esta vista')).toBeVisible();
  await page.getByRole('button',{name:'Reintentar directorio'}).click();
  await expect(page.getByText(`${fixture.catalog.total} docentes en el colegio · Página 2 de 6 · 20 visibles.`,{exact:true})).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(21);
  await expect(table.getByText('catalog-teacher-085@e2e.test',{exact:true})).toBeVisible();

  // Build a real group-subject link in the isolated catalog school (no active
  // period required to configure the curriculum).
  const groupPage=await page.request.get('/api/rec/academic/groups?page=2&limit=100');
  const subjectPage=await page.request.get('/api/rec/academic/subjects?page=2&limit=100');
  expect(groupPage.ok()&&subjectPage.ok()).toBeTruthy();
  const group=(await groupPage.json()).data.find((g:{nombre:string})=>g.nombre===fixture.catalog.group);
  const subject=(await subjectPage.json()).data.find((s:{nombre:string})=>s.nombre===fixture.catalog.subject);
  expect(group&&subject).toBeTruthy();
  expect((await page.request.post('/api/rec/academic/group-subjects',{data:{groupId:group.id,subjectId:subject.id}})).status()).toBe(201);

  const search=page.getByLabel('Buscar',{exact:true});
  const searchResponse=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/api/rec/users')&&new URL(r.url()).searchParams.get('q')===targetEmail);
  await search.fill(targetEmail);
  expect((await searchResponse).status()).toBe(200);
  const row=table.getByRole('row',{name:targetEmail});
  await expect(row).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(page.getByText('1 docente encontrado · Página 1 de 1 · 1 visible.',{exact:true})).toBeVisible();
  const groupLabel=`${fixture.catalog.grade}-${fixture.catalog.group}`;
  await row.getByLabel('Grupo',{exact:true}).selectOption({label:groupLabel});
  await expect(row.getByLabel('Materia',{exact:true}).locator('option',{hasText:fixture.catalog.subject})).toHaveCount(1);
  await row.getByLabel('Materia',{exact:true}).selectOption({label:fixture.catalog.subject});

  // Draft stays attached to the teacher ID across searches; selection does not.
  await row.getByRole('checkbox').check();
  await search.fill('catalog-teacher-002@e2e.test');
  await expect(table.getByText('catalog-teacher-002@e2e.test',{exact:true})).toBeVisible();
  await expect(page.getByText('0 seleccionados en esta vista')).toBeVisible();
  await search.fill(targetEmail);
  await expect(row).toBeVisible();
  await expect(row.getByLabel('Grupo',{exact:true})).toHaveValue(String(group.id));
  await expect(row.getByLabel('Materia',{exact:true})).toHaveValue(String(subject.id));

  let failWrite=true;
  await page.route('**/api/rec/academic/teachers/assign',async route=>{
    if(failWrite&&route.request().method()==='POST'){
      failWrite=false;
      await route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({message:'Asignación temporalmente caída'})});
    }else await route.continue();
  });
  await row.getByRole('button',{name:'Asignar materia'}).click();
  await expect(row.getByRole('alert').filter({hasText:'Asignación temporalmente caída'})).toBeVisible();
  await expect(row.getByLabel('Grupo',{exact:true})).toHaveValue(String(group.id));
  await row.getByRole('button',{name:'Asignar materia'}).click();
  await expect(row.getByText('Asignado correctamente')).toBeVisible();
  const label=`${fixture.catalog.subject} · ${groupLabel}`;
  await expect(row.getByRole('list',{name:'Asignaciones'}).getByText(label,{exact:true})).toBeVisible();
  // Search result and actual assignment persist after reload/reopen.
  await page.reload();
  await page.getByLabel('Buscar',{exact:true}).fill(targetEmail);
  await expect(row).toBeVisible();
  await row.getByRole('button',{name:'Ver asignaciones'}).click();
  await expect(row.getByRole('list',{name:'Asignaciones'}).getByText(label,{exact:true})).toBeVisible();

  // A partial bulk failure retains only the failed visible row for retry;
  // the API is not called for unrelated/hidden teachers.
  await page.unroute('**/api/rec/academic/teachers/assign');
  await page.getByLabel('Buscar',{exact:true}).fill('catalog-teacher-00');
  const second=table.getByRole('row',{name:'catalog-teacher-002@e2e.test'});
  const third=table.getByRole('row',{name:'catalog-teacher-003@e2e.test'});
  await expect(second).toBeVisible();
  await second.getByRole('checkbox').check();
  await third.getByRole('checkbox').check();
  const matching=await page.request.get('/api/rec/users?role=PROFESOR&q=catalog-teacher-00');
  const users=(await matching.json()).data as {id:number;email:string}[];
  const secondId=users.find(u=>u.email==='catalog-teacher-002@e2e.test')!.id;
  const thirdId=users.find(u=>u.email==='catalog-teacher-003@e2e.test')!.id;
  const attempts:number[]=[];
  let rejectSecond=true;
  await page.route('**/api/rec/academic/teachers/assign',async route=>{
    const body=route.request().postDataJSON() as {teacherId:number};
    attempts.push(body.teacherId);
    if(rejectSecond&&body.teacherId===secondId){rejectSecond=false;await route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({message:'Fallo masivo sintético'})});}
    else await route.continue();
  });
  const bulk=page.getByRole('region',{name:'Asignación masiva'});
  await bulk.getByLabel('Grupo',{exact:true}).selectOption({label:groupLabel});
  await bulk.getByLabel('Materia',{exact:true}).selectOption({label:fixture.catalog.subject});
  const confirm=()=>page.once('dialog',dialog=>dialog.accept());
  confirm();
  await bulk.getByRole('button',{name:'Asignar materia'}).click();
  await expect(bulk.getByRole('status')).toContainText('Asignaciones confirmadas: 1. Fallidas: 1.');
  await expect(second.getByRole('checkbox')).toBeChecked();
  await expect(third.getByRole('checkbox')).not.toBeChecked();
  expect(attempts.sort((a,b)=>a-b)).toEqual([secondId,thirdId].sort((a,b)=>a-b));
  await expect(second.getByRole('alert')).toContainText('Fallo masivo sintético');
  confirm();
  await bulk.getByRole('button',{name:'Asignar materia'}).click();
  await expect(bulk.getByRole('status')).toContainText('Asignaciones confirmadas: 1. Fallidas: 0.');
  expect(attempts[2]).toBe(secondId);
  await expect(bulk.getByText('0 seleccionados en esta vista')).toBeVisible();

  for(const width of [320,390,768,1024,1440]){
    await page.setViewportSize({width,height:844});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth),{message:`Desbordamiento a ${width}px`}).toBeLessThanOrEqual(1);
  }
});
