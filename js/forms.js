// Add / edit / delete dialogs for books and publishers.
import { $, compareText, escapeHTML, safeURL, toNumber } from "./utils.js";
import {
  deleteRecord,
  deleteStoredImage,
  newKey,
  patchRecord,
  saveRecord,
  uploadImage,
} from "./firebase.js";
import { confirmAction, showToast, wireDialog } from "./ui.js";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const bookDialog = $("#book-dialog");
const bookForm = $("#book-form");
const publisherDialog = $("#publisher-dialog");
const publisherForm = $("#publisher-form");

let editingBook = null; // the record being edited, or null when adding
let editingPublisher = null;
let getPublishers = () => ({});
let getBooks = () => ({});

export function initForms(accessors) {
  getPublishers = accessors.getPublishers;
  getBooks = accessors.getBooks;

  [bookDialog, publisherDialog, $("#confirm-dialog"), $("#detail-dialog")].forEach(wireDialog);
  bookForm.addEventListener("submit", submitBook);
  publisherForm.addEventListener("submit", submitPublisher);
  $("#book-delete").addEventListener("click", () => editingBook && removeBook(editingBook));
  $("#publisher-delete").addEventListener("click", () => editingPublisher && removePublisher(editingPublisher));

  wirePreview($("#book-cover"), $("#book-cover-file"), $("#book-cover-preview"));
  wirePreview($("#publisher-logo"), $("#publisher-logo-file"), $("#publisher-logo-preview"));
}

/* ------------------------------ Image helpers ------------------------------ */

/** Keep the little preview image in step with the URL box and the file picker. */
function wirePreview(urlInput, fileInput, preview) {
  const update = () => {
    const file = fileInput.files[0];
    const src = file ? URL.createObjectURL(file) : safeURL(urlInput.value);
    preview.hidden = !src;
    if (src) preview.src = src;
  };
  urlInput.addEventListener("input", update);
  fileInput.addEventListener("change", update);
  urlInput.updatePreview = update;
}

/** Upload the chosen file (if any) and return the URL that should be saved. */
async function resolveImage({ file, typedUrl, kind, id }) {
  if (!file) return { url: typedUrl.trim(), uploaded: false };
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("Images must be 5 MB or smaller.");
  try {
    return { url: await uploadImage(file, kind, id), uploaded: true };
  } catch {
    throw new Error(
      "The image could not be uploaded. Firebase Storage may not be enabled for this project — paste an image URL instead.",
    );
  }
}

