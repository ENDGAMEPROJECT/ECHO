// Maps i18next language codes to BCP 47 locale identifiers
const LOCALE_MAP = {
  en: "en-GB",
  es: "es-ES",
  fi: "fi-FI",
  sr: "sr-Latn-RS",
};

const resolveLocale = (lang = "en") =>
  LOCALE_MAP[lang?.slice(0, 2)] ?? (lang || LOCALE_MAP.en);

/* A value the room stored as a date: a Date object, or a machine-readable
   string like 2026-03-11 or 2026-03-11T10:45:00Z. Anything else is something
   a teacher typed, and belongs on screen exactly as they typed it. */
const MACHINE_DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}|$)/;

export const createdOnDate = (user, lang = "en") => {
  if (!user?.createdAt) return "Unknown";
  /* Same rule as a post's date: a machine value is formatted, and anything a
     teacher typed is shown as they typed it — "Unknown" is not an improvement
     on the date they actually wrote. */
  const raw = user.createdAt;
  if (!(raw instanceof Date) && !MACHINE_DATE.test(String(raw).trim())) return String(raw);
  const createdOn = new Date(raw);
  if (isNaN(createdOn.getTime())) return String(raw);
  const options = {
    year: "numeric",
    month: "short",
    day: "numeric",
  };
  return createdOn.toLocaleDateString(resolveLocale(lang), options);
};


export const getTimeDifference = (date, lang = "en") => {
  if (date == null || date === "") return "";
  const machine = date instanceof Date || MACHINE_DATE.test(String(date).trim());
  if (!machine) {
    /* "17/07/2025 17:45" is the seventeenth of July to the teacher who wrote
       it and an invalid date to new Date(), which used to answer with today.
       Showing their own words is both truer and less surprising. */
    return String(date);
  }
  const datePosted = new Date(date);
  if (isNaN(datePosted.getTime())) return String(date);
  const options = {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  };
  return datePosted.toLocaleDateString(resolveLocale(lang), options);
};
