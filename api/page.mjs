/**
 * GET / and GET /10-kasim
 *
 * Sends the page with the day's records already in it, so search engines and
 * AI tools that do not run JavaScript can read them. See "rewrites" in
 * vercel.json.
 */
import { renderPage } from "./_template.js";
import { Calendar, SITE_URL, YEAR_PARAM } from "../shared/calendar.js";
import { DayView } from "../shared/view.js";

const CONFIG = {
  EVENTS_URL: `${SITE_URL}/api/events/`,
  REQUEST_TIMEOUT: 15 * 1000,
  // Address used before every day had its own: "/?tarih=2026-11-10"
  OLD_DATE_PARAM: "tarih",
  // Seconds. An old day page is still served at once while a new one is made.
  DAY_CDN_CACHE: "max-age=86400, stale-while-revalidate=2592000",
  BACKUP_CDN_CACHE: "max-age=600",
  MAX_HOME_CACHE: 60 * 60,
};

/**
 * The home page changes at midnight, so it is never kept longer than that
 */
function getHomeCache() {
  const secondsOfDay = 24 * 60 * 60;
  // Türkiye is always 3 hours ahead of UTC
  const secondsPassed = (Date.now() / 1000 + 3 * 60 * 60) % secondsOfDay;
  const secondsLeft = Math.ceil(secondsOfDay - secondsPassed);
  return `max-age=${Math.min(CONFIG.MAX_HOME_CACHE, secondsLeft)}`;
}

/**
 * Goes through the CDN, which usually has the answer ready
 */
async function fetchEvents(date) {
  const url = CONFIG.EVENTS_URL + Calendar.toDayKey(date);
  const response = await fetch(url, {
    signal: AbortSignal.timeout(CONFIG.REQUEST_TIMEOUT),
  });
  if (!response.ok) {
    throw new Error(`HTTP_ERROR_${response.status}`);
  }
  return response.json();
}

function getCdnCache(source, isHome) {
  if (source !== "wiki") return CONFIG.BACKUP_CDN_CACHE;
  return isHome ? getHomeCache() : CONFIG.DAY_CDN_CACHE;
}

export default async function handler(request, response) {
  const {
    slug,
    [YEAR_PARAM]: year,
    [CONFIG.OLD_DATE_PARAM]: oldDate,
  } = request.query;
  const today = Calendar.getTodayInTurkey();
  const isHome = !slug;

  // Not a permanent redirect: today's address is "/" only for today
  const movedDate = isHome && Calendar.parseIsoDate(oldDate);
  if (movedDate) {
    return response.redirect(307, Calendar.getPath(movedDate, today));
  }

  const date = isHome ? today : Calendar.parseSlug(slug, year, today);
  if (!date) {
    return response.redirect(307, "/");
  }

  const state = {
    date,
    today,
    isHome,
    allEvents: [],
    source: null,
    currentFilter: "Olay",
    openEvent: null,
    showAll: false,
  };
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.setHeader("Cache-Control", "public, max-age=0, must-revalidate");

  try {
    const { source, events } = await fetchEvents(date);
    state.source = source;
    state.allEvents = events;
    state.currentFilter = DayView.getDefaultFilter(events);
    response.setHeader("Vercel-CDN-Cache-Control", getCdnCache(source, isHome));
    return response.status(200).send(renderPage(state));
  } catch (error) {
    // The page still opens and asks for the records itself
    console.error("Page is sent without records:", error);
    response.setHeader("Cache-Control", "no-store");
    return response.status(503).send(renderPage(state));
  }
}
