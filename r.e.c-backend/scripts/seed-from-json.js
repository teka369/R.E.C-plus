const fs = require('node:fs');
const { main, SeedError } = require('./local-account-seed');

main(() => {
  const file = process.argv[2];
  if (!file)
    throw new SeedError(
      'Selecciona un archivo JSON de usuarios sintéticos explícitamente.',
    );
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024) {
      throw new Error('invalid file');
    }
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    throw new SeedError('No se pudo leer un JSON válido de hasta 2 MB.');
  }
});
