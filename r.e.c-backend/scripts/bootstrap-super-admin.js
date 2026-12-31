const { createPrismaClient } = require('./create-prisma-client');
const bcrypt = require('bcryptjs');
const { assertExactPassword } = require('./password-policy');

const prisma = createPrismaClient();

async function main() {
  const email = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD;
  const nombres = process.env.SUPER_ADMIN_NOMBRES || 'Admin';
  const apellidos = process.env.SUPER_ADMIN_APELLIDOS || 'Plataforma';
  if (!email) {
    throw new Error('SUPER_ADMIN_EMAIL es requerido');
  }
  assertExactPassword(password, 'SUPER_ADMIN_PASSWORD', 10);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Ya existe un usuario con email ${email}.`);
    if (existing.role !== 'SUPER_ADMIN' || existing.institutionId !== null || existing.deletedAt) {
      throw new Error('El correo ya pertenece a una cuenta incompatible; no se promueven ni reactivan cuentas automáticamente.');
    }
    console.log('El usuario ya es SUPER_ADMIN global.');
    return;
  }

  const hashed = await bcrypt.hash(password, 12);

  const created = await prisma.user.create({
    data: {
      institutionId: null,
      nombres,
      apellidos,
      email,
      password: hashed,
      passwordExact: true,
      mustChangePassword: true,
      role: 'SUPER_ADMIN',
    },
    select: { id: true, email: true, role: true },
  });

  console.log('SUPER_ADMIN creado correctamente:');
  console.log(created);
}

main()
  .catch((error) => {
    console.error('Error creando SUPER_ADMIN:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
