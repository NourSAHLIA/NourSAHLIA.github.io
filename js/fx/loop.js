import { X } from './canvas.js';
import { state } from '../state.js';
import { drawParticles } from './particles.js';
import { drawIntro } from './intro.js';
import { drawHologram } from './hologram.js';
import { drawDna } from './dna.js';
import { drawRose } from './rose.js';
import { drawPointerFx } from './pointer-fx.js';
import { updateEyes } from '../ui/avatar.js';

// One animation frame: background → intro → hologram → DNA → rose → pointer effects → avatar eyes.
// The next frame is scheduled first and every step is isolated, so an error in one effect
// is logged once and can never freeze the rest of the page.
export function startLoop() {
  const failed = new Set();
  const run = (fn, arg) => {
    try {
      fn(arg);
    } catch (e) {
      if (!failed.has(fn)) {
        failed.add(fn);
        console.error(`[${fn.name}]`, e);
      }
    }
  };
  function frame(ts) {
    requestAnimationFrame(frame);
    const now = performance.now();
    state.sy = scrollY;
    state.hue += (state.th - state.hue) * 0.04;
    X.clearRect(0, 0, state.W, state.H);
    X.globalCompositeOperation = 'lighter';
    run(drawParticles, now);
    run(drawIntro, now);
    run(drawHologram, now);
    run(drawDna);
    run(drawRose, ts);
    run(drawPointerFx, now);
    X.globalAlpha = 1;
    X.globalCompositeOperation = 'source-over';
    run(updateEyes);
  }
  requestAnimationFrame(frame);
}
