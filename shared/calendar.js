/**
 * Dates, day names and page addresses. Used by the page and by the functions
 * in api/, so it must not touch the DOM.
 */
export const SITE_URL = "https://today-in-history-five.vercel.app";

// The year of a day that is not in the current one: "/19-mayis?yil=1998"
export const YEAR_PARAM = "yil";

const CONFIG = {
  MIN_YEAR: 1900,
  MAX_YEAR: 2100,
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
  // "10 Kasım'da"
  MONTH_SUFFIXES: [
    "ta",
    "ta",
    "ta",
    "da",
    "ta",
    "da",
    "da",
    "ta",
    "de",
    "de",
    "da",
    "ta",
  ],
  // Page addresses are written without Turkish letters: "/10-kasim"
  MONTH_SLUGS: [
    "ocak",
    "subat",
    "mart",
    "nisan",
    "mayis",
    "haziran",
    "temmuz",
    "agustos",
    "eylul",
    "ekim",
    "kasim",
    "aralik",
  ],
};

export const Calendar = {
  pad(number) {
    return String(number).padStart(2, "0");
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

  /**
   * Today in Türkiye, for the functions: their clock is not in our time zone
   */
  getTodayInTurkey() {
    const isoDate = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Istanbul",
    }).format(new Date());
    return this.parseIsoDate(isoDate);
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
   * "10 Kasım"
   */
  getDayName(date) {
    return `${date.getDate()} ${CONFIG.MONTHS[date.getMonth()]}`;
  },

  /**
   * "10 Kasım'da"
   */
  getDayNameWithSuffix(date) {
    return `${this.getDayName(date)}'${CONFIG.MONTH_SUFFIXES[date.getMonth()]}`;
  },

  getPageTitle(date, isHome) {
    const question = `${this.getDayNameWithSuffix(date)} Ne Oldu?`;
    return isHome
      ? `Tarihte Bugün: ${question}`
      : `${question} - Tarihte Bugün`;
  },

  getSlug(date) {
    return `${date.getDate()}-${CONFIG.MONTH_SLUGS[date.getMonth()]}`;
  },

  /**
   * Address of a day. Today is the home page, and the year is written only
   * when it is not the current one: "/19-mayis?yil=1998"
   */
  getPath(date, today) {
    if (this.isSameDay(date, today)) return "/";

    const year = date.getFullYear();
    const query = year === today.getFullYear() ? "" : `?${YEAR_PARAM}=${year}`;
    return `/${this.getSlug(date)}${query}`;
  },

  /**
   * Day of an address like "10-kasim"
   * @returns {Date|null} - null if there is no such day
   */
  parseSlug(slug, yearText, today) {
    const [, day, monthSlug] = /^([1-9]\d?)-([a-z]+)$/.exec(slug || "") || [];
    const month = CONFIG.MONTH_SLUGS.indexOf(monthSlug);
    if (month === -1) return null;

    const toDate = (year) =>
      this.parseIsoDate(`${year}-${this.pad(month + 1)}-${this.pad(day)}`);
    if (/^\d{4}$/.test(yearText || "") && toDate(yearText)) {
      return toDate(yearText);
    }

    // February 29 is not in every year, so show the next one
    const currentYear = today.getFullYear();
    const years = Array.from({ length: 9 }, (_, i) => currentYear + i);
    return years.map(toDate).find(Boolean) || null;
  },

  /**
   * Every day of the year, February 29 included
   */
  getAllDays() {
    const leapYearStart = new Date(2024, 0, 1);
    return Array.from({ length: 366 }, (_, i) =>
      this.addDays(leapYearStart, i),
    );
  },

  /**
   * Year that "x yıl önce" is counted from. When a birthday far in the past is
   * opened, events are still counted from the current year.
   */
  getReferenceYear(date, today) {
    const currentYear = today.getFullYear();
    const isNearby = Math.abs(date.getFullYear() - currentYear) <= 1;
    return isNearby ? date.getFullYear() : currentYear;
  },

  /**
   * Texts of the calendar leaf
   */
  getLeaf(date) {
    const year = date.getFullYear();
    const daysLeft = Math.round(
      (Date.UTC(year, 11, 31) -
        Date.UTC(year, date.getMonth(), date.getDate())) /
        (24 * 60 * 60 * 1000),
    );
    return {
      month: `${CONFIG.MONTHS[date.getMonth()]} ${year}`,
      weekday: CONFIG.DAYS[date.getDay()],
      note:
        daysLeft === 0
          ? "Yılın son günü"
          : `Yılın bitmesine ${daysLeft} gün var`,
      isHoliday: this.isHoliday(date),
    };
  },
};
