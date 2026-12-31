import { Calendar, YEAR_PARAM } from "./shared/calendar.js";
import { DayView, PAGE_SIZE } from "./shared/view.js";

/**
 * Configuration Constants
 */
const CONFIG = {
  // Our own API, see api/events/[day].mjs
  API_URL: "/api/events/",
  REQUEST_TIMEOUT: 20 * 1000,
  CACHE_KEY: "tarihtebugun_cache",
  CACHE_VERSION: 2, // Raise it when the stored format changes
  CACHE_DURATION: 12 * 60 * 60 * 1000, // 12 hours
  BACKUP_CACHE_DURATION: 10 * 60 * 1000, // 10 minutes, then ask for the main source again
  MAX_CACHED_DAYS: 15,
  THEME_KEY: "tarihtebugun_theme",
};

/**
 * Application State
 */
const state = {
  date: null,
  today: null,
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
  titleDay: document.getElementById("titleDay"),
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
  today() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  },

  toggleElement(element, show) {
    element.classList.toggle("hidden", !show);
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
    const cache = StorageManager.get(CONFIG.CACHE_KEY);
    return cache?.version === CONFIG.CACHE_VERSION ? cache.days : {};
  },

  saveDays(days) {
    return StorageManager.set(CONFIG.CACHE_KEY, {
      version: CONFIG.CACHE_VERSION,
      days,
    });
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
    const isSaved = this.saveDays(Object.fromEntries(newest));
    // Storage is full: keep only the day that was just loaded
    if (!isSaved) {
      this.saveDays({ [dayKey]: days[dayKey] });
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
 * API Service - Handles API communication
 */
const APIService = {
  pendingRequests: new Map(),

  async request(dayKey) {
    const response = await fetch(CONFIG.API_URL + dayKey, {
      signal: AbortSignal.timeout(CONFIG.REQUEST_TIMEOUT),
    });
    if (!response.ok) {
      throw new Error(`HTTP_ERROR_${response.status}`);
    }

    const result = await response.json();
    CacheManager.set(dayKey, result);
    return result;
  },

  async fetchEvents(date) {
    const dayKey = Calendar.toDayKey(date);
    const cached = CacheManager.get(dayKey);
    if (cached) return cached;

    // A day that is already on its way is not requested twice
    if (!this.pendingRequests.has(dayKey)) {
      const request = this.request(dayKey).finally(() => {
        this.pendingRequests.delete(dayKey);
      });
      this.pendingRequests.set(dayKey, request);
    }
    return this.pendingRequests.get(dayKey);
  },

  /**
   * Load the days next to the open one, so moving to them does not wait
   */
  prepareNeighbours(date) {
    if (navigator.connection?.saveData) return;

    [1, -1].forEach((offset) => {
      this.fetchEvents(Calendar.addDays(date, offset)).catch((error) => {
        console.warn("Neighbouring day could not be prepared:", error);
      });
    });
  },
};

/**
 * UI Manager - Handles all UI rendering
 */
const UIManager = {
  displayLeaf(date) {
    const leaf = Calendar.getLeaf(date);
    elements.leafMonth.textContent = leaf.month;
    elements.leafDay.textContent = date.getDate();
    elements.leafWeekday.textContent = leaf.weekday;
    elements.leafNote.textContent = leaf.note;
    elements.leaf.classList.toggle("holiday", leaf.isHoliday);
    elements.dateInput.value = Calendar.toIsoDate(date);

    this.setDayLink(elements.prevDay, Calendar.addDays(date, -1));
    this.setDayLink(elements.nextDay, Calendar.addDays(date, 1));
    elements.tearButton.disabled = !elements.nextDay.hasAttribute("href");
    Utils.toggleElement(
      elements.todayButton,
      !Calendar.isSameDay(date, state.today),
    );

    document.title = Calendar.getPageTitle(date, state.followsToday);
    elements.titleDay.textContent = Calendar.getDayName(date);
  },

  /**
   * A link without an address is a disabled one
   */
  setDayLink(link, date) {
    if (Calendar.isInRange(date)) {
      link.href = Calendar.getPath(date, state.today);
    } else {
      link.removeAttribute("href");
    }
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

  displayFilters() {
    elements.filters.innerHTML = DayView.getFiltersHTML(state);
  },

  displayEvents() {
    elements.timeline.innerHTML = DayView.getTimelineHTML(state);
    const showAllLabel = DayView.getShowAllLabel(state);
    elements.showAll.textContent = showAllLabel;
    Utils.toggleElement(elements.showAll, Boolean(showAllLabel));
  },

  displayAll() {
    const leadHTML = DayView.getLeadHTML(state);
    elements.lead.innerHTML = leadHTML;
    Utils.toggleElement(elements.lead, Boolean(leadHTML));
    this.displayFilters();
    this.displayEvents();
    elements.source.innerHTML = DayView.getSourceHTML(state);
    elements.content.dataset.day = Calendar.toDayKey(state.date);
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
    elements.prevDay.addEventListener("click", (e) => {
      if (this.isHandledByBrowser(e)) return;
      e.preventDefault();
      this.goToDate(Calendar.addDays(state.date, -1));
    });
    [elements.nextDay, elements.tearButton].forEach((element) => {
      element.addEventListener("click", (e) => {
        if (this.isHandledByBrowser(e)) return;
        e.preventDefault();
        UIManager.tearLeaf();
        this.goToDate(Calendar.addDays(state.date, 1));
      });
    });
    elements.dateInput.addEventListener("change", () => {
      const date = Calendar.parseIsoDate(elements.dateInput.value);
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
        state.followsToday && !Calendar.isSameDay(state.date, Utils.today());
      if (!document.hidden && isStale) this.openDate(Utils.today());
    });
  },

  /**
   * Disabled day links do nothing, and Ctrl or Shift opens the day elsewhere
   */
  isHandledByBrowser(e) {
    if (!e.currentTarget.matches("a")) return false;
    const isDisabled = !e.currentTarget.hasAttribute("href");
    return isDisabled || e.ctrlKey || e.metaKey || e.shiftKey;
  },

  openDateFromUrl() {
    const today = Utils.today();
    const slug = location.pathname.slice(1);
    const year = new URLSearchParams(location.search).get(YEAR_PARAM);
    this.openDate(Calendar.parseSlug(slug, year, today) || today);
  },

  goToDate(date) {
    if (Calendar.isSameDay(date, state.date)) return;

    history.pushState(null, "", Calendar.getPath(date, Utils.today()));
    this.openDate(date);
  },

  openDate(date) {
    state.date = date;
    state.today = Utils.today();
    state.followsToday = location.pathname === "/";
    state.openEvent = null;
    state.showAll = false;

    UIManager.displayLeaf(date);
    this.loadEvents();
  },

  async loadEvents() {
    // Only the latest request may draw, so fast day changes never mix
    const requestId = ++state.requestId;
    // The server may have sent this day's records in the page already
    const isReady =
      elements.content.dataset.day === Calendar.toDayKey(state.date);
    UIManager.showView(isReady ? "content" : "loading");

    try {
      const { source, events } = await APIService.fetchEvents(state.date);
      if (requestId !== state.requestId) return;

      state.source = source;
      state.allEvents = events;
      state.currentFilter = DayView.getDefaultFilter(events);
      UIManager.displayAll();
      UIManager.showView("content");
      APIService.prepareNeighbours(state.date);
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
    elements.timeline.querySelectorAll("[data-event]")[PAGE_SIZE].focus();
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
ThemeManager.init();
EventController.init();
