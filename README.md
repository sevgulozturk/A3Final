# Bookcase

A dynamic personal-library website. Books and publishers live in a **Firebase Realtime Database**; JavaScript reads them live and renders every page from that data. Built for Assignment 3 (Dynamic Website) and deployed with GitHub Pages.

- **Live site:** _add your GitHub Pages URL here_
- **Figma mockup:** _add your Figma URL here_

## Features

- Sign in with Firebase Authentication (email + password), or browse as a view-only guest.
- Pages: **My Books** (cover grid or synopsis layout), **Publishers**, **Favorites**.
- Add, edit and delete books and publishers; heart a book to add it to Favorites.
- Search, filter by publisher, sort (title, author, rating, year, recently added).
- Live updates: change the database and every open page updates without a reload.
- Book covers / publisher logos from an image URL or uploaded to Firebase Storage.
- Click a book for a detail view; click a publisher's "n books" chip to see its books.

## How the design handles changing data

| Situation | Behaviour |
|---|---|
| Many items | Grid auto-fills columns; 12 books at a time with a "Show more" button and a "Showing x of y" count |
| Few / no items | Cards keep a fixed width (no stretching); friendly empty states, plus a one-click sample library for a brand-new database |
| Long text | Titles clamp to 2 lines, authors/URLs truncate with an ellipsis, synopses clamp with "Read more" |
| Missing data | No cover → a generated book-spine placeholder; no author/publisher/rating/year → readable fallbacks |
| Broken image URL | Swapped for the placeholder automatically |
| Loading / errors | Skeleton cards while loading; clear message if the database refuses access |
| Screen size | Sidebar becomes a slide-in menu under 900px; grid goes 3 → 2 → 1 columns; synopsis rows stack |

## Data structure

```text
publishers/{id}: name, url, logo
books/{id}:      title, author, publication_year, cover, url, isbn,
                 rating (0–5), publisher_id, favorite (true/false), description
```

`favorite` and `description` are additions to the course template.

## Set up Firebase

1. Create a Firebase project and register a **Web app**; paste its settings into `firebase-config.js`.
2. **Authentication → Sign-in method → Email/Password**: enable it, then **Users → Add user** for yourself.
3. Create a **Realtime Database**.
4. Add these **Realtime Database rules** (anyone may read so the marker can view the site; only signed-in users may write):

```json
{
  "rules": {
    ".read": true,
    ".write": "auth != null"
  }
}
```

5. _(Optional)_ Storage (needs the Blaze plan on new projects) with:

```text
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /cms/{allPaths=**} {
      allow read: if true;
      allow write: if request.auth != null;
    }
  }
}
```

6. **Authentication → Settings → Authorized domains**: add `YOUR-USERNAME.github.io`.
7. Sign in and, on an empty library, press **Load a sample library** (adds the 8 classics from the mockup).

## Deploy to GitHub Pages

1. Create a GitHub repository and upload everything in this folder (`index.html` at the repository root).
2. **Settings → Pages → Deploy from a branch → main / (root) → Save**.
3. After a minute the site is at `https://YOUR-USERNAME.github.io/REPO-NAME/`.

## Run locally

ES modules do not work from `file://`, so serve the folder:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Project structure

```text
index.html            page shell and dialogs
css/styles.css        all styling (responsive)
firebase-config.js    Firebase project settings
js/app.js             state, routing, rendering
js/firebase.js        every Firebase call (auth, database, storage)
js/forms.js           add / edit / delete dialogs
js/render.js          HTML templates (all text is escaped)
js/seed.js            sample library
js/ui.js, utils.js    toast, confirm dialog, helpers
images/               shelf background, sidebar art, sample covers
```

## Credits and citations

- Firebase JavaScript SDK 10.12.2 loaded from Google's CDN — https://firebase.google.com/docs/web/setup
- Realtime Database read/write patterns (`onValue`, `push`, `set`, `update`, `remove`) — https://firebase.google.com/docs/database/web/read-and-write
- Authentication (`signInWithEmailAndPassword`, `onAuthStateChanged`) — https://firebase.google.com/docs/auth/web/password-auth
- Fonts: Baskervville and Hanken Grotesk via Google Fonts (SIL Open Font License).
- Book cover images: Penguin Classics / Puffin editions, used for a student project.
- Bookshelf artwork and layouts: my own Figma mockup.
- The course-provided Bookcase CMS README and sample `app.js` informed the data model, the HTML-escaping helper and the URL-safety check; the rest was written for this project.
