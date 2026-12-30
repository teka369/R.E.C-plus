import { test, expect } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';

test.describe('Asignación de materias (SECRETARIA)', () => {
  test('asigna E2E Libre y la relación persiste en escritorio y móvil', async ({ page }) => {
    const fixture = loadE2eFixture();
    const assignmentLabel = `${fixture.spareSubject} · ${fixture.groupOptionLabel}`;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/secretaria/docentes');
    const row = page.getByRole('row', { name: fixture.users.profesorLibre.email });
    await expect(row).toBeVisible({ timeout: 20_000 });

    // The fixture starts with an unassigned teacher. Check the actual relation
    // before creating it so reruns can verify persistence without duplicating it.
    let failRead=true;
    await page.route('**/api/rec/academic/teachers/*/assignments',async route=>{
      if(failRead&&route.request().method()==='GET'){
        failRead=false;
        await route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({message:'Fallo sintético de asignaciones'})});
      }else await route.continue();
    });
    await row.getByRole('button', { name: 'Ver asignaciones' }).click();
    await expect(row.getByText('Fallo sintético de asignaciones')).toBeVisible();
    await expect(row.getByText('Sin asignaciones',{exact:true})).toHaveCount(0);
    await row.getByRole('button',{name:'Reintentar asignaciones'}).click();
    await expect(row.getByText('Fallo sintético de asignaciones')).toHaveCount(0);
    const list = row.getByRole('list', { name: 'Asignaciones' });
    await expect(list).toBeAttached();
    await expect(row.getByText('Cargando asignaciones…')).toHaveCount(0);
    if ((await list.getByText(assignmentLabel, { exact: true }).count()) === 0) {
      await row.getByLabel('Grupo', { exact: true }).selectOption({ label: fixture.groupOptionLabel });
      const subject = row.getByLabel('Materia', { exact: true });
      await expect(subject.locator('option', { hasText: fixture.spareSubject })).toHaveCount(1);
      await subject.selectOption({ label: fixture.spareSubject });
      await row.getByRole('button', { name: 'Asignar materia' }).click();
      await expect(row.getByText('Asignado correctamente')).toBeVisible();
    }
    await expect(list.getByText(assignmentLabel, { exact: true })).toBeVisible();
    await expect(list.getByText(assignmentLabel, { exact: true })).toHaveCount(1);

    // Real server-backed persistence, not only optimistic assignment state.
    await page.reload();
    await expect(row).toBeVisible({ timeout: 20_000 });
    await row.getByRole('button', { name: 'Ver asignaciones' }).click();
    await expect(list.getByText(assignmentLabel, { exact: true })).toBeVisible();
    await expect(list.getByText(assignmentLabel, { exact: true })).toHaveCount(1);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    const card = page.getByRole('listitem').filter({ hasText: fixture.users.profesorLibre.email });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await card.getByText('Acciones', { exact: true }).click();
    await card.getByRole('button', { name: 'Ver asignaciones' }).click();
    await expect(card.getByRole('list', { name: 'Asignaciones' }).getByText(assignmentLabel, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
});

test('P0: retirar materia informa los permisos que se retiran y conserva la lista ante fallo', async ({ page }) => {
  test.setTimeout(60000);
  const fixture=loadE2eFixture();
  // Real fixture school on disposable API: use a separate subject, not the
  // existing graded one or the assignment from the other browser test.
  const groupsResponse=await page.request.get('/api/rec/academic/groups');
  expect(groupsResponse.ok()).toBeTruthy();
  const groupsBody=await groupsResponse.json();
  const group=(groupsBody.data??groupsBody).find((g:{nombre:string})=>g.nombre===fixture.group);
  expect(group?.id).toBeGreaterThan(0);
  const teachersResponse=await page.request.get('/api/rec/users?role=PROFESOR');
  expect(teachersResponse.ok()).toBeTruthy();
  const teachersBody=await teachersResponse.json();
  const teacher=(teachersBody.data??teachersBody).find((u:{email:string})=>u.email===fixture.users.profesorLibre.email);
  expect(teacher?.id).toBeGreaterThan(0);
  const title='Materia retirada QA';
  const subjectResponse=await page.request.post('/api/rec/academic/subjects',{data:{nombre:title}});
  expect(subjectResponse.status()).toBe(201);
  const subject=await subjectResponse.json();
  const assign=()=>page.request.post('/api/rec/academic/group-subjects',{data:{groupId:group.id,subjectId:subject.id}});
  const linkResponse=await assign();
  expect(linkResponse.status()).toBe(201);
  const link=await linkResponse.json();
  const teaching=await page.request.post('/api/rec/academic/teachers/assign',{data:{teacherId:teacher.id,groupId:group.id,subjectId:subject.id}});
  expect(teaching.status()).toBe(201);
  await page.goto('/secretaria/academico?tab=resumen');
  const row=page.getByRole('row').filter({hasText:fixture.groupOptionLabel});
  await expect(row).toBeVisible({timeout:20000});
  await row.getByRole('button',{name:'Ver materias'}).click();
  const remove=row.getByRole('button',{name:`Quitar ${title} del grupo`});
  await expect(remove).toBeVisible();
  let fail=true;
  await page.route(`**/api/rec/academic/group-subjects/${link.id}`,async route=>{
    if(route.request().method()==='DELETE' && fail){
      fail=false;
      await route.fulfill({status:502,contentType:'application/json',body:JSON.stringify({message:'Fallo sintético al retirar'})});
    }else await route.continue();
  });
  const confirm=()=>{
    page.once('dialog',async dialog=>{
      expect(dialog.message()).toContain('Las notas y el historial se conservan');
      expect(dialog.message()).toContain('asignaciones docentes');
      await dialog.accept();
    });
  };
  confirm();
  await remove.click();
  await expect(row.getByText('Fallo sintético al retirar')).toBeVisible();
  await expect(remove).toBeVisible();
  confirm();
  const deleted=page.waitForResponse(r=>r.request().method()==='DELETE'&&r.url().endsWith(`/group-subjects/${link.id}`));
  await remove.click();
  expect((await deleted).status()).toBe(200);
  await expect(remove).toHaveCount(0);
  const assignments=await page.request.get(`/api/rec/academic/teachers/${teacher.id}/assignments`);
  expect(assignments.ok()).toBeTruthy();
  expect((await assignments.json()).some((a:{subjectId:number})=>a.subjectId===subject.id)).toBe(false);
  const restored=await assign();
  expect(restored.status()).toBe(201);
  expect((await restored.json()).id).toBe(link.id);
  // Reassigning subject does not silently restore a teacher's withdrawn rights.
  const afterRestore=await page.request.get(`/api/rec/academic/teachers/${teacher.id}/assignments`);
  expect((await afterRestore.json()).some((a:{subjectId:number})=>a.subjectId===subject.id)).toBe(false);
  expect((await page.request.delete(`/api/rec/academic/group-subjects/${link.id}`)).status()).toBe(200);
  expect((await page.request.delete(`/api/rec/academic/subjects/${subject.id}`)).status()).toBe(200);
  for(const width of [320,390,768,1024,1440]){
    await page.setViewportSize({width,height:844});
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
  }
});
