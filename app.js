"use strict";

/**
 * Configuration Constants
 */
const CONFIG = {
  // Main source: every day of the year, with photos and article links
  WIKI_URL: "https://tr.wikipedia.org/api/rest_v1/feed/onthisday/all/",
  WIKI_SEARCH_URL: "https://tr.wikipedia.org/w/index.php?search=",
  // Backup source: only knows today, used when Wikipedia is unreachable
  BACKUP_URL: "https://api.zumbo.net/tarihtebugun/",
  REQUEST_TIMEOUT: 8 * 1000,
  RETRY_DELAY: 1000,
  CACHE_KEY: "tarihtebugun_cache",
  CACHE_DURATION: 12 * 60 * 60 * 1000, // 12 hours
  BACKUP_CACHE_DURATION: 10 * 60 * 1000, // 10 minutes, then try Wikipedia again
  MAX_CACHED_DAYS: 7,
  THEME_KEY: "tarihtebugun_theme",
  DATE_PARAM: "tarih",
  MIN_YEAR: 1900,
  MAX_YEAR: 2100,
  PAGE_SIZE: 10,
  MAX_RELATED: 3,
  LONG_TITLE_LENGTH: 240,
  EVENT_TYPES: ["Olay", "Doğum", "Ölüm"],
  // "Kalan 11 olayı göster"
  SHOW_ALL_NOUNS: {
    Olay: "olayı",
    Doğum: "doğumu",
    Ölüm: "ölümü",
    Hepsi: "kaydı",
  },
  // Printed in red like Sundays. Religious holidays move every year and are
  // not included.
  PUBLIC_HOLIDAYS: [
    "01-01",
    "04-23",
    "05-01",
    "05-19",
    "07-15",
    "08-30",
    "10-29",
  ],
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
  MONTHS: [
    "Ocak",
    "Şubat",
    "Mart",
    "Nisan",
    "Mayıs",
    "Haziran",
    "Temmuz",
    "Ağustos",
    "Eylül",
    "Ekim",
    "Kasım",
    "Aralık",
  ],
  DAYS: [
    "Pazar",
    "Pazartesi",
    "Salı",
    "Çarşamba",
    "Perşembe",
    "Cuma",
    "Cumartesi",
  ],
};

/**
 * Application State
 */
const state = {
  date: null,
  followsToday: true,
  allEvents: [],
  source: null,
  currentFilter: "Olay",
  openEvent: null,
  showAll: false,
  requestId: 0,
};

/**
 * DOM Elements Cache
 */
const elements = {
  todayButton: document.getElementById("todayButton"),
  themeToggle: document.getElementById("themeToggle"),
  leaf: document.getElementById("leaf"),
  leafMonth: document.getElementById("leafMonth"),
  leafDay: document.getElementById("leafDay"),
  leafWeekday: document.getElementById("leafWeekday"),
  leafNote: document.getElementById("leafNote"),
  tearButton: document.getElementById("tearButton"),
  prevDay: document.getElementById("prevDay"),
  nextDay: document.getElementById("nextDay"),
  dateInput: document.getElementById("dateInput"),
  loading: document.getElementById("loading"),
  error: document.getElementById("error"),
  errorMessage: document.getElementById("errorMessage"),
  retryButton: document.getElementById("retryButton"),
  content: document.getElementById("content"),
  lead: document.getElementById("lead"),
  filters: document.getElementById("filters"),
  timeline: document.getElementById("timeline"),
  showAll: document.getElementById("showAll"),
  source: document.getElementById("source"),
};

/**
 * Utility Functions
 */
