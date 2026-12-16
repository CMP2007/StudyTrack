const WINDOW_MS = 5 * 60 * 1000;
const MAX_WRITES = 60;
const MAX_TRACKED_IPS = 1000;
const RATE_LIMIT_MESSAGE =
  'Has alcanzado el límite de escrituras del demo. Inténtalo de nuevo dentro de unos minutos.';

const isReadMethod = (method) => method === 'GET' || method === 'HEAD' || method === 'OPTIONS';

/**
 * Limitador en memoria de escrituras por IP real del visitante: ventana
 * deslizante de 5 minutos con un máximo de 60 escrituras. Usa `request.ip`
 * (nunca lee `X-Forwarded-For` directamente), cuenta solo métodos de escritura
 * y purga las IPs caducadas para acotar la memoria.
 */
export function createDemoRateLimit({
  windowMs = WINDOW_MS,
  maxWrites = MAX_WRITES,
  maxEntries = MAX_TRACKED_IPS,
  now = Date.now,
} = {}) {
  const hitsByIp = new Map();

  const discardExpiredHits = (hits, currentTime) => {
    let firstValid = 0;
    while (firstValid < hits.length && currentTime - hits[firstValid] >= windowMs) {
      firstValid += 1;
    }
    if (firstValid > 0) hits.splice(0, firstValid);
  };

  const purgeExpired = (currentTime) => {
    for (const [ip, hits] of hitsByIp) {
      discardExpiredHits(hits, currentTime);
      if (hits.length === 0) hitsByIp.delete(ip);
    }
  };

  const limiter = (request, response, next) => {
    if (isReadMethod(request.method)) {
      next();
      return;
    }

    const currentTime = now();
    if (hitsByIp.size >= maxEntries) purgeExpired(currentTime);

    const hits = hitsByIp.get(request.ip) ?? [];
    discardExpiredHits(hits, currentTime);

    if (hits.length >= maxWrites) {
      const retryAfterSeconds = Math.max(1, Math.ceil((hits[0] + windowMs - currentTime) / 1000));
      response.set('Retry-After', String(retryAfterSeconds));
      response.status(429).json({ error: RATE_LIMIT_MESSAGE });
      return;
    }

    hits.push(currentTime);
    hitsByIp.set(request.ip, hits);
    next();
  };

  limiter.size = () => hitsByIp.size;
  return limiter;
}
