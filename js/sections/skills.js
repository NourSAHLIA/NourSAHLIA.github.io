import { $ } from '../utils.js';
import { card, C } from '../ui/templates.js';

export function initSkills() {
  $('#c-sk').innerHTML = [
    [
      'XR / VR / AR Engineering',
      [
        'Unity',
        'C#',
        'Meta XR SDK',
        'Meta XR Interaction SDK',
        'Meta Quest',
        'Meta XR Simulator',
        'Blender',
      ],
    ],
    [
      'Web &amp; Mobile',
      [
        'React',
        'React Native',
        'Node.js',
        'Express.js',
        'Flutter',
        'Android',
        'Python',
        'Java',
        'JavaScript',
      ],
    ],
    ['AI &amp; Intelligent Systems', ['LLM', 'RAG', 'ChromaDB', 'Ollama', 'Computer Vision']],
    ['Databases', ['Firebase', 'MongoDB', 'MySQL', 'SQLite']],
    ['Tools &amp; Methods', ['Git/GitHub', 'Figma', 'Scrum/Agile']],
  ]
    .map((x) => card(x[0], '', C(x[1])))
    .join('');
}
