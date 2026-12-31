/**
 * HTML of a day's records. The functions in api/ use it to send the page with
 * its content ready, and the page uses it for everything that changes later.
 *
 * "state" is { date, today, allEvents, source, currentFilter, openEvent, showAll }
 */
import { Calendar } from "./calendar.js";

const CONFIG = {
  WIKI_SEARCH_URL: "https://tr.wikipedia.org/w/index.php?search=",
  PAGE_SIZE: 10,
  LONG_TITLE_LENGTH: 240,
  EVENT_TYPES: ["Olay", "Doğum", "Ölüm"],
  // "Kalan 11 olayı göster"
  SHOW_ALL_NOUNS: {
    Olay: "olayı",
    Doğum: "doğumu",
    Ölüm: "ölümü",
    Hepsi: "kaydı",
  },
  ANNIVERSARY_STEPS: [100, 50, 25, 10],
  // Days whose lead event is fixed. "keyword" finds the record of that year;
  // if the source has no such record, the round anniversary is shown instead.
  HIGHLIGHTS: {
    "02-06": { year: 2023, keyword: "deprem" },
    "03-18": { year: 1915, keyword: "Çanakkale" },
    "04-23": { year: 1920, keyword: "Büyük Millet Meclisi" },
    "05-19": { year: 1919, keyword: "Samsun" },
    "05-29": { year: 1453, keyword: "İstanbul" },
    "07-15": { year: 2016, keyword: "darbe" },
    "07-24": { year: 1923, keyword: "Lozan" },
    "08-17": { year: 1999, keyword: "deprem" },
    "08-26": { year: 1071, keyword: "Malazgirt" },
    "08-30": { year: 1922, keyword: "Dumlupınar" },
    "09-09": { year: 1922, keyword: "İzmir" },
    "10-29": { year: 1923, keyword: "Cumhuriyet" },
    "11-10": { year: 1938, keyword: "Atatürk" },
    "11-24": { year: 1928, keyword: "Atatürk" },
    "12-05": { year: 1934, keyword: "kadın" },
  },
};

