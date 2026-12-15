import { $ } from './utils.js';

// Sound starts OFF: nothing plays until the visitor turns it on with the ♪ button in the menu.
let AC,
  OUT,
  mute = true;
export const SC = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880, 987.77];
function ini() {
  if (AC) return;
  AC = new (window.AudioContext || window.webkitAudioContext)();
  OUT = AC.createGain();
  OUT.gain.value = 0.5;
  const d = AC.createDelay(1),
    f = AC.createGain(),
    lp = AC.createBiquadFilter();
  d.delayTime.value = 0.34;
  f.gain.value = 0.38;
  lp.type = 'lowpass';
  lp.frequency.value = 2200;
  OUT.connect(AC.destination);
  OUT.connect(d);
  d.connect(lp);
  lp.connect(f);
  f.connect(d);
  lp.connect(AC.destination);
}
export function note(i) {
  if (mute) return;
  ini();
  if (AC.state == 'suspended') AC.resume();
  const t = AC.currentTime,
    f = SC[i % SC.length];
  [
    [1, 0.34, 2.2],
    [2, 0.1, 1],
    [3.01, 0.04, 0.5],
  ].forEach(([m, v, dr]) => {
    const o = AC.createOscillator(),
      g = AC.createGain();
    o.frequency.value = f * m;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dr);
    o.connect(g);
    g.connect(OUT);
    o.start(t);
    o.stop(t + dr + 0.05);
  });
}

export function initSound() {
  const b = $('#snd');
  const show = () => {
    b.classList.toggle('off', mute);
    b.setAttribute('aria-pressed', String(!mute));
    b.setAttribute('aria-label', mute ? 'Turn sound on' : 'Turn sound off');
    b.title = mute ? 'Sound off — click to turn on' : 'Sound on';
  };
  show();
  b.onclick = () => {
    mute = !mute;
    show();
    if (!mute) note(4); // the click itself unlocks audio in the browser
  };
}

// "Particles in motion": a rising filtered-noise swell plus a glassy ascending sparkle.
// Silent unless the visitor turned sound on with the ♪ button.
export function whoosh(dur = 3.4) {
  if (mute) return;
  ini();
  if (AC.state == 'suspended') AC.resume();
  if (AC.state != 'running') return;
  const t = AC.currentTime;
  const len = Math.floor(AC.sampleRate * dur);
  const buf = AC.createBuffer(1, len, AC.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
  const src = AC.createBufferSource();
  const bp = AC.createBiquadFilter();
  const g = AC.createGain();
  src.buffer = buf;
  bp.type = 'bandpass';
  bp.Q.value = 5;
  bp.frequency.setValueAtTime(300, t);
  bp.frequency.exponentialRampToValueAtTime(3600, t + dur * 0.8);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.14, t + dur * 0.55);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(bp);
  bp.connect(g);
  g.connect(OUT);
  src.start(t);
  for (let k = 0; k < 10; k++) setTimeout(() => note(3 + ((k * 0.7) | 0)), 300 + k * 260);
}
