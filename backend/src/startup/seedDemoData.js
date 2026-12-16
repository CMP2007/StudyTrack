import { seedService } from '../seed/seed.service.js';

/**
 * Siembra los datos de ejemplo al arrancar solo cuando el modo demo está activo.
 * Con `demo: false` ni siquiera consulta las clases. Si la siembra falla,
 * registra el motivo y deja continuar el arranque: la aplicación queda sin datos
 * de ejemplo en lugar de tumbar el demo.
 *
 * @param {{
 *   demo?: boolean,
 *   seedService?: { applyIfEmpty: () => Promise<boolean> },
 *   logger?: { log: (message: string) => void, error: (message: string) => void },
 * }} [options]
 * @returns {Promise<boolean>} `true` si se sembraron los datos de ejemplo
 */
export async function seedDemoData({
  demo = false,
  seedService: service = seedService,
  logger = console,
} = {}) {
  if (!demo) return false;

  try {
    const applied = await service.applyIfEmpty();

    if (applied) {
      logger.log('[demo] Datos de ejemplo cargados.');
    } else {
      logger.log('[demo] Ya hay clases registradas; no se cargan datos de ejemplo.');
    }

    return applied;
  } catch (error) {
    logger.error(`[demo] No se pudieron cargar los datos de ejemplo: ${error.message}`);
    return false;
  }
}
