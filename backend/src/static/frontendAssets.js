import express from 'express';
import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const INDEX_FILE = 'index.html';
const BUILD_MISSING_MESSAGE = 'La interfaz no está construida. Ejecuta `npm run build` y vuelve a intentarlo.';

const isApiPath = (requestPath) => requestPath === '/api' || requestPath.startsWith('/api/');
const isAssetPath = (requestPath) => extname(requestPath) !== '';
const isNavigationRequest = (request) => request.method === 'GET' || request.method === 'HEAD';

/** Ruta por defecto del build de Vite, resuelta desde este módulo y no desde el `cwd`. */
export const defaultFrontendDistDir = fileURLToPath(new URL('../../../frontend/dist', import.meta.url));

/**
 * Sirve la interfaz construida y, para rutas de navegación, entrega `index.html`.
 * Las rutas de la API y los métodos que no son GET/HEAD siguen hacia el 404 JSON.
 */
export const createFrontendAssets = ({ distDir = defaultFrontendDistDir } = {}) => {
  const staticMiddleware = express.static(distDir);
  const indexPath = join(distDir, INDEX_FILE);

  return (request, response, next) => {
    staticMiddleware(request, response, (error) => {
      if (error) {
        next(error);
        return;
      }

      if (!isNavigationRequest(request) || isApiPath(request.path)) {
        next();
        return;
      }

      const isIndexRequest = request.path === '/' || request.path === `/${INDEX_FILE}`;
      if (!isIndexRequest && isAssetPath(request.path)) {
        next();
        return;
      }

      if (!existsSync(indexPath)) {
        response.status(503).type('text/plain').send(BUILD_MISSING_MESSAGE);
        return;
      }

      response.sendFile(indexPath, (sendError) => {
        if (sendError && !response.headersSent) next(sendError);
      });
    });
  };
};
