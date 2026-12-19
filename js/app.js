// Bookcase — main controller.
// Subscribes to Firebase, keeps the app state, and renders the three views
// (Books, Publishers, Favorites) from whatever the database currently holds.
import { $, $$, compareText, debounce, escapeHTML, plural, toNumber } from "./utils.js";
import {
  initFirebase,
  logIn,
  logOut,
  patchRecord,
  watchAuth,
  watchCollection,
} from "./firebase.js";
import { bookCard, bookDetail, bookRow, coverPlaceholder, publisherCard, skeletons } from "./render.js";
import { initForms, openBookDialog, openPublisherDialog, removeBook } from "./forms.js";
import { showToast } from "./ui.js";
import { loadSampleLibrary } from "./seed.js";

/* -------------------------------- Constants -------------------------------- */

const PAGE_SIZE = { grid: 12, list: 8, publishers: 12 };

const PAGES = {
  books: {
    crumb: "Books",
    eyebrow: "Your library",
    title: "Books",
    description: "Every favorite has a place on your shelf.",
    panelTitle: "All books",
    panelSubtitle: "A little inspiration for your next read.",
    search: "Search books…",
    add: "Add a book",
  },
  publishers: {
    crumb: "Publishers",
    eyebrow: "The publishers behind your books",
    title: "Publishers",
    description: "Meet the publishers behind your favorite books.",
    panelTitle: "All publishers",
    panelSubtitle: "The publishers behind your favorite authors.",
    search: "Search publishers…",
    add: "Add a publisher",
  },
  favorites: {
    crumb: "Favorites",
    eyebrow: "The books you love most",
    title: "Favorites",
    description: "The stories you will never tire of rereading.",
    panelTitle: "Favorite books",
    panelSubtitle: "Your most loved reads, all in one place.",
    search: "Search favorites…",
    add: "Add a book",
  },
};

const SORTS = {
  title: (a, b) => compareText(a.title, b.title),
  author: (a, b) => compareText(a.author, b.author) || compareText(a.title, b.title),
  rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || compareText(a.title, b.title),
  newest: (a, b) => (b.publication_year ?? -Infinity) - (a.publication_year ?? -Infinity),
  oldest: (a, b) => (a.publication_year ?? Infinity) - (b.publication_year ?? Infinity),
  // Firebase push() keys are chronological, so the key itself is the "added" order.
  added: (a, b) => (a.id < b.id ? 1 : -1),
};

/* ---------------------------------- State ---------------------------------- */

const state = {
  user: null,
  guest: false,
  view: "books",
  books: {},
  publishers: {},
  loaded: { books: false, publishers: false },
  error: "",
  query: "",
  publisher: "",
  sort: "title",
  layout: readSetting("bookcase-layout", "grid"),
  limit: PAGE_SIZE.grid,
};

let unsubscribe = [];

const canEdit = () => Boolean(state.user);

function readSetting(key, fallback) {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
}
function writeSetting(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage can be unavailable (private mode); the setting just won't persist */
  }
}

/* ------------------------------ Data shaping ------------------------------- */

/** Database records are hand-editable, so never trust their shape. */
function normalizeBook(id, raw = {}) {
  const rating = toNumber(raw.rating);
  const year = toNumber(raw.publication_year);
  const publisherName = state.publishers[raw.publisher_id]?.name || "";
  const book = {
    id,
    title: String(raw.title || "Untitled book").trim(),
    author: String(raw.author || "").trim(),
    publication_year: year ? Math.round(year) : null,
    cover: String(raw.cover || ""),
    url: String(raw.url || ""),
    isbn: String(raw.isbn || ""),
    rating: rating && rating > 0 ? Math.min(5, rating) : null,
    publisher_id: String(raw.publisher_id || ""),
    description: String(raw.description || "").trim(),
    favorite: raw.favorite === true,
    publisherName,
  };
  book.searchText = [book.title, book.author, publisherName, book.publication_year, book.isbn]
    .join(" ")
    .toLowerCase();
  return book;
}

function normalizePublisher(id, raw = {}) {
  return {
    id,
    name: String(raw.name || "Unnamed publisher").trim(),
    url: String(raw.url || ""),
    logo: String(raw.logo || ""),
  };
}

