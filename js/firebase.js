// All Firebase access lives in this file, so the rest of the app never
// touches the SDK directly. SDK version and import style follow the
// official "Add Firebase to your JavaScript project" docs:
// https://firebase.google.com/docs/web/setup
import { firebaseConfig } from "../firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getDatabase,
  onValue,
  push,
  ref,
  remove,
  set,
  update,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import {
  deleteObject,
  getDownloadURL,
  getStorage,
  ref as storageRef,
  uploadBytes,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

let auth;
let database;
let storage;

export function initFirebase() {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  database = getDatabase(app);
  storage = getStorage(app);
}

/* ------------------------------ Authentication ----------------------------- */

export const watchAuth = (onChange, onError) => onAuthStateChanged(auth, onChange, onError);
export const logIn = (email, password) => signInWithEmailAndPassword(auth, email, password);
export const logOut = () => signOut(auth);

/* --------------------------- Realtime Database ---------------------------- */

/** Live-subscribe to a collection. Returns the unsubscribe function. */
export function watchCollection(path, onData, onError) {
  return onValue(ref(database, path), (snapshot) => onData(snapshot.val() || {}), onError);
}

export const newKey = (path) => push(ref(database, path)).key;
export const saveRecord = (path, id, data) => set(ref(database, `${path}/${id}`), data);
export const patchRecord = (path, id, data) => update(ref(database, `${path}/${id}`), data);
export const deleteRecord = (path, id) => remove(ref(database, `${path}/${id}`));

/* --------------------------------- Storage -------------------------------- */

export async function uploadImage(file, kind, id) {
  const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "image";
  const destination = storageRef(storage, `cms/${kind}/${id}/${Date.now()}.${extension}`);
  await uploadBytes(destination, file, { contentType: file.type });
  return getDownloadURL(destination);
}

/** Delete an image only when it is one of our own Firebase Storage files. */
export async function deleteStoredImage(url) {
  if (!url) return;
  let host;
  try {
    host = new URL(url).hostname;
  } catch {
    return;
  }
  if (!["firebasestorage.googleapis.com", "storage.googleapis.com"].includes(host)) return;
  try {
    await deleteObject(storageRef(storage, url));
  } catch (error) {
    if (error.code !== "storage/object-not-found") throw error;
  }
}
