export const L = (a) => '<ul>' + a.map((x) => `<li>${x}</li>`).join('') + '</ul>',
  C = (a) => a.map((x) => `<span class="c">${x}</span>`).join('');
export const card = (t, s, b) =>
  `<div class="card"><h3>${t}</h3>${s ? `<div class="s">${s}</div>` : ''}${b}</div>`;
