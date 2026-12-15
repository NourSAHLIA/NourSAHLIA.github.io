# Project cards from Firebase

The **Selected work** cards are read from a Cloud Firestore collection called `projects`.
Add a document there and its card appears on the site at the next page load. No code change needed.
Until `js/firebase-config.js` is filled in, the site shows the local list in `js/data/projects.js`
(the same happens if the database can't be reached).

## 1. Create the Firebase project
1. Go to https://console.firebase.google.com and click **Create a project** (any name, e.g. `nour-portfolio`).
   Google Analytics is optional; you can turn it off.

## 2. Register a web app and put its values in `.env`
1. In the console: **⚙ Paramètres → Paramètres du projet** (Project settings) → **Général** → **Vos applications**
   (Your apps) → click the **`</>`** (Web) icon. Give it a nickname, leave Firebase Hosting unticked,
   click **Enregistrer l'application** (Register app). Skip the `npm install firebase` code: the site doesn't need it.
2. In the project folder, copy `.env.example` to a new file named `.env` and fill it in from the `firebaseConfig` shown:
   ```
   FIREBASE_API_KEY=AIza…
   FIREBASE_PROJECT_ID=portfolio-xxxxx
   FIREBASE_COLLECTION=projects
   ```
3. Run `npm run env`. It writes `js/env.js`, which the site loads. `npm run dev` and `npm run build`
   run it for you; with **Live Server**, run `npm run env` again whenever you change `.env`.

`.env` and `js/env.js` are listed in `.gitignore`, so they never go to GitHub.
Good to know: a website's Firebase `apiKey` always reaches the visitor's browser (it's in the built page).
It identifies your project; it isn't a password. Your data is protected by steps 4 and 8.

## 3. Create the Firestore database
1. In the left menu: **Databases & Storage → Firestore** (older consoles: **Build → Firestore Database**), then **Create database**.
2. Keep the database ID `(default)`, pick a location close to you (e.g. `europe-west1`), start in **production mode**.

## 4. Allow reading (and only reading)
Open the **Rules** tab of Firestore, replace everything with this, and click **Publish**:
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /projects/{id} {
      allow read: if true;    // anyone can see your projects
      allow write: if false;  // nobody can change them from a browser
    }
  }
}
```
You still edit everything from the Firebase console: the console isn't limited by these rules.

## 5. Add a project
In the **Data** tab: **Start collection** → collection ID `projects` → **Auto-ID**, then add these fields:

| Field | Type | Example | Required |
|---|---|---|---|
| `title` | string | `Aquaverse — Underwater Scene` | yes |
| `description` | string | `Immersive VR underwater scene…` | yes |
| `category` | string | `imm` | yes |
| `tech` | array (of strings) | `Unity`, `Meta XR SDK`, `Blender` | no |
| `place` | string | `ISAMM · 2026` | no |
| `link` | string | `https://github.com/NourSAHLIA/aquaverse` | no |
| `media` | string | see step 6 | no (shows a placeholder) |
| `mediaType` | string | `image`, `video` or `youtube` | no (guessed from the link) |
| `order` | number | `1` (smaller numbers come first) | no |
| `visible` | boolean | `false` hides the card without deleting it | no |

Categories: `imm` (Immersive), `game` (Game dev), `sim` (Animation & simulation), `ai` (AI), `web` (Web / Mobile).
You can also type the name (`Immersive`). Any other value creates a new filter button with that name.

For the next projects: inside `projects`, click **Add document** → **Auto-ID** and fill in the same fields.

## 5b. Import the local projects in one go (optional, one time)
`tools/import-projects.html` copies the cards of `js/data/projects.js` into Firestore. It only creates
documents: projects already in the database are skipped, nothing is changed or deleted.
1. In Firestore **Rules**, temporarily allow creating documents, then **Publish**:
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /projects/{id} {
         allow read: if true;
         allow create: if request.time < timestamp.date(2026, 12, 17); // import window, then closed
         allow update, delete: if false;
       }
     }
   }
   ```
2. `npm run dev`, then open http://localhost:3000/tools/import-projects.html and click **Import selected projects**.
3. Put the normal rules from step 4 back and **Publish** (the date also closes the window by itself).
4. Add `media` / `mediaType` / `link` to each document in the console.

## 6. Images and videos (`media` field)
The `media` field is just a link. Pick whichever suits you:

- **YouTube (best for videos, free):** upload the demo (it can be *Unlisted*) and paste the link,
  e.g. `https://youtu.be/abc123xyz00`. The card shows the thumbnail and plays it when clicked.
- **Google Drive (free):** in Drive, right-click the file → **Share** → **General access: Anyone with the link**
  (Viewer) → **Copy link**, and paste it, e.g. `https://drive.google.com/file/d/1AbC…/view?usp=sharing`.
  Images show directly. For a **video**, also add `mediaType` = `video`: the card shows its thumbnail and
  plays it in Drive's player when clicked. Drive isn't made for hosting website media: very large or very
  popular files can be slow or temporarily blocked by Google. For important demos, YouTube is more reliable.
- **A file in your site folder (free):** put it in `assets/projects/` and write the path,
  e.g. `assets/projects/aquaverse.jpg` or `assets/projects/hammer.mp4`. Deploy the folder with the site.
  Keep videos short and small (a few MB); they play muted, in a loop, while on screen.
- **Firebase Storage:** this now needs the pay-as-you-go **Blaze** plan (a billing account), even though
  small usage stays free. If you use it: **Storage → Get started**, upload the file, click it,
  and copy the link under **Name → Access token** ("download URL") into `media`.
  For public reading, set the Storage rules to:
  ```
  rules_version = '2';
  service firebase.storage {
    match /b/{bucket}/o {
      match /projects/{file=**} {
        allow read: if true;
        allow write: if false;
      }
    }
  }
  ```
  and upload into a `projects/` folder.

## 7. Check it
Reload the site (Ctrl+Shift+R) and go to **Selected work**. If you still see the old local list, open the
browser console (F12): a message starting with `Projects: could not read Firestore` explains why.
- `403` / `PERMISSION_DENIED`: the rules from step 4 aren't published.
- `404` / `NOT_FOUND`: wrong `projectId`, or the Firestore database wasn't created.
- No error but no cards: the collection isn't named `projects`, or the documents have no `title`.

## 8. Restrict the API key (recommended, before putting the site online)
So the key only works from your site and only for Firestore:
1. Open https://console.cloud.google.com, select your Firebase project (same name) at the top.
2. **API et services → Identifiants** (APIs & Services → Credentials). Under **Clés API**, open
   **Browser key (auto created by Firebase)**.
3. **Restrictions relatives aux applications** (Application restrictions): choose **Sites Web** (Websites) and add:
   `http://localhost:*/*`, `http://127.0.0.1:*/*` and, once online, your site's address, e.g. `https://noursahlia.github.io/*`.
4. **Restrictions relatives aux API** (API restrictions): **Restreindre la clé** (Restrict key), tick **Cloud Firestore API**.
5. **Enregistrer** (Save). Changes can take a few minutes.

With the Website restriction, opening `dist/index.html` by double-click (a `file://` page) can't load the
cards: it falls back to the local list. Use Live Server, `npm run dev`, or your hosted site.
