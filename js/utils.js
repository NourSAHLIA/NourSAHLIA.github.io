export const $ = (s, e = document) => e.querySelector(s),
  $$ = (s, e = document) => [...e.querySelectorAll(s)],
  rn = (i) => {
    const x = Math.sin(i * 127.1 + 311.7) * 43758.5;
    return x - Math.floor(x);
  };