const Utils = {
  pad(number) {
    return String(number).padStart(2, "0");
  },

  today() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  },

  isSameDay(a, b) {
    return a.getTime() === b.getTime();
  },

  addDays(date, count) {
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate() + count,
    );
  },

  isHoliday(date) {
    return (
      date.getDay() === 0 ||
      CONFIG.PUBLIC_HOLIDAYS.includes(this.toDayKey(date))
    );
  },

  isInRange(date) {
    const year = date.getFullYear();
    return year >= CONFIG.MIN_YEAR && year <= CONFIG.MAX_YEAR;
  },

  toIsoDate(date) {
    return `${date.getFullYear()}-${this.toDayKey(date)}`;
  },

  toDayKey(date) {
    return `${this.pad(date.getMonth() + 1)}-${this.pad(date.getDate())}`;
  },

  /**
   * Parse "YYYY-MM-DD"
   * @returns {Date|null} - null for malformed, impossible or out of range dates
   */
  parseIsoDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
    if (!match) return null;

    const date = new Date(+match[1], +match[2] - 1, +match[3]);
    const isReal = this.toIsoDate(date) === value;
    return isReal && this.isInRange(date) ? date : null;
  },

  /**
   * Year that "x yıl önce" is counted from. When a birthday far in the past is
   * opened, events are still counted from the current year.
   */
  getReferenceYear(date) {
    const currentYear = this.today().getFullYear();
    const isNearby = Math.abs(date.getFullYear() - currentYear) <= 1;
    return isNearby ? date.getFullYear() : currentYear;
  },

  getYearsAgo(year) {
    const difference = this.getReferenceYear(state.date) - year;
    // There is no year 0 between BC and AD
    return year < 0 ? difference - 1 : difference;
  },

  formatYear(year) {
    return year < 0 ? `MÖ ${-year}` : String(year);
  },

  wait(duration) {
    return new Promise((resolve) => setTimeout(resolve, duration));
  },

  toggleElement(element, show) {
    element.classList.toggle("hidden", !show);
  },

  escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML.replace(/"/g, "&quot;");
  },

  /**
   * Accept only https links on the expected domain
   */
  safeUrl(url, domain) {
    try {
      const { protocol, hostname } = new URL(url);
      const isExpected = hostname === domain || hostname.endsWith(`.${domain}`);
      return protocol === "https:" && isExpected ? url : null;
    } catch {
      return null;
    }
  },
};

/**
 * Storage Manager - Handles LocalStorage operations
 */
const StorageManager = {
  get(key) {
    try {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : null;
    } catch (error) {
      console.error(`Storage get error for key "${key}":`, error);
      return null;
    }
  },

  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error(`Storage set error for key "${key}":`, error);
      return false;
    }
  },
};

/**
 * Cache Manager - Keeps the most recently loaded days
 */
const CacheManager = {
  getDays() {
    return StorageManager.get(CONFIG.CACHE_KEY)?.days || {};
  },

  get(dayKey) {
    const cached = this.getDays()[dayKey];
    if (!cached) return null;

    const duration =
      cached.source === "wiki"
        ? CONFIG.CACHE_DURATION
        : CONFIG.BACKUP_CACHE_DURATION;
    return Date.now() - cached.timestamp < duration ? cached : null;
  },

  set(dayKey, result) {
    const days = this.getDays();
    days[dayKey] = { ...result, timestamp: Date.now() };

    const newest = Object.entries(days)
      .sort(([, a], [, b]) => b.timestamp - a.timestamp)
      .slice(0, CONFIG.MAX_CACHED_DAYS);
    const isSaved = StorageManager.set(CONFIG.CACHE_KEY, {
      days: Object.fromEntries(newest),
    });
    // Storage is full: keep only the day that was just loaded
    if (!isSaved) {
      StorageManager.set(CONFIG.CACHE_KEY, {
        days: { [dayKey]: days[dayKey] },
      });
    }
  },
};

/**
 * Theme Manager - Handles dark/light mode
 */