export const PAGE_SIZE = CONFIG.PAGE_SIZE;

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export const DayView = {
  getYearsAgo(state, year) {
    const difference =
      Calendar.getReferenceYear(state.date, state.today) - year;
    // There is no year 0 between BC and AD
    return year < 0 ? difference - 1 : difference;
  },

  formatYear(year) {
    return year < 0 ? `MÖ ${-year}` : String(year);
  },

  describeAge(state, event) {
    const yearsAgo = this.getYearsAgo(state, event.year);
    const age = yearsAgo === 0 ? "bu yıl" : `${yearsAgo} yıl önce`;
    const parts = [
      state.currentFilter === "Hepsi" ? event.type : null,
      yearsAgo >= 0 ? age : null,
    ];
    return parts.filter(Boolean).join(", ");
  },

  /**
   * "90 yıl önce", "90 yıl önce doğdu" or "90 yıl önce öldü"
   */
  describeAnniversary({ event, yearsAgo }) {
    const verbs = { Olay: "", Doğum: " doğdu", Ölüm: " öldü" };
    return `${yearsAgo} yıl önce${verbs[event.type]}`;
  },

  /**
   * Round anniversaries: events before births and deaths, and within each
   * type the most special first (100s, 50s, 25s, 10s)
   */
  getAnniversaries(state) {
    const { ANNIVERSARY_STEPS, EVENT_TYPES } = CONFIG;
    return state.allEvents
      .map((event) => {
        const yearsAgo = this.getYearsAgo(state, event.year);
        const rank = ANNIVERSARY_STEPS.findIndex((s) => yearsAgo % s === 0);
        return { event, yearsAgo, rank };
      })
      .filter(({ yearsAgo, rank }) => yearsAgo > 0 && rank !== -1)
      .sort(
        (a, b) =>
          EVENT_TYPES.indexOf(a.event.type) -
            EVENT_TYPES.indexOf(b.event.type) || a.rank - b.rank,
      );
  },

  /**
   * The fixed lead event of the day, if there is one
   */
  getHighlight(state) {
    const highlight = CONFIG.HIGHLIGHTS[Calendar.toDayKey(state.date)];
    if (!highlight) return null;

    const keyword = highlight.keyword.toLocaleLowerCase("tr");
    const event = state.allEvents.find(
      ({ year, text }) =>
        year === highlight.year &&
        text.toLocaleLowerCase("tr").includes(keyword),
    );
    return event
      ? { event, yearsAgo: this.getYearsAgo(state, event.year) }
      : null;
  },

  /**
   * The lead event of the day and the ones listed under it
   */
  getLeads(state) {
    const highlight = this.getHighlight(state);
    const anniversaries = this.getAnniversaries(state).filter(
      ({ event }) => event !== highlight?.event,
    );
    const [lead, ...others] = highlight
      ? [highlight, ...anniversaries]
      : anniversaries;
    return {
      lead,
      others: others.slice(0, 2),
      isHighlight: Boolean(highlight),
    };
  },

  /**
   * Empty if the day has neither a fixed event nor a round anniversary
   */
  getLeadHTML(state) {
    const { lead, others, isHighlight } = this.getLeads(state);
    if (!lead) return "";

    const isLong = lead.event.text.length > CONFIG.LONG_TITLE_LENGTH;
    const othersHTML = others
      .map(
        (item) => `
                <li>
                    <strong>${this.describeAnniversary(item)}</strong>
                    <span>${escapeHtml(item.event.text)}</span>
                </li>
            `,
      )
      .join("");

    return `
            <h2>${isHighlight ? "Günün olayı" : "Bu yıl yuvarlak yıl dönümü"}</h2>
            <div class="lead-body">
                <div>
                    <p class="lead-age">${this.describeAnniversary(lead)}</p>
                    <p class="lead-text ${isLong ? "long" : ""}">${escapeHtml(lead.event.text)}</p>
                </div>
                ${this.getPhotoHTML(lead.event.page)}
            </div>
            ${othersHTML ? `<ul class="lead-others">${othersHTML}</ul>` : ""}
        `;
  },

  getFiltersHTML(state) {
    const filters = [...CONFIG.EVENT_TYPES, "Hepsi"];
    return filters
      .map((filter) => {
        const isActive = filter === state.currentFilter;
        const count = this.getFilteredEvents(state, filter).length;
        return `
                <button class="tab ${filter}" aria-pressed="${isActive}" data-filter="${filter}">
                    ${filter} <span>${count}</span>
                </button>
            `;
      })
      .join("");
  },

  getFilteredEvents(state, filter) {
    return filter === "Hepsi"
      ? state.allEvents
      : state.allEvents.filter((event) => event.type === filter);
  },

  getTimelineHTML(state) {
    const filtered = this.getFilteredEvents(state, state.currentFilter);
    const visible = state.showAll
      ? filtered
      : filtered.slice(0, CONFIG.PAGE_SIZE);

    return visible.length
      ? visible.map((event) => this.getEventHTML(state, event)).join("")
      : '<p class="no-events">Bu kategoride olay bulunamadı.</p>';
  },

  /**
   * Label of the button for the rest of the list, empty if nothing is left
   */
  getShowAllLabel(state) {
    const { length } = this.getFilteredEvents(state, state.currentFilter);
    const hiddenCount = state.showAll ? 0 : length - CONFIG.PAGE_SIZE;
    const noun = CONFIG.SHOW_ALL_NOUNS[state.currentFilter];
    return hiddenCount > 0 ? `Kalan ${hiddenCount} ${noun} göster` : "";
  },

  /**
   * Births and deaths far outnumber events, so a day opens with its events
   */
  getDefaultFilter(events) {
    return events.some((event) => event.type === "Olay") ? "Olay" : "Hepsi";
  },

  getEventHTML(state, event) {
    const index = state.allEvents.indexOf(event);
    const isOpen = state.openEvent === index;
    const year = this.formatYear(event.year);

    return `
                <article class="timeline-item">
                    <button class="timeline-toggle" aria-expanded="${isOpen}" data-event="${index}">
                        <span class="event-year ${event.type} ${year.length > 4 ? "long" : ""}">${year}</span>
                        <span class="event-text">${escapeHtml(event.text)}<span class="event-meta">${this.describeAge(state, event)}</span></span>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8l8 8 8-8" /></svg>
                    </button>
                    ${isOpen ? this.getDetailHTML(event) : ""}
                </article>
            `;
  },

  getPhotoHTML(page) {
    if (!page?.image) return "";
    return `
                <figure>
                    <img src="${escapeHtml(page.image)}" alt="" />
                    <figcaption>${escapeHtml(page.title)}</figcaption>
                </figure>
            `;
  },

  getDetailHTML(event) {
    const { page, related } = event;
    if (!page) {
      const query = encodeURIComponent(event.text.split(/[,(.]/)[0]);
      return `
                    <div class="event-detail">
                        ${this.getLinkHTML(CONFIG.WIKI_SEARCH_URL + query, "Vikipedi'de ara", "outline-btn")}
                    </div>
                `;
    }

    const relatedHTML = related
      .map(({ title, url }) => `<li>${this.getLinkHTML(url, title)}</li>`)
      .join("");

    return `
                <div class="event-detail">
                    ${this.getPhotoHTML(page)}
                    <div>
                        <p>${escapeHtml(page.extract)}</p>
                        ${this.getLinkHTML(page.url, "Vikipedi'de oku", "outline-btn")}
                        ${relatedHTML ? `<ul class="related" aria-label="İlgili maddeler">${relatedHTML}</ul>` : ""}
                    </div>
                </div>
            `;
  },

  /**
   * Every record of the day as plain lists, for readers without JavaScript
   */
  getFullListHTML(state) {
    const titles = { Olay: "Olaylar", Doğum: "Doğumlar", Ölüm: "Ölümler" };
    return CONFIG.EVENT_TYPES.map((type) => {
      const items = this.getFilteredEvents(state, type).map(
        ({ year, text, page }) =>
          `<li><strong>${this.formatYear(year)}</strong> ${escapeHtml(text)}${page ? ` ${this.getLinkHTML(page.url, page.title)}` : ""}</li>`,
      );
      return items.length
        ? `<h2>${titles[type]}</h2><ul>${items.join("")}</ul>`
        : "";
    }).join("");
  },

  getLinkHTML(url, label, className = "") {
    return `<a${className && ` class="${className}"`} href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(label)}</a>`;
  },

  getSourceHTML(state) {
    return state.source === "wiki"
      ? 'Metin ve görseller <a href="https://tr.wikipedia.org/" target="_blank" rel="noopener">Vikipedi</a>\'den, CC BY-SA. Görsellerin lisansı kendi sayfasında yazar.'
      : 'Vikipedi\'ye ulaşılamadı, kayıtlar <a href="https://api.zumbo.net/" target="_blank" rel="noopener">Zumbo API</a>\'den geldi.';
  },
};
