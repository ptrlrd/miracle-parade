// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createDefaultCacheHandler } = require("next/dist/server/lib/cache-handlers/default");

const DEFAULT_MEGABYTES = 160;

function megabytes() {
  const wanted = Number(process.env.MP_USE_CACHE_MB);
  return Number.isFinite(wanted) && wanted >= 0 ? wanted : DEFAULT_MEGABYTES;
}

module.exports = createDefaultCacheHandler(megabytes() * 1024 * 1024);
