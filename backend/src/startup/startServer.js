import { createApp } from '../app.js';
import { getServerConfig } from '../serverConfig.js';
import { seedDemoData } from './seedDemoData.js';
import { validateStoredData } from './validateStoredData.js';

/**
 * Valida los datos, siembra los datos de ejemplo si el modo demo está activo y
 * no hay clases, crea la aplicación y abre el puerto. Devuelve el servidor para
 * que los tests puedan cerrarlo.
 */
export async function startServer({
  config = getServerConfig(),
  createAppFn = createApp,
  validateData = validateStoredData,
  seedDemo = seedDemoData,
  frontendDistDir,
  logger = console,
} = {}) {
  const demo = Boolean(config.demo);

  await validateData();
  await seedDemo({ demo, logger });

  const app = createAppFn({ frontendDistDir, demo });
  const server = app.listen(config.port, config.host);

  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const address = server.address();
  const port = address && typeof address === 'object' ? address.port : config.port;
  logger.log(`Backend escuchando en http://${config.host}:${port}`);

  return { server, host: config.host, port };
}
