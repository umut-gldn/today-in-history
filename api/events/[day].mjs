/**
 * GET /api/events/12-31
 *
 * Fetches the records of a day, keeps only what the page needs and lets
 * Vercel's CDN store the answer, so visitors do not wait for Wikipedia.
 */
const CONFIG = {
  // Main source: every day of the year, with photos and article links
  WIKI_URL: "https://tr.wikipedia.org/api/rest_v1/feed/onthisday/all/",
  // Backup source: only knows today, used when Wikipedia is unreachable
  BACKUP_URL: "https://api.zumbo.net/tarihtebugun/",
  // Wikimedia asks clients to say who they are
  USER_AGENT:
    "TarihteBugun/1.0 (https://github.com/umut-gldn/today-in-history)",
  REQUEST_TIMEOUT: 6 * 1000,
  RETRY_DELAY: 500,
  MAX_RELATED: 3,
  MAX_EXTRACT_LENGTH: 450,
  EVENT_TYPES: ["Olay", "Doğum", "Ölüm"],
  // Fresh for a week. After that the old answer is still served at once while
  // a new one is fetched in the background, for up to 30 days.
  WIKI_CDN_CACHE: "max-age=604800, stale-while-revalidate=2592000",
  BACKUP_CDN_CACHE: "max-age=600",
};

/**
 * Accept only https links on the expected domain
 */
function safeUrl(url, domain) {
  try {
    const { protocol, hostname } = new URL(url);
    const isExpected = hostname === domain || hostname.endsWith(`.${domain}`);
    return protocol === "https:" && isExpected ? url : null;
  } catch {
    return null;
  }
}

/**
 * Shorten a long summary, preferably at the end of a sentence
 */
function shorten(text) {
  if (text.length <= CONFIG.MAX_EXTRACT_LENGTH) return text;

  const cut = text.slice(0, CONFIG.MAX_EXTRACT_LENGTH);
  const sentenceEnd = cut.lastIndexOf(". ");
  return sentenceEnd > CONFIG.MAX_EXTRACT_LENGTH / 2
    ? cut.slice(0, sentenceEnd + 1)
    : `${cut.slice(0, cut.lastIndexOf(" "))}...`;
}

/**
 * Event Mapper - Turns both sources into { year, type, text, page, related }
 */
const EventMapper = {
  fromWiki(data) {
    const groups = [
      ["Olay", data.events],
      ["Doğum", data.births],
      ["Ölüm", data.deaths],
    ];
    const events = groups.flatMap(([type, items]) =>
      (items || []).map((item) => ({
        year: item.year,
        type,
        text: item.text,
        ...this.mapPages(type, item.pages),
      })),
    );
    return this.clean(events);
  },

  fromBackup(data) {
    const events = data.tarihtebugun.map((item) => ({
      year: parseInt(item.Yil, 10),
      type: item.Durum,
      text: item.Olay,
      page: null,
      related: [],
    }));
    return this.clean(events);
  },

  mapPages(type, pages) {
    const mapped = (pages || [])
      .map((page) => {
        const image = page.thumbnail?.source || "";
        return {
          title: page.titles?.normalized || page.title,
          url: safeUrl(page.content_urls?.desktop?.page, "wikipedia.org"),
          extract: shorten(page.extract || ""),
          // SVG thumbnails are flags, maps and emblems, not photos
          image: image.includes(".svg")
            ? null
            : safeUrl(image, "wikimedia.org"),
        };
      })
      .filter((page) => page.url && !/^(MÖ )?\d+$/.test(page.title));

    const mainPage = this.getMainPage(type, mapped);
    return {
      page: mainPage,
      related: mapped
        .filter((page) => page !== mainPage)
        .slice(0, CONFIG.MAX_RELATED)
        .map(({ title, url }) => ({ title, url })),
    };
  },

  /**
   * For births and deaths the first article is the person. For events, the
   * longest title is usually the most specific one ("Manhattan Köprüsü" rather
   * than "Manhattan"), and articles with a photo are preferred.
   */
  getMainPage(type, pages) {
    if (type !== "Olay") return pages[0] || null;

    const withPhoto = pages.filter((page) => page.image);
    const candidates = withPhoto.length ? withPhoto : pages;
    const [longest] = [...candidates].sort(
      (a, b) => b.title.length - a.title.length,
    );
    return longest || null;
  },

  clean(events) {
    const valid = events.filter(
      (event) =>
        Number.isInteger(event.year) &&
        event.text &&
        CONFIG.EVENT_TYPES.includes(event.type),
    );
    return this.removeDuplicates(valid).sort((a, b) => b.year - a.year);
  },

  /**
   * Drop repeated records, and events that only repeat a listed birth or death
   * (e.g. "Tevfik İleri, Ankara'da öldü" next to the death record of the same person)
   */
  removeDuplicates(events) {
    const people = events
      .filter((event) => event.type !== "Olay")
      .map((event) => ({ ...event, name: event.text.split(/[,(]/)[0].trim() }));
    const seen = new Set();

    return events.filter((event) => {
      const key = `${event.year}|${event.type}|${event.text}`;
      if (seen.has(key)) return false;
      seen.add(key);

      if (event.type !== "Olay") return true;
      return !people.some((person) => this.isSameOccasion(event, person));
    });
  },

  isSameOccasion(event, person) {
    const ending =
      person.type === "Ölüm"
        ? /(öldü|vefat etti|hayatını kaybetti|yaşamını yitirdi)\.?$/
        : /(doğdu|dünyaya geldi)\.?$/;
    return (
      event.year === person.year &&
      person.name.includes(" ") &&
      event.text.includes(person.name) &&
      ending.test(event.text.trim())
    );
  },
};

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": CONFIG.USER_AGENT },
    signal: AbortSignal.timeout(CONFIG.REQUEST_TIMEOUT),
  });
  if (!response.ok) {
    throw new Error(`HTTP_ERROR_${response.status}`);
  }
  return response.json();
}

