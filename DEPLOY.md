# Publish the portfolio on GitHub Pages (free)

GitHub builds the site for you at every push (`.github/workflows/deploy.yml`) and publishes `dist/`.
Your Firebase values live in GitHub **secrets**, never in the code. `.env`, `js/env.js`, `dist/` and
`node_modules/` are in `.gitignore`, so they are never uploaded.

Note: on a free account, GitHub Pages needs a **public** repository. Your code will be visible
(that's normal for a portfolio, and recruiters like seeing it), but your keys won't be in it.

## 1. Install Git (once)
1. Download Git for Windows from https://git-scm.com and install it with the default options.
2. Close and reopen VS Code. Check in the terminal: `git --version`.
3. Tell Git who you are (once):
   ```
   git config --global user.name "Nour Sahlia"
   git config --global user.email "sahlianour66@gmail.com"
   ```

## 2. Create the repository on GitHub
1. Sign in at https://github.com → **New repository** (the **+** at the top right).
2. **Repository name:** `NourSAHLIA.github.io` (your exact username + `.github.io`).
   The site will then be at **https://noursahlia.github.io**. (Any other name works too, e.g. `portfolio`;
   the site is then at `https://noursahlia.github.io/portfolio/`.)
3. **Public**. Do **not** add a README, .gitignore or license (the project already has them).
4. **Create repository**.

## 3. Add your Firebase values as secrets
In the repository: **Settings → Secrets and variables → Actions → New repository secret**, twice:
- Name `FIREBASE_API_KEY`, value: your apiKey (`AIza…`)
- Name `FIREBASE_PROJECT_ID`, value: your projectId (e.g. `portfolio-b64aa`)

(Optional: `FIREBASE_COLLECTION` if your collection isn't called `projects`.)

## 4. Turn on GitHub Pages
**Settings → Pages → Build and deployment → Source: GitHub Actions.**

## 5. Upload the project (VS Code terminal, in the folder with `package.json`)
```
git init
git add .
git status
```
Check the list: `.env`, `js/env.js`, `dist` and `node_modules` must **not** appear. Then:
```
git commit -m "Portfolio"
git branch -M main
git remote add origin https://github.com/NourSAHLIA/NourSAHLIA.github.io.git
git push -u origin main
```
A window asks you to sign in to GitHub the first time: accept it (**Sign in with your browser**).

## 6. Watch it publish
Open the **Actions** tab of the repository: "Deploy to GitHub Pages" runs (about 1 minute).
Green ✓ = online at https://noursahlia.github.io. If it ran before you added the secrets or turned on
Pages and failed (red ✗), click the run → **Re-run all jobs**.

## 7. Allow your site in Firebase
In Google Cloud console → **API et services → Identifiants → Browser key (auto created by Firebase)** →
**Sites Web**, add `https://noursahlia.github.io/*` (keep the localhost lines) → **Enregistrer**.
(Only needed if you restricted the key, FIREBASE.md step 8. Recommended.)

## Updating the site later
- **Projects** (text, images, videos, links): just edit Firestore. No push needed; the site reads it live.
- **Code, design, CV, files in `assets/projects/`:**
  ```
  git add .
  git commit -m "Describe the change"
  git push
  ```
  GitHub rebuilds and republishes automatically.
