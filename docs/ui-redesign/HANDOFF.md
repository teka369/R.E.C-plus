# Handoff — rediseño REC

## Rama

`ui/premium-redesign`. No crear otra. No revertir dependencias ni Prisma.

## Cómo correr

`pnpm dev` desde `C:\R.EC\R.E.C-plus`.

- http://localhost:3000
- http://localhost:4000
- Secretaría: `/acceso-secretaria` con `secretaria@rec-dev.local` / `RecDev2026!Se`
- Super admin: mismo acceso con `admin@rec-dev.local` / `RecDev2026!Sa`
- Colegio de prueba creado en orden: institución Colegio Manzana Demo (`colegio-manzana-demo`), secretaría Ana Manzana, y con esa cuenta el docente Luis y la estudiante Sofia. Entradas: secretaría por `/acceso-secretaria`; docente y estudiante por `/login`.

El navegador que sí ve localhost es el Chrome del usuario (extensión browse), no el navegador embebido de OpenCode.

## Decisiones

- Paleta de la manzana se conserva.
- Los paneles no son rejillas de tarjetas. El número va en una línea. Lo urgente (recuperaciones pendientes) es una fila, no un KPI.
- ChatGPT pidió no devolver protagonismo a los ceros. Se rechazó su boceto de tres contadores grandes.
- Ids de Driver.js se mantienen en los encabezados nuevos.

## Próximo paso exacto

Auditoría global, sin darla por cerrada. Ya se vieron super admin en cinco anchos y secretaría de Ana en 768 y 320. Falta docente y estudiante en 768, 1024 y 320, más lint, typecheck y build. No fabricar grupos. No hacer commit ni push: el usuario lo prohibió, aunque ChatGPT pidiera commits locales.
