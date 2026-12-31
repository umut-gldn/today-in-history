/**
 * GET /api/warm
 *
 * Runs every night (see "crons" in vercel.json). Asks for every day of the
 * year once, so the CDN already holds them when a visitor comes. It runs in
 * the same region as most visitors, because each region has its own cache.
 *
 * Only Vercel's cron may call it: Vercel sends the CRON_SECRET environment
 * variable in the Authorization header.
 */
const CONFIG = {
  API_URL: "https://today-in-history-five.vercel.app/api/events/",
  DAYS_IN_LEAP_YEAR: 366,
  PARALLEL_REQUESTS: 4,
  // Stop before the function limit; the next run goes on with the rest
  TIME_BUDGET: 240 * 1000,
};

/**
 * Every "MM-DD" of the year, starting with today
 */
function getDayKeys() {
  const monthDay = new Date().toISOString().slice(5, 10);
  // 2024 is a leap year, so February 29 is included
  const first = Date.parse(`2024-${monthDay}T00:00:00Z`);
  const keys = Array.from({ length: CONFIG.DAYS_IN_LEAP_YEAR }, (_, i) =>
    new Date(first + i * 24 * 60 * 60 * 1000).toISOString().slice(5, 10),
  );
  // Going over the end of 2024 may repeat or miss a day around February 29
  return [...new Set([...keys, "02-29"])];
}

async function warmDay(dayKey, summary) {
  const startedAt = Date.now();
  try {
    const response = await fetch(CONFIG.API_URL + dayKey);
    await response.arrayBuffer();
    if (!response.ok) throw new Error(`HTTP_ERROR_${response.status}`);

    const isHit = response.headers.get("x-vercel-cache") === "HIT";
    summary[isHit ? "ready" : "prepared"].push(Date.now() - startedAt);
  } catch (error) {
    console.warn(`${dayKey} could not be warmed:`, error);
    summary.failed.push(dayKey);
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
  const queue = getDayKeys();
  const summary = { ready: [], prepared: [], failed: [] };

  const worker = async () => {
    while (queue.length > 0 && Date.now() < deadline) {
      await warmDay(queue.shift(), summary);
    }
  };
  await Promise.all(Array.from({ length: CONFIG.PARALLEL_REQUESTS }, worker));

  return response.status(200).json({
    ready: { days: summary.ready.length, medianMs: getMedian(summary.ready) },
    prepared: {
      days: summary.prepared.length,
      medianMs: getMedian(summary.prepared),
    },
    failed: summary.failed,
    notReached: queue.length,
  });
}
