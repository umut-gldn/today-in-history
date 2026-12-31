/**
 * GET /api/warm
 *
 * Runs every night (see "crons" in vercel.json). Asks for every page of
 * the year once, so the CDN already holds them when a visitor comes. A page
 * asks for its records in turn, so /api/events is made ready too. It runs in
 * the same region as most visitors, because each region has its own cache.
 *
 * Only Vercel's cron may call it: Vercel sends the CRON_SECRET environment
 * variable in the Authorization header.
 */
import { Calendar, SITE_URL } from "../shared/calendar.js";

const CONFIG = {
  PARALLEL_REQUESTS: 4,
  // Stop before the function limit; the next run goes on with the rest
  TIME_BUDGET: 240 * 1000,
};

/**
 * Every page of the year, starting with today
 */
function getPaths() {
  const paths = Calendar.getAllDays().map(
    (date) => `/${Calendar.getSlug(date)}`,
  );
  const today = `/${Calendar.getSlug(Calendar.getTodayInTurkey())}`;
  const start = paths.indexOf(today);
  return ["/", ...paths.slice(start), ...paths.slice(0, start)];
}

async function warmPage(path, summary) {
  const startedAt = Date.now();
  try {
    const response = await fetch(SITE_URL + path);
    await response.arrayBuffer();
    if (!response.ok) throw new Error(`HTTP_ERROR_${response.status}`);

    // "STALE" was served at once too, and is being renewed in the background
    const cacheStatus = response.headers.get("x-vercel-cache");
    summary[["HIT", "STALE"].includes(cacheStatus) ? "ready" : "prepared"].push(
      Date.now() - startedAt,
    );
  } catch (error) {
    console.warn(`${path} could not be warmed:`, error);
    summary.failed.push(path);
  }
}

function getMedian(durations) {
  const sorted = [...durations].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? null;
}

/**
 * Without a CRON_SECRET nobody is allowed, so a missing setting opens nothing
 */
function isAllowed(request) {
  const secret = process.env.CRON_SECRET;
  return (
    Boolean(secret) && request.headers.authorization === `Bearer ${secret}`
  );
}

export default async function handler(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (!isAllowed(request)) {
    return response.status(401).json({ error: "UNAUTHORIZED" });
  }

  const deadline = Date.now() + CONFIG.TIME_BUDGET;
  const queue = getPaths();
  const summary = { ready: [], prepared: [], failed: [] };

  const worker = async () => {
    while (queue.length > 0 && Date.now() < deadline) {
      await warmPage(queue.shift(), summary);
    }
  };
  await Promise.all(Array.from({ length: CONFIG.PARALLEL_REQUESTS }, worker));

  return response.status(200).json({
    ready: { pages: summary.ready.length, medianMs: getMedian(summary.ready) },
    prepared: {
      pages: summary.prepared.length,
      medianMs: getMedian(summary.prepared),
    },
    failed: summary.failed,
    notReached: queue.length,
  });
}
