import express from 'express';
import { createDemoRateLimit } from './demo/demoRateLimit.js';
import { createRequestLogger } from './middleware/requestLogger.js';
import seedRoutes from './seed/seed.routes.js';
import sessionsRoutes from './sessions/sessions.routes.js';
import settingsRoutes from './settings/settings.routes.js';
import { createFrontendAssets, defaultFrontendDistDir } from './static/frontendAssets.js';
import statsRoutes from './stats/stats.routes.js';
import themesRoutes from './themes/themes.routes.js';

/**
 * Crea la aplicación con dependencias inyectables para poder probar el servido
 * estático con un directorio temporal. En modo demo confía en un único proxy
 * (`trust proxy` = 1) y monta el límite de escrituras de la API.
 */
export const createApp = ({ frontendDistDir = defaultFrontendDistDir, demo = false } = {}) => {
  const app = express();

  if (demo) {
    app.set('trust proxy', 1);
  }

  app.use(createRequestLogger());
  if (demo) {
    app.use('/api', createDemoRateLimit());
  }
  app.use(express.json());

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok', app: 'StudyTrack' });
  });

  app.use('/api/sessions', sessionsRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/stats', statsRoutes);
  app.use('/api/seed', seedRoutes);
  app.use('/api/themes', themesRoutes);

  app.use(createFrontendAssets({ distDir: frontendDistDir }));

  app.use((_request, response) => {
    response.status(404).json({ error: 'Ruta no encontrada' });
  });

  app.use((error, request, response, _next) => {
    // Los errores con estado 4xx (p. ej. el SyntaxError de express.json con
    // body malformado) son fallos del cliente, no del servidor: se respetan y
    // no se registran con stacktrace.
    const status = Number(error.status || error.statusCode);
    if (status >= 400 && status < 500) {
      const message = error.type === 'entity.parse.failed'
        ? 'JSON inválido en el cuerpo de la petición'
        : error.message;
      return response.status(status).json({ error: message });
    }

    const message = error?.message || 'Error desconocido';
    console.error(`[error] ${request.method} ${request.path} 500 ${message}`, error?.stack);
    return response.status(500).json({ error: 'Error interno del servidor' });
  });

  return app;
};

const app = createApp();

export default app;
