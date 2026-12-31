/**
 * The whole page of a day, with its records and its search engine details
 */
import { Calendar, SITE_URL } from "../shared/calendar.js";
import { DayView, escapeHtml } from "../shared/view.js";

const CONFIG = {
  MAX_DESCRIPTION_LENGTH: 160,
  MAX_LISTED_EVENTS: 10,
};

/**
 * "10 Kasım'da yaşanan 24 olay, 107 doğum ve 55 ölüm. 1938: Mustafa Kemal..."
 */
function getDescription(state) {
  const day = Calendar.getDayNameWithSuffix(state.date);
  if (state.allEvents.length === 0) {
    return `${day} yaşanan önemli olaylar, doğumlar ve ölümler.`;
  }

  const [events, births, deaths] = ["Olay", "Doğum", "Ölüm"].map(
    (type) => DayView.getFilteredEvents(state, type).length,
  );
  const { lead } = DayView.getLeads(state);
  const leadText = lead
    ? ` ${DayView.formatYear(lead.event.year)}: ${lead.event.text}`
    : "";
  const description = `${day} yaşanan ${events} olay, ${births} doğum ve ${deaths} ölüm.${leadText}`;
  if (description.length <= CONFIG.MAX_DESCRIPTION_LENGTH) return description;

  const cut = description.slice(0, CONFIG.MAX_DESCRIPTION_LENGTH - 3);
  return `${cut.slice(0, cut.lastIndexOf(" "))}...`;
}

/**
 * Tells search engines what the page is about, see https://schema.org
 */
function getStructuredData(state, { title, description, url }) {
  const events = DayView.getFilteredEvents(state, "Olay");
  const data = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: title,
    description,
    url,
    inLanguage: "tr",
    isPartOf: { "@type": "WebSite", name: "Tarihte Bugün", url: SITE_URL },
    license: "https://creativecommons.org/licenses/by-sa/4.0/",
    isBasedOn: "https://tr.wikipedia.org/",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: events.length,
      itemListElement: events
        .slice(0, CONFIG.MAX_LISTED_EVENTS)
        .map(({ year, text }, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: `${DayView.formatYear(year)}: ${text}`,
        })),
    },
  };
  // A record must not be able to close the script element
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function getHeadHTML(state) {
  const { date, isHome } = state;
  const title = Calendar.getPageTitle(date, isHome);
  const description = getDescription(state);
  const url = isHome ? `${SITE_URL}/` : `${SITE_URL}/${Calendar.getSlug(date)}`;

  return `
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <link rel="canonical" href="${url}" />

    <!-- Card shown when the link is shared -->
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Tarihte Bugün" />
    <meta property="og:locale" content="tr_TR" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${SITE_URL}/images/share.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />

    <link rel="icon" href="/images/icon.svg" type="image/svg+xml" />
    <link rel="icon" href="/images/icon-192.png" type="image/png" sizes="192x192" />
    <link rel="apple-touch-icon" href="/images/icon-192.png" />
    <script type="application/ld+json">${getStructuredData(state, { title, description, url })}</script>`;
}

