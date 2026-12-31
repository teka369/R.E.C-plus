import { expect, test } from '@playwright/test';
import { loadE2eFixture } from './fixtures/load-fixture';
import { disposeUsedAcademicGroup } from './fixtures/dispose-academic-group';
import { dismissWelcomeIfPresent } from './fixtures/dismiss-welcome';

test('promotion requires a current simulation, rejects stale roster, preserves repeaters and reports errors', async ({page,context})=>{
  test.setTimeout(150_000);
  const f=loadE2eFixture();
  const login=await context.request.post('/api/rec/auth/login',{data:{email:f.users.secretaria.email,password:f.password}});
  expect(login.status()).toBe(201);
  const pair=await login.json();
  expect((await context.request.post('/api/auth/session',{data:{token:pair.access_token,refreshToken:pair.refresh_token}})).ok()).toBe(true);
  const createGrade=async(nombre:string)=>{
    const response=await context.request.post('/api/rec/academic/grades',{data:{nombre}});
    expect(response.status()).toBe(201);return response.json();
  };
  const createGroup=async(nombre:string,gradeId:number)=>{
    const response=await context.request.post('/api/rec/academic/groups',{data:{nombre,gradeId}});
    expect(response.status()).toBe(201);return response.json();
  };
  const source=await createGrade('Promoción 26 origen');
  const target=await createGrade('Promoción 26 destino');
  const src=await createGroup('Origen 26',source.id);
  const dst=await createGroup('Destino 26',target.id);
  const emails=['promocion26-uno@test.edu','promocion26-dos@test.edu','promocion26-tres@test.edu'];
  const students: {id:number;publicId:string}[]=[];
  const groupPath=(id:number)=>`/api/rec/academic/students/${id}/group`;
  try{
    for (let i=0;i<emails.length;i++){
      const r=await context.request.post('/api/rec/users',{data:{nombres:`Alumno ${i+1}`,apellidos:'Promoción',email:emails[i],role:'ESTUDIANTE',password:f.password}});
      expect(r.status()).toBe(201);
      students.push(await r.json());
    }
    for(const student of students.slice(0,2)) expect((await context.request.put(groupPath(student.id),{data:{groupId:src.id}})).status()).toBe(200);
    let failRoster=true;
    await page.route(`**/api/rec/academic/groups/${src.id}/students`,route=>{
      if(!failRoster)return route.continue();
      failRoster=false;return route.fulfill({status:502,json:{message:'Fallo de matrícula de prueba'}});
    });
    await page.goto('/secretaria/promociones');
    await dismissWelcomeIfPresent(page,7000);
    const origin=page.getByRole('combobox',{name:'Grado origen'});
    const dest=page.getByRole('combobox',{name:'Grado destino'});
    const selectGroup=page.getByRole('checkbox',{name:'Seleccionar grupo Origen 26'});
    const destination=page.getByRole('combobox',{name:'Destino para Origen 26'});
    const repeater=page.getByRole('checkbox',{name:/Alumno 2 Promoción/});
    const preview=page.getByRole('button',{name:'Simular',exact:true});
    const confirm=page.getByRole('button',{name:/Confirmar y Promocionar/});
    await origin.selectOption(String(source.id));
    await dest.selectOption(String(target.id));
    await expect(page.getByRole('alert').filter({hasText:'No se pudo consultar este grupo'})).toBeVisible();
    await expect(selectGroup).toBeDisabled();await expect(preview).toBeDisabled();
    await page.getByRole('button',{name:'Actualizar matrícula',exact:true}).click();
    await expect(selectGroup).toBeEnabled();
    await selectGroup.check();await destination.selectOption(String(dst.id));await repeater.check();
    await expect(confirm).toBeDisabled();
    await preview.click();
    await expect(page.getByRole('heading',{name:'Resumen de simulación'})).toBeVisible();
    await expect(confirm).toBeEnabled();
    // Modify selection after simulation: must require another simulation.
    await repeater.uncheck();await expect(confirm).toBeDisabled();
    await repeater.check();await preview.click();await expect(confirm).toBeEnabled();
    // Actual intervening enrollment, not a mocked API error.
    expect((await context.request.put(groupPath(students[2].id),{data:{groupId:src.id}})).status()).toBe(200);
    page.once('dialog',d=>d.accept());
    await confirm.click();
    const alert=page.getByRole('alert').filter({hasText:/matrícula cambió/i});
    await expect(alert).toBeVisible();
    expect((await (await context.request.get(groupPath(students[0].id))).json()).groupId).toBe(src.id);
    await expect(confirm).toBeDisabled();
    await alert.getByRole('button',{name:'Actualizar matrícula'}).click();
    await expect(selectGroup).toBeEnabled();
    await selectGroup.check();await destination.selectOption(String(dst.id));await repeater.check();
    await preview.click();await expect(confirm).toBeEnabled();
    for (const width of [320,390,768,1024,1440]){
      await page.setViewportSize({width,height:900});
      await expect.poll(()=>page.evaluate(()=>Math.max(0,document.documentElement.scrollWidth-window.innerWidth))).toBe(0);
    }
    page.once('dialog',d=>d.accept());
    await confirm.click();
    await expect(page.getByRole('heading',{name:'Promoción confirmada'})).toBeVisible();
    await expect(confirm).toBeDisabled();
    expect((await (await context.request.get(groupPath(students[0].id))).json()).groupId).toBe(dst.id);
    expect((await (await context.request.get(groupPath(students[1].id))).json()).groupId).toBe(src.id);
    expect((await (await context.request.get(groupPath(students[2].id))).json()).groupId).toBe(dst.id);
  }finally{
    for(const student of students)await context.request.delete(`/api/rec/users/${student.publicId}`);
    await disposeUsedAcademicGroup(context.request, src.id, 'Origen 26');
    await disposeUsedAcademicGroup(context.request, dst.id, 'Destino 26');
    for(const grade of [source,target])expect((await context.request.delete(`/api/rec/academic/grades/${grade.id}`)).status()).toBe(200);
  }
});
