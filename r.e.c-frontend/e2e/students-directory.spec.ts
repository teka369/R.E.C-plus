import { expect, test } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { disposeUsedAcademicGroup } from './fixtures/dispose-academic-group';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

test('Secretaría searches all students and changes their group atomically without a roster fan-out', async ({ page, context }) => {
  test.setTimeout(150_000);
  const f = loadE2eFixture();
  const login = await context.request.post('/api/rec/auth/login', { data: { email: f.users.secretaria.email, password: f.password } });
  expect(login.status()).toBe(201);
  const pair = await login.json();
  expect((await context.request.post('/api/auth/session', { data: { token: pair.access_token, refreshToken: pair.refresh_token } })).ok()).toBe(true);
  const prefix = 'matricula-ciclo25';
  const directory = (params: Record<string,string|number> = {}) => context.request.get('/api/rec/academic/students/directory', {params});
  const initial = await (await directory()).json();
  const allGroups = await (await context.request.get('/api/rec/academic/groups?limit=100')).json();
  const group = allGroups.data.find((g: {nombre:string}) => g.nombre === f.group);
  expect(group).toBeTruthy();
  const group2res = await context.request.post('/api/rec/academic/groups', {data:{nombre:'Cambio 25',gradeId:group.gradeId}});
  expect(group2res.status()).toBe(201);
  const group2 = await group2res.json();
  const rows = Array.from({length:22}, (_,i)=>({nombres:'Matrícula',apellidos:`Prueba ${i}`,email:`${prefix}-${i}@test.edu`,role:'ESTUDIANTE',password:f.password}));
  try {
    const bulk = await context.request.post('/api/rec/users/bulk', {data:rows});
    expect(bulk.status()).toBe(201);
    expect((await bulk.json()).created).toBe(22);
    const target = (await (await directory({q:rows[0].email})).json()).data[0];
    expect((await (await directory()).json()).census.total).toBe(initial.census.total+22);
    const path = `/api/rec/academic/students/${target.id}/group`;
    expect((await context.request.put(path,{data:{groupId:group.id}})).status()).toBe(200);
    let rosterCalls=0;
    let putCalls=0;
    let deleteCalls=0;
    page.on('request', req=>{
      if (/\/academic\/groups\/\d+\/students(?:\?|$)/.test(req.url())) rosterCalls++;
      if (req.url().includes(path) && req.method()==='DELETE') deleteCalls++;
      if (req.url().includes(path) && req.method()==='PUT') putCalls++;
    });
    await page.goto('/secretaria/estudiantes');
    await dismissWelcomeIfPresent(page, 7000);
    await expect(page.getByText(`${initial.census.total+22} estudiantes`,{exact:false})).toBeVisible({timeout:20000});
    await expect(page.getByRole('button',{name:'Siguiente'})).toBeVisible();
    const search=page.getByRole('textbox',{name:'Buscar'});
    await search.fill(rows[0].email);
    const visibleEmail=page.getByText(rows[0].email,{exact:true}).filter({visible:true});
    await expect(visibleEmail).toBeVisible();
    expect(rosterCalls).toBe(0);
    for (const width of [320,390,768,1024,1440]) {
      await page.setViewportSize({width,height:900});
      await expect.poll(()=>page.evaluate(()=>Math.max(0,document.documentElement.scrollWidth-window.innerWidth))).toBe(0);
    }
    const currentRow=page.getByRole('row').filter({hasText:rows[0].email});
    await expect(currentRow.getByText(f.groupOptionLabel,{exact:true}).filter({visible:true})).toBeVisible();
    const select=currentRow.getByRole('combobox',{name:'Grupo',exact:true});
    await select.selectOption(String(group2.id));
    let fail=true;
    await page.route('**'+path,route=>{
      if (route.request().method()==='PUT' && fail) {
        fail=false;
        return route.fulfill({status:502,json:{message:'Fallo de prueba en el cambio'}});
      }
      return route.continue();
    });
    await currentRow.getByRole('button',{name:'Cambiar',exact:true}).click();
    await expect(page.getByRole('alert').filter({hasText:'Fallo de prueba en el cambio'}).filter({visible:true})).toBeVisible();
    expect((await (await context.request.get(path)).json()).groupId).toBe(group.id);
    expect(deleteCalls).toBe(0);
    await currentRow.getByRole('button',{name:'Cambiar',exact:true}).click();
    await expect(currentRow.getByText(`${group.grade.nombre}-Cambio 25`,{exact:true}).filter({visible:true})).toBeVisible();
    expect((await (await context.request.get(path)).json()).groupId).toBe(group2.id);
    expect(putCalls).toBe(2);
    expect(deleteCalls).toBe(0);
    expect(rosterCalls).toBe(0);
    let failDirectory=true;
    await page.route('**/api/rec/academic/students/directory?**', route=>{
      if (!failDirectory) return route.continue();
      failDirectory=false;
      return route.fulfill({status:502,json:{message:'Fallo de directorio'}});
    });
    await search.fill(rows[1].email);
    await expect(page.getByRole('alert').filter({hasText:'Fallo de directorio'})).toBeVisible();
    await page.getByRole('button',{name:'Reintentar',exact:true}).click();
    await expect(page.getByText(rows[1].email,{exact:true}).filter({visible:true})).toBeVisible();
    await expect(page.getByText('Sin grupo',{exact:true}).filter({visible:true})).toBeVisible();
  } finally {
    const matches = await directory({q:prefix,limit:100});
    if (matches.ok()) for (const student of (await matches.json()).data) {
      if (String(student.email).startsWith(prefix+'-')) await context.request.delete(`/api/rec/users/${student.publicId}`);
    }
    await disposeUsedAcademicGroup(context.request, group2.id, 'Cambio 25');
  }
});
