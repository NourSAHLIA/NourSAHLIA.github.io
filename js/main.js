import { renderTechOrbit } from './ui/tech-orbit.js';
import { initAbout } from './sections/about.js';
import { initExpertise } from './sections/expertise.js';
import { renderMarquee } from './ui/marquee.js';
import { initSkills } from './sections/skills.js';
import { initProjects } from './sections/projects.js';
import { initCommunity } from './sections/community.js';
import { initReveal } from './ui/reveal.js';
import { initNav } from './ui/nav.js';
import { initCanvas } from './fx/canvas.js';
import { initParticles } from './fx/particles.js';
import { initRose } from './fx/rose.js';
import { initIntro } from './fx/intro.js';
import { startLoop } from './fx/loop.js';
import { initBlink } from './ui/avatar.js';
import { initScrollSpy } from './ui/scroll-spy.js';
import { initSound } from './audio.js';
import { initPointer } from './fx/pointer-fx.js';

// 1. Content
renderTechOrbit();
initAbout();
initExpertise();
renderMarquee();
initSkills();
initProjects();
initCommunity();
// 2. UI behaviour (needs the cards above to exist)
initReveal();
initNav();
// 3. Canvas world
initCanvas();
initParticles();
initRose();
initIntro();
startLoop();
initBlink();
initScrollSpy();
// 4. Input
initSound();
initPointer();