function showError(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

/* --------------------------------- Books --------------------------------- */

export function openBookDialog(book = null) {
  editingBook = book;
  bookForm.reset();
  showError($("#book-error"), "");

  const publishers = Object.entries(getPublishers()).sort(([, a], [, b]) => compareText(a.name, b.name));
  $("#book-publisher").innerHTML =
    `<option value="">Choose a publisher</option>` +
    publishers
      .map(([id, publisher]) => `<option value="${escapeHTML(id)}">${escapeHTML(publisher.name || "Unnamed publisher")}</option>`)
      .join("");

  $("#book-dialog-title").textContent = book ? "Edit book" : "Add a book";
  $("#book-submit").textContent = book ? "Save changes" : "Save book";
  $("#book-delete").hidden = !book;

  if (book) {
    $("#book-title").value = book.title;
    $("#book-author").value = book.author;
    $("#book-publisher").value = book.publisher_id;
    $("#book-year").value = book.publication_year ?? "";
    $("#book-isbn").value = book.isbn;
    $("#book-rating").value = book.rating ?? "";
    $("#book-favorite").checked = book.favorite;
    $("#book-description").value = book.description;
    $("#book-url").value = book.url;
    $("#book-cover").value = book.cover;
  }
  $("#book-cover").updatePreview();
  bookDialog.showModal();
  $("#book-title").focus();
}

async function submitBook(event) {
  event.preventDefault();
  const title = $("#book-title").value.trim();
  if (!title) {
    $("#book-title").setCustomValidity("Please enter a title.");
  } else {
    $("#book-title").setCustomValidity("");
  }
  if (!bookForm.reportValidity()) return;

  const submit = $("#book-submit");
  submit.disabled = true;
  showError($("#book-error"), "");
  let uploadedUrl = "";
  try {
    const id = editingBook?.id || newKey("books");
    const image = await resolveImage({
      file: $("#book-cover-file").files[0],
      typedUrl: $("#book-cover").value,
      kind: "books",
      id,
    });
    if (image.uploaded) uploadedUrl = image.url;

    const year = toNumber($("#book-year").value);
    const rating = toNumber($("#book-rating").value);
    const record = {
      title,
      author: $("#book-author").value.trim(),
      publisher_id: $("#book-publisher").value,
      publication_year: year ? Math.round(year) : null,
      isbn: $("#book-isbn").value.trim(),
      rating: rating ? Math.min(5, Math.max(0, rating)) : null,
      favorite: $("#book-favorite").checked,
      description: $("#book-description").value.trim(),
      url: $("#book-url").value.trim(),
      cover: image.url,
    };

    if (editingBook) await patchRecord("books", id, record);
    else await saveRecord("books", id, record);

    bookDialog.close();
    let note = "";
    if (image.uploaded && editingBook?.cover) {
      try {
        await deleteStoredImage(editingBook.cover);
      } catch {
        note = " (The old cover file could not be removed.)";
      }
    }
    showToast(`Book ${editingBook ? "updated" : "added"}.${note}`);
  } catch (error) {
    if (uploadedUrl) deleteStoredImage(uploadedUrl).catch(() => {});
    showError($("#book-error"), error.message || "Could not save your changes. Please try again.");
  } finally {
    submit.disabled = false;
  }
}

export async function removeBook(book) {
  const ok = await confirmAction({
    title: "Delete this book?",
    message: `“${book.title}” will be removed from your library. This cannot be undone.`,
    confirmLabel: "Delete book",
  });
  if (!ok) return;
  try {
    await deleteRecord("books", book.id);
    bookDialog.close();
    await deleteStoredImage(book.cover).catch(() => {});
    showToast("Book deleted.");
  } catch (error) {
    showToast(error.message || "Could not delete the book.", true);
  }
}

/* ------------------------------- Publishers ------------------------------- */

export function openPublisherDialog(publisher = null) {
  editingPublisher = publisher;
  publisherForm.reset();
  showError($("#publisher-error"), "");
  $("#publisher-dialog-title").textContent = publisher ? "Edit publisher" : "Add a publisher";
  $("#publisher-submit").textContent = publisher ? "Save changes" : "Save publisher";
  $("#publisher-delete").hidden = !publisher;
  if (publisher) {
    $("#publisher-name").value = publisher.name;
    $("#publisher-url").value = publisher.url;
    $("#publisher-logo").value = publisher.logo;
  }
  $("#publisher-logo").updatePreview();
  publisherDialog.showModal();
  $("#publisher-name").focus();
}

async function submitPublisher(event) {
  event.preventDefault();
  const name = $("#publisher-name").value.trim();
  $("#publisher-name").setCustomValidity(name ? "" : "Please enter a name.");
  if (!publisherForm.reportValidity()) return;

  const submit = $("#publisher-submit");
  submit.disabled = true;
  showError($("#publisher-error"), "");
  let uploadedUrl = "";
  try {
    const id = editingPublisher?.id || newKey("publishers");
    const image = await resolveImage({
      file: $("#publisher-logo-file").files[0],
      typedUrl: $("#publisher-logo").value,
      kind: "publishers",
      id,
    });
    if (image.uploaded) uploadedUrl = image.url;

    const record = { name, url: $("#publisher-url").value.trim(), logo: image.url };
    if (editingPublisher) await patchRecord("publishers", id, record);
    else await saveRecord("publishers", id, record);

    publisherDialog.close();
    if (image.uploaded && editingPublisher?.logo) await deleteStoredImage(editingPublisher.logo).catch(() => {});
    showToast(`Publisher ${editingPublisher ? "updated" : "added"}.`);
  } catch (error) {
    if (uploadedUrl) deleteStoredImage(uploadedUrl).catch(() => {});
    showError($("#publisher-error"), error.message || "Could not save your changes. Please try again.");
  } finally {
    submit.disabled = false;
  }
}

export async function removePublisher(publisher) {
  const linked = Object.values(getBooks()).filter((book) => book.publisher_id === publisher.id).length;
  if (linked) {
    showToast(`Reassign or remove the ${linked} linked ${linked === 1 ? "book" : "books"} before deleting this publisher.`, true);
    return;
  }
  const ok = await confirmAction({
    title: "Delete this publisher?",
    message: `“${publisher.name}” will be removed. This cannot be undone.`,
    confirmLabel: "Delete publisher",
  });
  if (!ok) return;
  try {
    await deleteRecord("publishers", publisher.id);
    publisherDialog.close();
    await deleteStoredImage(publisher.logo).catch(() => {});
    showToast("Publisher deleted.");
  } catch (error) {
    showToast(error.message || "Could not delete the publisher.", true);
  }
}