/**
 * Wikipedia is sometimes slow or busy for a moment, so try a second time
 */
async function fetchJsonWithRetry(url) {
  try {
    return await fetchJson(url);
  } catch (error) {
    console.warn("Request failed, trying again:", error);
    await new Promise((resolve) => setTimeout(resolve, CONFIG.RETRY_DELAY));
    return fetchJson(url);
  }
}

async function fetchFromWiki(day) {
  const data = await fetchJsonWithRetry(
    CONFIG.WIKI_URL + day.replace("-", "/"),
  );
  const events = EventMapper.fromWiki(data);
  if (events.length === 0) {
    throw new Error("INVALID_RESPONSE");
  }
  return { source: "wiki", events };
}

async function fetchFromBackup(day) {
  const data = await fetchJson(CONFIG.BACKUP_URL);
  const [first] = data.tarihtebugun || [];
  const backupDay =
    first && [first.Ay, first.Gun].map((n) => n.padStart(2, "0")).join("-");
  if (backupDay !== day) {
    throw new Error("BACKUP_HAS_ANOTHER_DAY");
  }
  return { source: "backup", events: EventMapper.fromBackup(data) };
}

/**
 * "MM-DD" of a real day. 2024 is a leap year, so February 29 is accepted.
 */
function isValidDay(day) {
  if (!/^\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(`2024-${day}T00:00:00Z`);
  return !isNaN(date) && date.toISOString().slice(5, 10) === day;
}

/**
 * The CDN keeps a separate answer for every query string and only answers GET
 * and HEAD. Anything else would reach Wikipedia each time, so it is refused.
 * Vercel itself may add the day from the path to the query string.
 */
function isCacheable({ method, url }, day) {
  const queryString = url.replace(/^[^?]*\??/, "");
  return (
    ["GET", "HEAD"].includes(method) && ["", `day=${day}`].includes(queryString)
  );
}

export default async function handler(request, response) {
  const { day } = request.query;
  if (!isCacheable(request, day)) {
    return response.status(400).json({ error: "INVALID_REQUEST" });
  }
  if (!isValidDay(day)) {
    return response.status(400).json({ error: "INVALID_DAY" });
  }

  let result;
  try {
    result = await fetchFromWiki(day);
  } catch (wikiError) {
    console.warn("Wikipedia failed, using the backup source:", wikiError);
    try {
      result = await fetchFromBackup(day);
    } catch (backupError) {
      console.error("Both sources failed:", backupError);
      response.setHeader("Cache-Control", "no-store");
      return response.status(502).json({ error: "SOURCES_UNAVAILABLE" });
    }
  }

  response.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
  response.setHeader(
    "Vercel-CDN-Cache-Control",
    result.source === "wiki" ? CONFIG.WIKI_CDN_CACHE : CONFIG.BACKUP_CDN_CACHE,
  );
  return response.status(200).json(result);
}
