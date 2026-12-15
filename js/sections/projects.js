import { $, $$ } from '../utils.js';
import { PROJECTS } from '../data/projects.js';
import { loadProjects } from '../services/projects-db.js';
import { reveal } from '../ui/reveal.js';

// Filter buttons. A card whose category is not in this list gets its own button automatically.
const CATS = [
  ['imm', 'Immersive'],
  ['game', 'Game dev'],
  ['sim', 'Animation & simulation'],
  ['ai', 'AI'],
  ['web', 'Web / Mobile'],
];
// category names typed in the database are accepted too ("Immersive", "game dev", …)
const ALIAS = Object.fromEntries(
  CATS.flatMap(([id, name]) => [
    [id, id],
    [name.toLowerCase(), id],
  ]),
);
const catId = (c) =>
  ALIAS[
    String(c || '')
      .trim()
      .toLowerCase()
  ] || String(c || 'other').trim();

const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const safeUrl = (u) => {
  const s = String(u || '').trim();
  return /^(https?:)?\/\//i.test(s) || /^[\w./-]+$/.test(s) ? s : '';
};
const youTubeId = (u) =>
  (String(u).match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/) ||
    [])[1];

// Google Drive share links (file shared with "Anyone with the link"):
// drive.google.com/file/d/ID/view, …/open?id=ID, …/uc?id=ID
const driveId = (u) =>
  (String(u).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]{20,})/) ||
    [])[1];

function media(p) {
  const url = safeUrl(p.media);
  if (!url) return `<div class="m">▶ ${esc(p.placeholder || 'Image')}</div>`;
  const dr = driveId(url);
  if (dr) {
    const thumb = `https://drive.google.com/thumbnail?id=${dr}&sz=w1280`;
    if (p.mediaType === 'video')
      return `<button class="m mv yt" data-drive="${dr}" aria-label="Play video: ${esc(p.title)}" style="background-image:url(${thumb})"><span class="play">▶</span></button>`;
    return `<div class="m mv"><img src="${thumb}" alt="${esc(p.title)}" loading="lazy" referrerpolicy="no-referrer"></div>`;
  }
  const yt = youTubeId(url);
  const type =
    p.mediaType || (yt ? 'youtube' : /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url) ? 'video' : 'image');
  if (type === 'youtube' && yt)
    return `<button class="m mv yt" data-yt="${yt}" aria-label="Play video: ${esc(p.title)}" style="background-image:url(https://i.ytimg.com/vi/${yt}/hqdefault.jpg)"><span class="play">▶</span></button>`;
  if (type === 'video')
    return `<div class="m mv"><video src="${esc(url)}" muted loop playsinline preload="metadata" aria-label="${esc(p.title)}"></video></div>`;
  return `<div class="m mv"><img src="${esc(url)}" alt="${esc(p.title)}" loading="lazy"></div>`;
}

const cardHtml = (p) => {
  const link = safeUrl(p.link);
  return `<div class="card pj" data-c="${esc(catId(p.category))}">${media(p)}<h3>${esc(p.title)}</h3><p>${esc(p.description)}</p><div style="margin-top:10px">${(p.tech || []).map((t) => `<span class="c">${esc(t)}</span>`).join('')}</div>${p.place ? `<div class="pl">${esc(p.place)}</div>` : ''}${link ? `<a class="pjl" href="${esc(link)}" target="_blank" rel="noopener">View project ↗</a>` : ''}</div>`;
};

// the local list (js/data/projects.js) in the same shape as a database document
const LOCAL = PROJECTS.map(([category, title, description, tech, place, placeholder], i) => ({
  category,
  title,
  description,
  tech,
  place,
  placeholder,
  order: i,
}));

let flt = 'all';
let more = false;

function filter() {
  let n = 0;
  $$('.pj').forEach((c) => {
    const ok = flt == 'all' || c.dataset.c == flt;
    c.classList.toggle('hide', !(ok && (more || n < 3)));
    if (ok) n++;
  });
  $('#more').style.display = n > 3 ? '' : 'none';
  $('#more').textContent = more ? 'Show less' : 'See more';
}

function render(list) {
  const used = new Set(list.map((p) => catId(p.category)));
  const extra = [...used].filter((c) => !CATS.some(([id]) => id == c)).map((c) => [c, c]);
  const cats = [['all', 'All'], ...CATS.filter(([id]) => used.has(id)), ...extra];
  if (!cats.some(([id]) => id == flt)) flt = 'all';
  $('#fl').innerHTML = cats
    .map(
      ([id, name]) =>
        `<button data-f="${esc(id)}" class="${id == flt ? 'on' : ''}">${esc(name)}</button>`,
    )
    .join('');
  $('#c-pj').innerHTML = list.map(cardHtml).join('');
  filter();
}

// videos play only while they are on screen; YouTube loads only when clicked
const vio = new IntersectionObserver(
  (es) =>
    es.forEach((e) => (e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause())),
  { threshold: 0.3 },
);
function wireMedia() {
  $$('#c-pj video').forEach((v) => vio.observe(v));
  reveal($$('#c-pj .card'));
}

export function initProjects() {
  $('#fl').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    flt = b.dataset.f;
    more = false;
    $$('#fl button').forEach((x) => x.classList.toggle('on', x == b));
    filter();
  };
  $('#more').onclick = () => {
    more = !more;
    filter();
  };
  $('#c-pj').addEventListener('click', (e) => {
    const b = e.target.closest('.yt');
    if (!b) return;
    const src = b.dataset.drive
      ? `https://drive.google.com/file/d/${b.dataset.drive}/preview`
      : `https://www.youtube-nocookie.com/embed/${b.dataset.yt}?autoplay=1&rel=0`;
    b.outerHTML = `<div class="m mv"><iframe src="${src}" title="Project video" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe></div>`;
  });

  render(LOCAL); // shown at once; replaced by the database cards when they arrive
  loadProjects()
    .then((list) => {
      if (!list || !list.length) return; // Firebase not configured or collection empty: keep local
      render(list);
      wireMedia();
    })
    .catch((err) => {
      console.warn('Projects: could not read Firestore, showing the local list.', err);
    });
}