const ThemeManager = {
  init() {
    this.setTheme(this.getSavedTheme());
    elements.themeToggle.addEventListener("click", () => this.toggle());
  },

  getSavedTheme() {
    try {
      return localStorage.getItem(CONFIG.THEME_KEY) || "light";
    } catch {
      return "light";
    }
  },

  setTheme(theme) {
    const isDark = theme === "dark";
    if (isDark) {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    elements.themeToggle.setAttribute(
      "aria-label",
      isDark ? "Gündüz görünümü" : "Gece görünümü",
    );
  },

  toggle() {
    const isDark = document.documentElement.hasAttribute("data-theme");
    const newTheme = isDark ? "light" : "dark";
    this.setTheme(newTheme);
    try {
      localStorage.setItem(CONFIG.THEME_KEY, newTheme);
    } catch (error) {
      console.error("Theme could not be saved:", error);
    }
  },
};

/**
 * Event Mapper - Turns both API formats into { year, type, text, pages }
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
        pages: this.mapPages(item.pages),
      })),
    );
    return this.clean(events);
  },

  fromBackup(data) {
    const events = data.tarihtebugun.map((item) => ({
      year: parseInt(item.Yil, 10),
      type: item.Durum,
      text: item.Olay,
      pages: [],
    }));
    return this.clean(events);
  },

  mapPages(pages) {
    return (pages || [])
      .map((page) => {
        const image = page.thumbnail?.source || "";
        return {
          title: page.titles?.normalized || page.title,
          url: Utils.safeUrl(page.content_urls?.desktop?.page, "wikipedia.org"),
          extract: page.extract || "",
          // SVG thumbnails are flags, maps and emblems, not photos
          image: image.includes(".svg")
            ? null
            : Utils.safeUrl(image, "wikimedia.org"),
        };
      })
      .filter((page) => page.url && !/^(MÖ )?\d+$/.test(page.title));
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

/**
 * API Service - Handles API communication
 */
const APIService = {
  async fetchJson(url) {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(CONFIG.REQUEST_TIMEOUT),
    });
    if (!response.ok) {
      throw new Error(`HTTP_ERROR_${response.status}`);
    }
    return response.json();
  },

  /**
   * Wikipedia is sometimes slow or busy for a moment, so try a second time
   */
  async fetchJsonWithRetry(url) {
    try {
      return await this.fetchJson(url);
    } catch (error) {
      console.warn("Request failed, trying again:", error);
      await Utils.wait(CONFIG.RETRY_DELAY);
      return this.fetchJson(url);
    }
  },

  async fetchFromWiki(date) {
    const day = Utils.toDayKey(date).replace("-", "/");
    const events = EventMapper.fromWiki(
      await this.fetchJsonWithRetry(CONFIG.WIKI_URL + day),
    );
    if (events.length === 0) {
      throw new Error("INVALID_RESPONSE");
    }
    return { source: "wiki", events };
  },

  async fetchFromBackup() {
    const data = await this.fetchJson(CONFIG.BACKUP_URL);
    if (!data.success || !data.tarihtebugun) {
      throw new Error("INVALID_RESPONSE");
    }
    return { source: "backup", events: EventMapper.fromBackup(data) };
  },

  async fetchEvents(date) {
    const dayKey = Utils.toDayKey(date);
    const cached = CacheManager.get(dayKey);
    if (cached) return cached;

    let result;
    try {
      result = await this.fetchFromWiki(date);
    } catch (error) {
      if (dayKey !== Utils.toDayKey(Utils.today())) throw error;
      console.warn("Wikipedia failed, using the backup source:", error);
      result = await this.fetchFromBackup();
    }

    CacheManager.set(dayKey, result);
    return result;
  },
};

/**
 * UI Manager - Handles all UI rendering
 */
