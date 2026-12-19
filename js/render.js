// Pure template functions: data in, HTML string out.
// Every piece of database text goes through escapeHTML() before it is
// placed in a template, so records can never inject markup.
import { escapeHTML, hostname, plural, safeURL, spineColor } from "./utils.js";

const HEART_PATH =
  "M12 20.4 4.6 13.2C2.2 10.9 2.4 7.4 4.8 5.6c2-1.5 4.8-1.1 6.4.9l.8 1 .8-1c1.6-2 4.4-2.4 6.4-.9 2.4 1.8 2.6 5.3.2 7.6z";

export const icon = {
  heart: (filled) =>
    `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="${HEART_PATH}" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`,
};

/* ------------------------------- Fragments ------------------------------- */

/** Cover image, or a book-spine style placeholder when there is none. */
export function coverMarkup(book, size = "card") {
  const url = safeURL(book.cover);
  if (url) {
    return `<img src="${escapeHTML(url)}" alt="Cover of ${escapeHTML(book.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-fallback="cover" data-title="${escapeHTML(book.title)}" data-size="${size}">`;
  }
  return coverPlaceholder(book.title, size);
}

export function coverPlaceholder(title, size = "card") {
  return `<span class="cover-placeholder cover-placeholder-${size}" style="--spine:${spineColor(title)}" aria-hidden="true"><svg viewBox="-10 -10 20 20" width="18" height="18"><path d="M0 -10 Q1 -1 10 0 Q1 1 0 10 Q-1 1 -10 0 Q-1 -1 0 -10Z" fill="currentColor"/></svg><span>${escapeHTML(title)}</span></span>`;
}

export function starsMarkup(rating) {
  if (rating === null) return "";
  return `<span class="stars" style="--rating:${rating}" role="img" aria-label="Rated ${rating} out of 5">★★★★★</span>`;
}

function heartButton(book, canEdit) {
  const label = book.favorite ? "Remove from favorites" : "Add to favorites";
  return `<button type="button" class="heart${book.favorite ? " is-on" : ""}" data-action="favorite" aria-pressed="${book.favorite}" aria-label="${label}: ${escapeHTML(book.title)}" title="${canEdit ? label : "Sign in to manage favorites"}"${canEdit ? "" : " disabled"}>${icon.heart(book.favorite)}</button>`;
}

/* --------------------------------- Books --------------------------------- */

export function bookCard(book, { canEdit }) {
  const title = escapeHTML(book.title);
  return `<article class="book-card" data-id="${escapeHTML(book.id)}">
    <button type="button" class="book-cover" data-action="open" aria-label="View details for ${title}">
      ${coverMarkup(book)}
      ${book.rating !== null ? `<span class="rating-chip">★ ${book.rating.toFixed(1)}</span>` : ""}
    </button>
    <div class="book-info">
      <div class="book-text">
        <p class="book-author" title="${escapeHTML(book.author)}">${escapeHTML(book.author || "Author unknown")}</p>
        <h4 class="book-title" title="${title}">${title}</h4>
      </div>
      <div class="book-actions">
        ${heartButton(book, canEdit)}
        ${canEdit ? `<button type="button" class="link-button" data-action="edit" aria-label="Edit ${title}">Edit</button>` : ""}
      </div>
    </div>
  </article>`;
}

/** Synopsis layout: the card on the left, the story on the right. */
export function bookRow(book, { canEdit }) {
  const description = book.description
    ? `<p class="synopsis-text">${escapeHTML(book.description)}</p>
       <button type="button" class="link-button synopsis-more" data-action="open">Read more</button>`
    : `<p class="synopsis-text synopsis-empty">No synopsis yet.${canEdit ? " Use Edit to add one." : ""}</p>`;
  return `<div class="book-row" data-id="${escapeHTML(book.id)}">
    ${bookCard(book, { canEdit })}
    <span class="row-rule" aria-hidden="true"></span>
    <div class="synopsis">${description}</div>
  </div>`;
}

export function bookDetail(book, { canEdit }) {
  const facts = [
    ["Publisher", book.publisherName || "Publisher not set"],
    ["First published", book.publication_year ?? "—"],
    ["ISBN", book.isbn || "—"],
  ];
  const link = safeURL(book.url);
  return `<div class="detail-cover">${coverMarkup(book, "detail")}</div>
    <div class="detail-main">
      <button type="button" class="icon-button detail-close" data-close aria-label="Close">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
      </button>
      <p class="eyebrow">${escapeHTML(book.author || "Author unknown")}</p>
      <h2 id="detail-title" class="detail-title">${escapeHTML(book.title)}</h2>
      <div class="detail-rating">${book.rating !== null ? `${starsMarkup(book.rating)} <span>${book.rating.toFixed(1)} / 5</span>` : "<span>Not rated yet</span>"}</div>
      <dl class="facts">${facts.map(([term, value]) => `<div><dt>${term}</dt><dd>${escapeHTML(value)}</dd></div>`).join("")}</dl>
      <p class="detail-description">${escapeHTML(book.description || "No synopsis yet.")}</p>
      <div class="detail-actions" data-id="${escapeHTML(book.id)}">
        <button type="button" class="button button-ghost" data-action="favorite"${canEdit ? "" : " disabled"}>${book.favorite ? "♥ In your favorites" : "♡ Add to favorites"}</button>
        ${canEdit ? `<button type="button" class="button button-dark" data-action="edit">Edit book</button>` : ""}
        ${link ? `<a class="button button-ghost" href="${escapeHTML(link)}" target="_blank" rel="noopener noreferrer">Book website ↗</a>` : ""}
      </div>
    </div>`;
}

/* ------------------------------- Publishers ------------------------------- */

export function publisherCard(publisher, bookCount, { canEdit }) {
  const name = escapeHTML(publisher.name);
  const logo = safeURL(publisher.logo);
  const url = safeURL(publisher.url);
  return `<article class="publisher-card" data-id="${escapeHTML(publisher.id)}">
    <div class="publisher-avatar">${
      logo
        ? `<img src="${escapeHTML(logo)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-fallback="logo" data-title="${name}">`
        : escapeHTML(publisher.name.charAt(0).toUpperCase() || "?")
    }</div>
    <div class="publisher-body">
      <h4 class="publisher-name" title="${name}">${name}</h4>
      <div class="publisher-meta">
        ${url ? `<a class="publisher-link" href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer" title="${escapeHTML(url)}">${escapeHTML(hostname(url) || url)}</a>` : `<span class="muted">No website</span>`}
        <button type="button" class="chip" data-action="books" ${bookCount ? "" : "disabled"}>${plural(bookCount, "book")}</button>
      </div>
    </div>
    ${canEdit ? `<button type="button" class="link-button publisher-edit" data-action="edit" aria-label="Edit ${name}">Edit</button>` : ""}
  </article>`;
}

/* -------------------------------- Loading -------------------------------- */

export function skeletons(kind, count = 6) {
  const placeholder =
    kind === "publisher"
      ? `<div class="publisher-card skeleton" aria-hidden="true"><div class="publisher-avatar"></div><div class="publisher-body"><h4 class="publisher-name">&nbsp;</h4><div class="publisher-meta">&nbsp;</div></div></div>`
      : `<div class="book-card skeleton" aria-hidden="true"><div class="book-cover"></div><div class="book-info"><div class="book-text"><p class="book-author">&nbsp;</p><h4 class="book-title">&nbsp;</h4></div></div></div>`;
  return placeholder.repeat(count);
}
