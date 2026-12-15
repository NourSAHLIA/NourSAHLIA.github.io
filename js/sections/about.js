import { $ } from '../utils.js';
import { card, L } from '../ui/templates.js';

export function initAbout() {
  $('#c-about').innerHTML =
    card(
      'About me',
      '',
      '<p>Computer Science Engineering student at ISAMM, specialising in Digital Imaging &amp; Virtual Reality (INRev — VR/AR/XR/MR). I pair immersive XR engineering with AI — LLMs, RAG and computer vision — and love turning bold ideas into worlds you can step into. Curious, rigorous and creative.</p>',
    ) +
    card(
      'Journey',
      '',
      L([
        'Engineering Degree, ISAMM — INRev · 2024–now',
        'B.Sc. Computer Science &amp; Multimedia · 2024',
        'XR/VR Engineering Intern, ATUTAX · Jun–Sep 2026',
        'Software Dev Intern, ASQII HealthTech · 2025',
        'Software Dev Intern (PFE), UTIC Group · 2024',
      ]),
    );
}