const allBooks = () => Object.entries(state.books).map(([id, raw]) => normalizeBook(id, raw));
const allPublishers = () => Object.entries(state.publishers).map(([id, raw]) => normalizePublisher(id, raw));
const findBook = (id) => (state.books[id] ? normalizeBook(id, state.books[id]) : null);
const findPublisher = (id) => (state.publishers[id] ? normalizePublisher(id, state.publishers[id]) : null);

function visibleBooks() {
  const query = state.query.trim().toLowerCase();
  return allBooks()
    .filter((book) => state.view !== "favorites" || book.favorite)
    .filter((book) => !state.publisher || book.publisher_id === state.publisher)
    .filter((book) => !query || book.searchText.includes(query))
    .sort(SORTS[state.sort] || SORTS.title);
}

function visiblePublishers() {
  const query = state.query.trim().toLowerCase();
  return allPublishers()
    .filter((publisher) => !query || `${publisher.name} ${publisher.url}`.toLowerCase().includes(query))
    .sort((a, b) => compareText(a.name, b.name));
}

/* --------------------------------- Rendering -------------------------------- */

const recordsEl = $("#records");
const emptyEl = $("#empty-state");

function render() {
  if ($("#app-view").hidden) return;
  renderChrome();
  renderStats();
  renderPublisherFilter();
  renderRecords();
  refreshDetail();
}