const UIManager = {
  displayLeaf(date) {
    const year = date.getFullYear();
    const daysLeft = Math.round(
      (Date.UTC(year, 11, 31) -
        Date.UTC(year, date.getMonth(), date.getDate())) /
        (24 * 60 * 60 * 1000),
    );

    elements.leafMonth.textContent = `${CONFIG.MONTHS[date.getMonth()]} ${year}`;
    elements.leafDay.textContent = date.getDate();
    elements.leafWeekday.textContent = CONFIG.DAYS[date.getDay()];
    elements.leafNote.textContent =
      daysLeft === 0 ? "Yılın son günü" : `Yılın bitmesine ${daysLeft} gün var`;
    elements.leaf.classList.toggle("holiday", Utils.isHoliday(date));
    elements.dateInput.value = Utils.toIsoDate(date);

    const hasNextDay = Utils.isInRange(Utils.addDays(date, 1));
    elements.prevDay.disabled = !Utils.isInRange(Utils.addDays(date, -1));
    elements.nextDay.disabled = !hasNextDay;
    elements.tearButton.disabled = !hasNextDay;
    Utils.toggleElement(
      elements.todayButton,
      !Utils.isSameDay(date, Utils.today()),
    );
  },

  tearLeaf() {
    const torn = elements.leaf.cloneNode(true);
    torn.removeAttribute("id");
    torn.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
    torn.inert = true;
    torn.classList.add("torn");
    elements.leaf.after(torn);
    setTimeout(() => torn.remove(), 600);
  },

  describeAge(event) {
    const yearsAgo = Utils.getYearsAgo(event.year);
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
  getAnniversaries(events) {
    const { ANNIVERSARY_STEPS, EVENT_TYPES } = CONFIG;
    return events
      .map((event) => {
        const yearsAgo = Utils.getYearsAgo(event.year);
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
  getHighlight(events) {
    const highlight = CONFIG.HIGHLIGHTS[Utils.toDayKey(state.date)];
    if (!highlight) return null;

    const keyword = highlight.keyword.toLocaleLowerCase("tr");
    const event = events.find(
      ({ year, text }) =>
        year === highlight.year &&
        text.toLocaleLowerCase("tr").includes(keyword),
    );
    return event ? { event, yearsAgo: Utils.getYearsAgo(event.year) } : null;
  },

  displayLead() {
    const highlight = this.getHighlight(state.allEvents);
    const anniversaries = this.getAnniversaries(state.allEvents).filter(
      ({ event }) => event !== highlight?.event,
    );
    const [lead, ...others] = highlight
      ? [highlight, ...anniversaries]
      : anniversaries;
    Utils.toggleElement(elements.lead, Boolean(lead));
    if (!lead) return;

    const isLong = lead.event.text.length > CONFIG.LONG_TITLE_LENGTH;
    const othersHTML = others
      .slice(0, 2)
      .map(
        (item) => `
                <li>
                    <strong>${this.describeAnniversary(item)}</strong>
                    <span>${Utils.escapeHtml(item.event.text)}</span>
                </li>
            `,
      )
      .join("");

    elements.lead.innerHTML = `
            <h2>${highlight ? "Günün olayı" : "Bu yıl yuvarlak yıl dönümü"}</h2>
            <div class="lead-body">
                <div>
                    <p class="lead-age">${this.describeAnniversary(lead)}</p>
                    <p class="lead-text ${isLong ? "long" : ""}">${Utils.escapeHtml(lead.event.text)}</p>
                </div>
                ${this.getPhotoHTML(this.getMainPage(lead.event))}
            </div>
            ${othersHTML ? `<ul class="lead-others">${othersHTML}</ul>` : ""}
        `;
  },

  displayFilters() {
    const filters = [...CONFIG.EVENT_TYPES, "Hepsi"];
    elements.filters.innerHTML = filters
      .map((filter) => {
        const isActive = filter === state.currentFilter;
        const count = this.getFilteredEvents(filter).length;
        return `
                <button class="tab ${filter}" aria-pressed="${isActive}" data-filter="${filter}">
                    ${filter} <span>${count}</span>
                </button>
            `;
      })
      .join("");
  },

  getFilteredEvents(filter) {
    return filter === "Hepsi"
      ? state.allEvents
      : state.allEvents.filter((event) => event.type === filter);
  },

  displayEvents() {
    const filtered = this.getFilteredEvents(state.currentFilter);
    const visible = state.showAll
      ? filtered
      : filtered.slice(0, CONFIG.PAGE_SIZE);
    const hiddenCount = filtered.length - visible.length;

    elements.timeline.innerHTML = visible.length
      ? visible.map((event) => this.getEventHTML(event)).join("")
      : '<p class="no-events">Bu kategoride olay bulunamadı.</p>';

    const noun = CONFIG.SHOW_ALL_NOUNS[state.currentFilter];
    elements.showAll.textContent = `Kalan ${hiddenCount} ${noun} göster`;
    Utils.toggleElement(elements.showAll, hiddenCount > 0);
  },

  getEventHTML(event) {
    const index = state.allEvents.indexOf(event);
    const isOpen = state.openEvent === index;
    const year = Utils.formatYear(event.year);

    return `
                <article class="timeline-item">
                    <button class="timeline-toggle" aria-expanded="${isOpen}" data-event="${index}">
                        <span class="event-year ${event.type} ${year.length > 4 ? "long" : ""}">${year}</span>
                        <span class="event-text">${Utils.escapeHtml(event.text)}<span class="event-meta">${this.describeAge(event)}</span></span>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8l8 8 8-8" /></svg>
                    </button>
                    ${isOpen ? this.getDetailHTML(event) : ""}
                </article>
            `;
  },

  /**
   * For births and deaths the first article is the person. For events, the
   * longest title is usually the most specific one ("Manhattan Köprüsü" rather
   * than "Manhattan"), and articles with a photo are preferred.
   */
  getMainPage(event) {
    if (event.type !== "Olay") return event.pages[0];

    const withPhoto = event.pages.filter((page) => page.image);
    const candidates = withPhoto.length ? withPhoto : event.pages;
    return [...candidates].sort((a, b) => b.title.length - a.title.length)[0];
  },

  getPhotoHTML(page) {
    if (!page?.image) return "";
    return `
                <figure>
                    <img src="${Utils.escapeHtml(page.image)}" alt="" />
                    <figcaption>${Utils.escapeHtml(page.title)}</figcaption>
                </figure>
            `;
  },

  getDetailHTML(event) {
    const mainPage = this.getMainPage(event);
    if (!mainPage) {
      const query = encodeURIComponent(event.text.split(/[,(.]/)[0]);
      return `
                    <div class="event-detail">
                        ${this.getLinkHTML(CONFIG.WIKI_SEARCH_URL + query, "Vikipedi'de ara", "outline-btn")}
                    </div>
                `;
    }

    const relatedHTML = event.pages
      .filter((page) => page !== mainPage)
      .slice(0, CONFIG.MAX_RELATED)
      .map((page) => `<li>${this.getLinkHTML(page.url, page.title)}</li>`)
      .join("");

    return `
                <div class="event-detail">
                    ${this.getPhotoHTML(mainPage)}
                    <div>
                        <p>${Utils.escapeHtml(mainPage.extract)}</p>
                        ${this.getLinkHTML(mainPage.url, "Vikipedi'de oku", "outline-btn")}
                        ${relatedHTML ? `<ul class="related" aria-label="İlgili maddeler">${relatedHTML}</ul>` : ""}
                    </div>
                </div>
            `;
  },

  getLinkHTML(url, label, className = "") {
    return `<a class="${className}" href="${Utils.escapeHtml(url)}" target="_blank" rel="noopener">${Utils.escapeHtml(label)}</a>`;
  },

  displaySource() {
    elements.source.innerHTML =
      state.source === "wiki"
        ? 'Metin ve görseller <a href="https://tr.wikipedia.org/" target="_blank" rel="noopener">Vikipedi</a>\'den, CC BY-SA. Görsellerin lisansı kendi sayfasında yazar.'
        : 'Vikipedi\'ye ulaşılamadı, kayıtlar <a href="https://api.zumbo.net/" target="_blank" rel="noopener">Zumbo API</a>\'den geldi.';
  },

  displayAll() {
    this.displayLead();
    this.displayFilters();
    this.displayEvents();
    this.displaySource();
  },

  /**
   * Show one of: loading, error, content
   */
  showView(view) {
    Utils.toggleElement(elements.loading, view === "loading");
    Utils.toggleElement(elements.error, view === "error");
    Utils.toggleElement(elements.content, view === "content");
  },

  showError(message) {
    elements.errorMessage.textContent = message;
    this.showView("error");
  },
};

/**
 * Event Controller - Manages application logic
 */
const EventController = {
  init() {
    this.attachListeners();
    this.openDateFromUrl();
  },

  attachListeners() {
    elements.todayButton.addEventListener("click", () => {
      this.goToDate(Utils.today());
    });
    elements.prevDay.addEventListener("click", () => {
      this.goToDate(Utils.addDays(state.date, -1));
    });
    [elements.nextDay, elements.tearButton].forEach((button) => {
      button.addEventListener("click", () => {
        UIManager.tearLeaf();
        this.goToDate(Utils.addDays(state.date, 1));
      });
    });
    elements.dateInput.addEventListener("change", () => {
      const date = Utils.parseIsoDate(elements.dateInput.value);
      if (date) this.goToDate(date);
    });
    elements.retryButton.addEventListener("click", () => this.loadEvents());
    elements.showAll.addEventListener("click", () => this.showAllEvents());

    elements.filters.addEventListener("click", (e) => {
      const button = e.target.closest("[data-filter]");
      if (button) this.filterEvents(button.dataset.filter);
    });
    elements.timeline.addEventListener("click", (e) => {
      const button = e.target.closest("[data-event]");
      if (button) this.toggleEvent(Number(button.dataset.event));
    });

    // Image errors do not bubble, so they are caught on the way down
    elements.content.addEventListener(
      "error",
      (e) => e.target.closest("figure")?.remove(),
      true,
    );

    window.addEventListener("popstate", () => this.openDateFromUrl());
    // A tab left open overnight moves on to the new day
    document.addEventListener("visibilitychange", () => {
      const isStale =
        state.followsToday && !Utils.isSameDay(state.date, Utils.today());
      if (!document.hidden && isStale) this.openDate(Utils.today());
    });
  },

  openDateFromUrl() {
    const params = new URLSearchParams(location.search);
    const date = Utils.parseIsoDate(params.get(CONFIG.DATE_PARAM));
    this.openDate(date || Utils.today());
  },

  goToDate(date) {
    if (Utils.isSameDay(date, state.date)) return;

    const isToday = Utils.isSameDay(date, Utils.today());
    const query = `?${CONFIG.DATE_PARAM}=${Utils.toIsoDate(date)}`;
    history.pushState(null, "", isToday ? location.pathname : query);
    this.openDate(date);
  },

  openDate(date) {
    state.date = date;
    state.followsToday = Utils.isSameDay(date, Utils.today());
    state.openEvent = null;
    state.showAll = false;

    UIManager.displayLeaf(date);
    this.loadEvents();
  },

  async loadEvents() {
    // Only the latest request may draw, so fast day changes never mix
    const requestId = ++state.requestId;
    UIManager.showView("loading");

    try {
      const { source, events } = await APIService.fetchEvents(state.date);
      if (requestId !== state.requestId) return;

      state.source = source;
      state.allEvents = events;
      // Births and deaths far outnumber events, so open with the events
      state.currentFilter = UIManager.getFilteredEvents("Olay").length
        ? "Olay"
        : "Hepsi";
      UIManager.displayAll();
      UIManager.showView("content");
    } catch (error) {
      if (requestId === state.requestId) this.handleError(error);
    }
  },

  filterEvents(filter) {
    state.currentFilter = filter;
    state.openEvent = null;
    state.showAll = false;
    UIManager.displayFilters();
    UIManager.displayEvents();
    elements.filters.querySelector(`[data-filter="${filter}"]`).focus();
  },

  toggleEvent(index) {
    state.openEvent = state.openEvent === index ? null : index;
    UIManager.displayEvents();
    elements.timeline.querySelector(`[data-event="${index}"]`).focus();
  },

  showAllEvents() {
    state.showAll = true;
    UIManager.displayEvents();
    elements.timeline
      .querySelectorAll("[data-event]")
      [CONFIG.PAGE_SIZE].focus();
  },

  handleError(error) {
    console.error("Application error:", error);

    const message = navigator.onLine
      ? "Bu günün kayıtları alınamadı. Birazdan tekrar deneyin."
      : "İnternet bağlantısı yok. Bağlanınca tekrar deneyin.";
    UIManager.showError(message);
  },
};

/**
 * Application Entry Point
 */
document.addEventListener("DOMContentLoaded", () => {
  ThemeManager.init();
  EventController.init();
});
