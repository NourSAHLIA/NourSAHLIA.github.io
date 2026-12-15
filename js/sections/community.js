import { $ } from '../utils.js';
import { card, L } from '../ui/templates.js';

export function initCommunity() {
  $('#c-com').innerHTML =
    card(
      'Orenda Junior Enterprise',
      '2021 – today',
      L([
        'Alumni Structure Member · 2023–now — workshops, mentoring, moderated assemblies',
        'Senior Member · 2022–23 — led a team of 5 (Agile)',
        'Junior Consultant · 2021–22 — software and web solutions, QA',
      ]),
    ) +
    card(
      'Events &amp; hackathons',
      '',
      L([
        'Volunteer — AfricArena Tunis AI &amp; Deep Tech Summit',
        'Organiser — Launch the Impact Hackathon 2.0, ISAMM Business Forum',
        'Participant — Hack the Workplace, AI Ethics webinar',
        'CCNA certified',
      ]),
    ) +
    card(
      'Languages',
      '',
      L(['Arabic — native', 'English — advanced', 'French — professional', 'German — elementary']),
    ) +
    card(
      'Interests',
      '',
      L([
        'Immersive experiences, VR and AR',
        'Artistic creation and visual expression',
        'Physical training and well-being',
      ]),
    );
}
