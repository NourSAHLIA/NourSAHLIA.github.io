import { getFirebase } from '../firebase-config.js';

// Reads the project cards from Cloud Firestore through its REST API: no SDK to load, works in the
// dev server, in dist/index.html and on any host. Each document of the collection is one card:
//   title (string)        description (string)       category (string: imm|game|sim|ai|web)
//   tech (array)          place (string)             link (string, optional)
//   media (string URL, optional: image, video file or YouTube link)
//   mediaType (optional: image | video | youtube — guessed from the URL when missing)
//   order (number, optional: smaller first)          visible (boolean, optional: false hides it)

// Firestore REST values are typed ({ stringValue: … }, { arrayValue: { values: [...] } }, …)
function val(v) {
  if (!v) return undefined;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(val);
  if ('mapValue' in v) return fields(v.mapValue.fields || {});
  return undefined; // null, timestamps, references: not used here
}
const fields = (f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, val(v)]));

// Resolves to the list of projects, or to null when Firebase isn't configured.
export async function loadProjects() {
  const FIREBASE = await getFirebase();
  if (!FIREBASE.projectId || !FIREBASE.apiKey) return null;
  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FIREBASE.projectId)}/databases/(default)/documents/${encodeURIComponent(FIREBASE.collection || 'projects')}`;
  const out = [];
  let page = '';
  do {
    const url = `${base}?pageSize=300&key=${encodeURIComponent(FIREBASE.apiKey)}${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Firestore ${r.status}: ${(await r.text()).slice(0, 200)}`);
    const j = await r.json();
    for (const d of j.documents || [])
      out.push({ id: d.name.split('/').pop(), ...fields(d.fields || {}) });
    page = j.nextPageToken || '';
  } while (page);
  return out
    .filter((p) => p.visible !== false && p.title)
    .sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || String(a.title).localeCompare(b.title));
}
