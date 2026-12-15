// Firebase settings for the project cards, read from .env (see FIREBASE.md):
// .env → `npm run env` → js/env.js (generated, not committed) → here.
// Without js/env.js or with empty values, the site uses the local list in js/data/projects.js.
// Note: a website's Firebase apiKey always reaches the visitor's browser; .env keeps it out of your
// code and Git. Your data is protected by the Firestore rules and the key restrictions (FIREBASE.md).
export async function getFirebase() {
  let ENV = {};
  try {
    ({ ENV } = await import('./env.js'));
  } catch {
    // no js/env.js yet: run `npm run env`
  }
  return {
    apiKey: ENV.FIREBASE_API_KEY || '',
    projectId: ENV.FIREBASE_PROJECT_ID || '',
    collection: ENV.FIREBASE_COLLECTION || 'projects',
  };
}