/** Headings, toolbar controls and nav state for the current view. */
function renderChrome() {
  const page = PAGES[state.view];
  const isPublishers = state.view === "publishers";

  $("#breadcrumb-current").textContent = page.crumb;
  $("#page-eyebrow").textContent = page.eyebrow;
  $("#page-title").textContent = page.title;
  $("#page-description").textContent = page.description;
  $("#panel-title").textContent = page.panelTitle;
  $("#panel-subtitle").textContent = page.panelSubtitle;
  $("#search-input").placeholder = page.search;
  $("#add-label").textContent = page.add;
  $("#add-button").hidden = !canEdit();

  $("#publisher-filter-wrap").hidden = isPublishers;
  $("#sort-wrap").hidden = isPublishers;
  $("#layout-toggle").hidden = isPublishers;
  $$(".nav-link").forEach((link) => {
    const active = link.dataset.view === state.view;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  $$("#layout-toggle button").forEach((button) =>
    button.setAttribute("aria-pressed", String(button.dataset.layout === state.layout)),
  );

  const email = state.user?.email || "";
  $("#user-email").textContent = state.user ? email : "Guest · view only";
  $("#user-avatar").textContent = (email.charAt(0) || "G").toUpperCase();
  $("#logout-label").textContent = state.user ? "Sign out" : "Sign in";
}

function renderStats() {
  const books = allBooks();
  const ratings = books.map((book) => book.rating).filter((rating) => rating !== null);
  const publisherCount = Object.keys(state.publishers).length;

  $("#stat-books").textContent = String(books.length);
  $("#stat-books-unit").textContent = books.length === 1 ? "book" : "books";
  $("#stat-publishers").textContent = String(publisherCount);
  $("#stat-publishers-unit").textContent = publisherCount === 1 ? "publisher" : "publishers";
  $("#stat-rating").textContent = ratings.length
    ? (ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1)
    : "–";
}

function renderPublisherFilter() {
  const select = $("#publisher-filter");
  const options = allPublishers().sort((a, b) => compareText(a.name, b.name));
  select.innerHTML =
    `<option value="">All publishers</option>` +
    options.map((p) => `<option value="${escapeHTML(p.id)}">${escapeHTML(p.name)}</option>`).join("");
  // Keep the current choice if that publisher still exists.
  if (!state.publishers[state.publisher]) state.publisher = "";
  select.value = state.publisher;
}

function renderRecords() {
  const isPublishers = state.view === "publishers";
  const loading = !(state.loaded.books && state.loaded.publishers);
  const layout = isPublishers ? "publishers" : state.layout;

  recordsEl.className = `records records-${layout}`;
  emptyEl.hidden = true;
  $("#more-wrap").hidden = true;

  if (state.error) return showEmpty("error");
  if (loading) {
    recordsEl.innerHTML = skeletons(isPublishers ? "publisher" : "book", isPublishers ? 4 : 6);
    recordsEl.setAttribute("aria-busy", "true");
    return;
  }
  recordsEl.removeAttribute("aria-busy");

  const items = isPublishers ? visiblePublishers() : visibleBooks();
  if (!items.length) return showEmpty(state.query || state.publisher ? "no-match" : "none");

  const shown = items.slice(0, state.limit);
  const options = { canEdit: canEdit() };
  if (isPublishers) {
    const counts = {};
    Object.values(state.books).forEach((book) => {
      if (book?.publisher_id) counts[book.publisher_id] = (counts[book.publisher_id] || 0) + 1;
    });
    recordsEl.innerHTML = shown.map((publisher) => publisherCard(publisher, counts[publisher.id] || 0, options)).join("");
  } else {
    const template = layout === "list" ? bookRow : bookCard;
    recordsEl.innerHTML = shown.map((book) => template(book, options)).join("");
  }

  const noun = isPublishers ? ["publisher", "publishers"] : ["book", "books"];
  const remaining = items.length - shown.length;
  $("#result-count").textContent = `Showing ${shown.length} of ${plural(items.length, noun[0], noun[1])}`;
  $("#more-button").hidden = remaining <= 0;
  $("#more-button").textContent = `Show ${Math.min(pageSize(), remaining)} more`;
  $("#more-wrap").hidden = false;
}

const pageSize = () => (state.view === "publishers" ? PAGE_SIZE.publishers : PAGE_SIZE[state.layout]);

/** One place for every "nothing to show" situation. */
function showEmpty(kind) {
  recordsEl.innerHTML = "";
  recordsEl.removeAttribute("aria-busy");
  emptyEl.hidden = false;
  const isPublishers = state.view === "publishers";
  const noun = isPublishers ? "publisher" : "book";
  const primary = $("#empty-primary");
  const secondary = $("#empty-secondary");
  secondary.hidden = true;
  primary.hidden = false;
  primary.dataset.mode = "add";

  const copy = {
    error: {
      title: "We couldn’t reach your library.",
      text: state.error,
      button: state.user ? "Try again" : "Back to sign in",
      mode: state.user ? "retry" : "signin",
    },
    "no-match": {
      title: "No matches this time.",
      text: "Try another search or change the filters.",
      button: "Clear search",
      mode: "clear",
    },
    none: {
      title: isPublishers ? "No publishers yet." : state.view === "favorites" ? "No favorites yet." : "There’s always room for one more book.",
      text: !canEdit()
        ? "Nothing has been added to this library yet."
        : isPublishers
          ? "Add a publisher to organize your book collection."
          : state.view === "favorites"
            ? "Tap the heart on any book and it will appear here."
            : "Add your first favorite to get the collection started.",
      button: state.view === "favorites" ? "Browse your books" : `Add your first ${noun}`,
      mode: state.view === "favorites" ? "books" : "add",
    },
  }[kind];

  $("#empty-title").textContent = copy.title;
  $("#empty-text").textContent = copy.text;
  primary.textContent = copy.button;
  primary.dataset.mode = copy.mode;
  primary.hidden = copy.mode === "add" && !canEdit();

  const libraryIsEmpty = !Object.keys(state.books).length && !Object.keys(state.publishers).length;
  secondary.hidden = !(kind === "none" && canEdit() && libraryIsEmpty && state.view !== "favorites");
}

/* ---------------------------------- Data ----------------------------------- */

function subscribe() {
  unsubscribeAll();
  state.loaded = { books: false, publishers: false };
  state.error = "";
  render();

  const onError = (error) => {
    state.error =
      error?.code === "PERMISSION_DENIED" || /permission_denied/i.test(error?.message || "")
        ? state.user
          ? "Your account doesn’t have permission to read this library. Check the database rules."
          : "Guest browsing isn’t enabled for this library. Please sign in to continue."
        : `Could not load your library: ${error?.message || "unknown error"}`;
    render();
  };

  unsubscribe = [
    watchCollection("publishers", (data) => {
      state.publishers = data;
      state.loaded.publishers = true;
      render();
    }, onError),
    watchCollection("books", (data) => {
      state.books = data;
      state.loaded.books = true;
      render();
    }, onError),
  ];
}

function unsubscribeAll() {
  unsubscribe.forEach((stop) => stop());
  unsubscribe = [];
}

/* -------------------------------- Navigation -------------------------------- */

function currentRoute() {
  const name = location.hash.replace(/^#\/?/, "").split(/[/?]/)[0];
  return PAGES[name] ? name : "books";
}

// Set by the "n books" chip on a publisher card; applied once the Books view opens.
let pendingPublisher = "";

function applyRoute() {
  const view = currentRoute();
  if (view !== state.view || pendingPublisher) {
    state.view = view;
    state.query = "";
    state.publisher = pendingPublisher;
    pendingPublisher = "";
    $("#search-input").value = "";
  }
  state.limit = pageSize();
  closeMenu();
  render();
  document.title = `${PAGES[view].crumb} · Bookcase`;
}

function resetLimit() {
  state.limit = pageSize();
}

function openMenu() {
  document.body.classList.add("nav-open");
  $("#menu-toggle").setAttribute("aria-expanded", "true");
}
function closeMenu() {
  document.body.classList.remove("nav-open");
  $("#menu-toggle").setAttribute("aria-expanded", "false");
}

/* ------------------------------- Screens / auth ------------------------------ */

function showScreen(name) {
  $("#boot").hidden = true;
  $("#login-view").hidden = name !== "login";
  $("#app-view").hidden = name !== "app";
  if (name === "login") $("#login-email").focus({ preventScroll: true });
}

function enterApp() {
  showScreen("app");
  subscribe();
  applyRoute();
}

function leaveApp() {
  unsubscribeAll();
  state.books = {};
  state.publishers = {};
  state.error = "";
  $("#login-form").reset();
  $("#login-error").hidden = true;
  showScreen("login");
}

const LOGIN_ERRORS = {
  "auth/invalid-credential": "The email or password is incorrect.",
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/user-not-found": "No account was found for this email.",
  "auth/wrong-password": "The email or password is incorrect.",
  "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
  "auth/network-request-failed": "Network error. Check your connection and try again.",
};

async function handleLogin(event) {
  event.preventDefault();
  const error = $("#login-error");
  const submit = $("#login-submit");
  error.hidden = true;

  const email = $("#login-email").value.trim();
  const password = $("#login-password").value;
  if (!email || !password) {
    error.textContent = "Please enter your email and password.";
    error.hidden = false;
    return;
  }
  submit.disabled = true;
  submit.textContent = "Signing in…";
  try {
    state.guest = false;
    writeSession("bookcase-guest", "");
    await logIn(email, password);
  } catch (err) {
    error.textContent = LOGIN_ERRORS[err.code] || err.message || "Could not sign in. Please try again.";
    error.hidden = false;
  } finally {
    submit.disabled = false;
    submit.textContent = "Sign in";
  }
}

function writeSession(key, value) {
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}
function readSession(key) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

async function handleLogout() {
  if (state.user) {
    try {
      await logOut();
    } catch (error) {
      showToast(error.message || "Could not sign out.", true);
    }
  } else {
    state.guest = false;
    writeSession("bookcase-guest", "");
    leaveApp();
  }
}

/* ---------------------------------- Actions --------------------------------- */

async function toggleFavorite(id) {
  const book = findBook(id);
  if (!book || !canEdit()) return;
  try {
    await patchRecord("books", id, { favorite: !book.favorite });
    showToast(book.favorite ? `Removed “${book.title}” from favorites.` : `Added “${book.title}” to favorites.`);
  } catch (error) {
    showToast(error.message || "Could not update your favorites.", true);
  }
}

function openDetail(id) {
  const book = findBook(id);
  if (!book) return;
  $("#detail-body").innerHTML = bookDetail(book, { canEdit: canEdit() });
  const dialog = $("#detail-dialog");
  if (!dialog.open) dialog.showModal();
}

function refreshDetail() {
  const dialog = $("#detail-dialog");
  if (!dialog.open) return;
  const id = $("#detail-body .detail-actions")?.dataset.id;
  if (id && state.books[id]) $("#detail-body").innerHTML = bookDetail(findBook(id), { canEdit: canEdit() });
  else dialog.close();
}

function handleRecordClick(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const id = button.closest("[data-id]")?.dataset.id;
  if (!id) return;
  const action = button.dataset.action;
  const isPublisher = state.view === "publishers";

  if (action === "favorite") toggleFavorite(id);
  else if (action === "open") openDetail(id);
  else if (action === "edit") {
    if (isPublisher) openPublisherDialog(findPublisher(id));
    else openBookDialog(findBook(id));
  } else if (action === "books") {
    pendingPublisher = id;
    if (location.hash === "#/books") applyRoute();
    else location.hash = "#/books";
  }
}

function handleEmptyPrimary() {
  const mode = $("#empty-primary").dataset.mode;
  if (mode === "add") (state.view === "publishers" ? openPublisherDialog : openBookDialog)();
  else if (mode === "clear") clearFilters();
  else if (mode === "retry") subscribe();
  else if (mode === "signin") handleLogout();
  else if (mode === "books") location.hash = "#/books";
}

function clearFilters() {
  state.query = "";
  state.publisher = "";
  $("#search-input").value = "";
  resetLimit();
  render();
}

async function handleSeed() {
  const button = $("#empty-secondary");
  button.disabled = true;
  button.textContent = "Adding books…";
  try {
    await loadSampleLibrary();
    showToast("Sample library added. Enjoy!");
  } catch (error) {
    showToast(error.message || "Could not add the sample library.", true);
  } finally {
    button.disabled = false;
    button.textContent = "Load a sample library";
  }
}

/* ----------------------------------- Boot ----------------------------------- */

function wireEvents() {
  $("#login-form").addEventListener("submit", handleLogin);
  $("#guest-button").addEventListener("click", () => {
    state.guest = true;
    writeSession("bookcase-guest", "1");
    enterApp();
  });
  $("#logout-button").addEventListener("click", handleLogout);

  window.addEventListener("hashchange", applyRoute);
  $("#menu-toggle").addEventListener("click", () =>
    document.body.classList.contains("nav-open") ? closeMenu() : openMenu(),
  );
  $("#nav-backdrop").addEventListener("click", closeMenu);
  document.addEventListener("keydown", (event) => event.key === "Escape" && closeMenu());

  $("#add-button").addEventListener("click", () =>
    (state.view === "publishers" ? openPublisherDialog : openBookDialog)(),
  );
  $("#empty-primary").addEventListener("click", handleEmptyPrimary);
  $("#empty-secondary").addEventListener("click", handleSeed);

  $("#search-input").addEventListener("input", debounce((event) => {
    state.query = event.target.value;
    resetLimit();
    render();
  }));
  $("#publisher-filter").addEventListener("change", (event) => {
    state.publisher = event.target.value;
    resetLimit();
    render();
  });
  $("#sort-select").addEventListener("change", (event) => {
    state.sort = event.target.value;
    resetLimit();
    render();
  });
  $("#layout-toggle").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-layout]");
    if (!button) return;
    state.layout = button.dataset.layout;
    writeSetting("bookcase-layout", state.layout);
    resetLimit();
    render();
  });
  $("#more-button").addEventListener("click", () => {
    state.limit += pageSize();
    render();
  });

  recordsEl.addEventListener("click", handleRecordClick);
  $("#detail-dialog").addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const id = button.closest("[data-id]")?.dataset.id;
    if (button.dataset.action === "favorite") toggleFavorite(id);
    if (button.dataset.action === "edit") {
      $("#detail-dialog").close();
      openBookDialog(findBook(id));
    }
  });

  // If a picture fails to load (broken URL, removed file), swap in a friendly placeholder.
  document.addEventListener(
    "error",
    (event) => {
      const img = event.target;
      if (!(img instanceof HTMLImageElement) || !img.dataset.fallback) return;
      if (img.dataset.fallback === "cover") {
        img.outerHTML = coverPlaceholder(img.dataset.title || "Untitled", img.dataset.size || "card");
      } else {
        img.replaceWith(document.createTextNode((img.dataset.title || "?").charAt(0).toUpperCase()));
      }
    },
    true,
  );
}

function start() {
  wireEvents();
  initForms({ getBooks: () => state.books, getPublishers: () => state.publishers });

  try {
    initFirebase();
  } catch (error) {
    showScreen("login");
    $("#login-error").textContent = `Could not start Firebase. Check firebase-config.js. (${error.message})`;
    $("#login-error").hidden = false;
    $("#login-submit").disabled = true;
    return;
  }

  watchAuth(
    (user) => {
      state.user = user;
      if (user) {
        state.guest = false;
        enterApp();
      } else if (readSession("bookcase-guest")) {
        state.guest = true;
        enterApp();
      } else {
        leaveApp();
      }
    },
    (error) => {
      showScreen("login");
      $("#login-error").textContent = error.message || "Could not check your sign-in status.";
      $("#login-error").hidden = false;
    },
  );
}

start();
