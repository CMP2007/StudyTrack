import { isSameThemeName } from 'domain-themes';
import { ConflictError } from '../errors.js';
import { sessionsRepository } from '../sessions/sessions.repository.js';
import { settingsRepository } from '../settings/settings.repository.js';
import { themesRepository } from '../themes/themes.repository.js';
import { buildSeed } from './seed.js';

/**
 * Aplica los datos de ejemplo solo si no hay ninguna clase.
 *
 * Reutiliza las temáticas existentes por nombre normalizado y crea únicamente
 * las que faltan. Escribe primero la configuración inicial (solo si no hay
 * ninguna guardada), después las temáticas y por último las clases: si falla la
 * configuración no quedan clases a medias y el reintento completa; si falla una
 * escritura posterior, el reintento reutiliza lo ya escrito sin duplicarlo.
 */
export const seedService = {
  async apply() {
    const [existingSessions, existingThemes, existingSettings] = await Promise.all([
      sessionsRepository.findAll(),
      themesRepository.findAll(),
      settingsRepository.findAll(),
    ]);

    if (existingSessions.length > 0) {
      throw new ConflictError('Ya hay clases registradas; no se cargan datos de ejemplo.');
    }

    const seed = buildSeed();
    const newThemes = [];
    const themeIdBySeedId = new Map();

    for (const seedTheme of seed.themes) {
      const existing = existingThemes.find((theme) => isSameThemeName(theme.name, seedTheme.name));

      if (existing) {
        themeIdBySeedId.set(seedTheme.id, existing.id);
        continue;
      }

      newThemes.push(seedTheme);
      themeIdBySeedId.set(seedTheme.id, seedTheme.id);
    }

    const sessions = seed.sessions.map((session) => ({
      ...session,
      themeId: themeIdBySeedId.get(session.themeId),
    }));

    if (existingSettings.length === 0) {
      await settingsRepository.upsert(seed.settings);
    }
    if (newThemes.length > 0) {
      await themesRepository.insertMany(newThemes);
    }
    await sessionsRepository.insertMany(sessions);

    return { themes: newThemes, sessions };
  },

  /**
   * Carga la semilla solo si no hay ninguna clase. Devuelve `true` si la aplica
   * y `false` si ya había clases. La usa únicamente la siembra automática del
   * demo; `POST /api/seed` sigue llamando a `apply()` manualmente.
   */
  async applyIfEmpty() {
    const existingSessions = await sessionsRepository.findAll();

    if (existingSessions.length > 0) {
      return false;
    }

    await seedService.apply();
    return true;
  },
};