export function renderPage(state) {
  const { date } = state;
  const leaf = Calendar.getLeaf(date);
  const hasEvents = state.allEvents.length > 0;
  const leadHTML = DayView.getLeadHTML(state);
  const showAllLabel = DayView.getShowAllLabel(state);

  return `<!doctype html>
<html lang="tr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    ${getHeadHTML(state)}

    <!-- Fonts are needed right away, photos come from Wikimedia -->
    <link
      rel="preload"
      href="/fonts/sofia-sans-extra-condensed-latin.woff2"
      as="font"
      type="font/woff2"
      crossorigin
    />
    <link
      rel="preload"
      href="/fonts/sofia-sans-latin.woff2"
      as="font"
      type="font/woff2"
      crossorigin
    />
    <link rel="preconnect" href="https://thumb.wikimedia.org" />

    <!-- Styles -->
    <link rel="stylesheet" href="/style.css" />
    <!-- Scripts -->
    <link rel="modulepreload" href="/shared/calendar.js" />
    <link rel="modulepreload" href="/shared/view.js" />
    <!-- Waits for the saved theme, so the page never flashes in the other one -->
    <script type="module" blocking="render" src="/app.js"></script>
    <!-- Vercel Analytics -->
    <script defer src="/_vercel/insights/script.js"></script>
  </head>
  <body>
    <div class="layout">
      <section class="calendar" aria-label="Takvim">
        <!-- Header -->
        <header class="board">
          <h1>
            Tarihte Bugün<span class="visually-hidden">: <span id="titleDay">${Calendar.getDayName(date)}</span></span>
          </h1>
          <button class="icon-btn" id="themeToggle" aria-label="Gece görünümü">
            <svg class="icon-moon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />
            </svg>
            <svg class="icon-sun" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="4.2" />
              <path
                d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"
              />
            </svg>
          </button>
        </header>

        <!-- Calendar leaf -->
        <div class="leaf-stack">
          <div class="leaf ${leaf.isHoliday ? "holiday" : ""}" id="leaf">
            <div class="leaf-nav">
              <a class="icon-btn" id="prevDay" href="/${Calendar.getSlug(Calendar.addDays(date, -1))}" aria-label="Önceki gün">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15 4l-8 8 8 8" />
                </svg>
              </a>
              <div class="leaf-month" id="leafMonth">${leaf.month}</div>
              <a class="icon-btn" id="nextDay" href="/${Calendar.getSlug(Calendar.addDays(date, 1))}" aria-label="Sonraki gün">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M9 4l8 8-8 8" />
                </svg>
              </a>
            </div>
            <div aria-live="polite">
              <div class="leaf-day" id="leafDay">${date.getDate()}</div>
              <div class="leaf-weekday" id="leafWeekday">${leaf.weekday}</div>
              <p class="leaf-note" id="leafNote">${leaf.note}</p>
            </div>
            <div class="leaf-foot">
              <button class="primary-btn" id="tearButton">Yaprağı kopar</button>
            </div>
          </div>
        </div>

        <label class="date-picker">
          Doğduğun güne git
          <input type="date" id="dateInput" min="1900-01-01" max="2100-12-31" />
        </label>
        <button class="outline-btn today-btn hidden" id="todayButton">
          Bugüne dön
        </button>
      </section>

      <main>
        <!-- Loading State -->
        <div id="loading" role="status" class="${hasEvents ? "hidden" : ""}">
          <span class="visually-hidden">Yükleniyor...</span>
          <div class="skeleton" aria-hidden="true">
            <div class="sheet lead">
              <div class="lead-body">
                <div>
                  <span class="bone bone-age"></span>
                  <span class="bone bone-line"></span>
                  <span class="bone bone-line short"></span>
                </div>
                <span class="bone bone-photo"></span>
              </div>
            </div>
            <div class="sheet skeleton-list">
              <div class="skeleton-row">
                <span class="bone bone-year"></span>
                <span class="bone bone-text"></span>
              </div>
              <div class="skeleton-row">
                <span class="bone bone-year"></span>
                <span class="bone bone-text"></span>
              </div>
              <div class="skeleton-row">
                <span class="bone bone-year"></span>
                <span class="bone bone-text"></span>
              </div>
              <div class="skeleton-row">
                <span class="bone bone-year"></span>
                <span class="bone bone-text"></span>
              </div>
              <div class="skeleton-row">
                <span class="bone bone-year"></span>
                <span class="bone bone-text"></span>
              </div>
            </div>
          </div>
        </div>

        <!-- Error State -->
        <div id="error" class="sheet status hidden" role="alert">
          <p id="errorMessage"></p>
          <button class="outline-btn" id="retryButton">Tekrar dene</button>
        </div>

        <div id="content" ${hasEvents ? `data-day="${Calendar.toDayKey(date)}"` : 'class="hidden"'}>
          <!-- Lead event -->
          <section id="lead" class="sheet lead ${leadHTML ? "" : "hidden"}">${leadHTML}</section>

          <!-- Filters -->
          <div
            id="filters"
            class="tabs"
            role="group"
            aria-label="Türe göre süz"
          >${DayView.getFiltersHTML(state)}</div>

          <!-- Timeline -->
          <section class="sheet list" aria-label="Kayıtlar">
            <div id="timeline">${DayView.getTimelineHTML(state)}</div>
            <button id="showAll" class="outline-btn show-all ${showAllLabel ? "" : "hidden"}">${showAllLabel}</button>
            <noscript>${DayView.getFullListHTML(state)}</noscript>
            <p id="source" class="source">${DayView.getSourceHTML(state)}</p>
          </section>
        </div>
      </main>
    </div>
  </body>
</html>
`;
}
