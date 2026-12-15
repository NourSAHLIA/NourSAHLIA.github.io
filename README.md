# Nour Sahlia — Portfolio

Source is split into small modules; `npm run build` bundles it back into one file (`dist/index.html`).

```
index.html            page markup (nav, sections, hero photo) + <link>s to css/
css/                  one file per concern, loaded in cascade order (base → … → responsive)
js/main.js            boot order: content → UI → canvas → input
js/state.js           shared runtime values (viewport, scroll, hue, pointer)
js/data/              content you edit: projects, tech orbit, skills marquee (+ generated holograms)
js/sections/          about · expertise · skills · projects (+filters) · community
js/services/          projects-db.js: reads the project cards from Firestore (REST API)
js/firebase-config.js reads the Firebase values from .env (via js/env.js, made by `npm run env`)
js/ui/                nav, scroll-spy, card reveal, avatar gaze/blink, templates
js/fx/                canvas, particles, intro (opening scene), hologram + shapes (photo / 3D bust / Quest / AI / controller loop), dna, rose, pointer-fx, loop
js/audio.js           soft piano/handpan notes (Web Audio). Sound starts OFF; the ♪ button turns it on
tools/                make-holograms.py (+ holo_lib.py, MakeHuman mesh) → js/data/holograms.js
```

- `npm i` once, then `npm run dev` (needs a local server because of ES modules) or `npm run build`.
- `Nour_Sahlia_CV.pdf` sits next to `index.html`; `npm run build` copies it into `dist/` for the Download CV buttons.
- The "me" photo is `assets/photo.jpg`.
- The 3D holograms (avatar bust, controller, Meta Quest 3) are generated into `js/data/holograms.js` by
  `python3 tools/make-holograms.py` (needs `numpy scipy scikit-image opencv-python`; add `--preview` for PNG previews).
  The controller data is kept as is unless you add `--pad`. Particle counts per hologram: `VIEW` in `js/fx/hologram.js`.
  The avatar bust comes from the MakeHuman base mesh (`tools/makehuman_base.obj`, CC0), drawn as scanlines.
  The neural network is built in the browser (`js/fx/shapes.js`). Camera angles and timings: top of `js/fx/hologram.js`.
- Project cards: read from Firebase Firestore when `.env` is filled in (copy `.env.example`). See **FIREBASE.md**
  (step by step). Otherwise, and as a fallback, from `js/data/projects.js`.
