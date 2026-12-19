// Small, dependency-free helpers shared by the whole app.

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

/** Escape text before it is placed inside an HTML template string. */
export function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

/**
 * Only allow web URLs (and our own relative asset paths) for links and images.
 * Anything else (javascript:, data:, garbage) becomes an empty string.
 */
export function safeURL(value) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (/^(images|\.\/images)\//.test(text)) return text;
  try {
    const url = new URL(text);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

export function hostname(value) {
  try {
    return new URL(value).hostname;
  } catch {
    return "";
  }
}

export const plural = (count, singular, pluralForm = `${singular}s`) =>
  `${count} ${count === 1 ? singular : pluralForm}`;

export const compareText = (a, b) =>
  String(a ?? "").localeCompare(String(b ?? ""), undefined, { sensitivity: "base" });

/** Turn "4", "4.5", 4 or "" into a number — or null when it is not usable. */
export function toNumber(value) {
  if (value === "" || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function debounce(fn, delay = 150) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

/** A stable, pleasant "spine" colour for books that have no cover image. */
const SPINES = ["#895235", "#68402A", "#81442B", "#774526", "#633621", "#563020"];
export function spineColor(text = "") {
  let hash = 0;
  for (const char of String(text)) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return SPINES[hash % SPINES.length];
}
