const DB_NAME = "stayingforme-local";
const STORE = "properties";
const KEY = "stayingforme-settings";

function openDb() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("IndexedDB indisponible sur ce navigateur."));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function readProperties() {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function writeProperty(property) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(property);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
export async function deleteProperty(id) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
export function getSettings() {
  try { return { platformName: "Stayingforme", adminPhone: "", logo: "", contactEmail: "", ...JSON.parse(localStorage.getItem(KEY) || "{}") }; }
  catch { return { platformName: "Stayingforme", adminPhone: "", logo: "", contactEmail: "" }; }
}
export function saveSettings(settings) { localStorage.setItem(KEY, JSON.stringify(settings)); }
