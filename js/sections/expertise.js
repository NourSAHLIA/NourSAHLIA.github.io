import { $ } from '../utils.js';
import { card, L } from '../ui/templates.js';

export function initExpertise() {
  $('#c-exp').innerHTML = [
    [
      'XR &amp; Immersive',
      'Designing worlds people step into.',
      [
        'VR prototypes with Unity and Meta Quest',
        'Meta XR SDK and Interaction SDK',
        '3D assets and environments in Blender',
        'Interactive 3D on the web with Three.js',
        'Storytelling-led immersive design',
      ],
    ],
    [
      'AI &amp; Intelligent Systems',
      'Models and pipelines that make products smarter.',
      [
        'LLM-powered agentic applications',
        'RAG with ChromaDB and Sentence Transformers',
        'Local LLM workflows with Ollama',
        'Computer vision',
      ],
    ],
    [
      'Web &amp; Mobile Engineering',
      'Apps people use every day.',
      [
        'React Native and Flutter (Flutter → React Native migration)',
        'React, Node.js and Express.js',
        'Firebase, MongoDB, MySQL, SQLite',
        'Design patterns, SOLID and clean architecture',
      ],
    ],
    [
      'Leadership &amp; Delivery',
      'Teams, communities and Agile projects.',
      [
        'Led a team of 5 on Agile projects',
        'Moderated general assemblies',
        'Organised hackathons and career events',
        'Ran WordPress workshops and mentoring',
      ],
    ],
  ]
    .map((x) => card(x[0], x[1], L(x[2])))
    .join('');
}
