import { getServerConfig } from './serverConfig.js';
import { startServer } from './startup/startServer.js';

const config = getServerConfig();

startServer({ config }).catch((error) => {
  console.error(`[startup] ${error.message}`);
  process.exitCode = 1;
});
