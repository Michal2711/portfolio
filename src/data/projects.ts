import { profile } from './profile';

/**
 * `public` projects are on the page, `agent` ones are only for the career agent,
 * and `hidden` ones are for nobody. New projects should start as `hidden`.
 */
export type Visibility = 'public' | 'agent' | 'hidden';

export interface Project {
  owner: string;
  slug: string;
  title: string;
  /** Short name of the tab in the header. */
  tab: string;
  hint: string;
  keywords: string;
  visibility: Visibility;
  /** Projects without a demo yet are only listed on the home page. */
  hasPage: boolean;
  summary: string;
  repository?: string;
}

const projects: Project[] = [
  {
    owner: profile.id,
    slug: 'szachy',
    title: 'Szachy',
    tab: 'szachy',
    hint: 'minimax, alfa-beta',
    keywords: 'szachy chess minimax alfa-beta alphabeta quiescence python pygame gra algorytmy opengl',
    visibility: 'public',
    hasPage: true,
    summary: 'Przeciwnik, który liczy ruchy naprzód. Możesz z nim zagrać.',
    repository: 'https://github.com/Michal2711/Chess-vs-AI-Player',
  },
  {
    owner: profile.id,
    slug: 'harmonogram',
    title: 'Harmonogram obron',
    tab: 'harmonogram',
    hint: 'q-learning, sarsa',
    keywords: 'harmonogram obron q-learning sarsa uczenie ze wzmocnieniem reinforcement learning python agent',
    visibility: 'public',
    hasPage: true,
    summary: 'Agent uczy się układać plan. Możesz zatrzymać go w każdym kroku.',
    repository: 'https://github.com/Michal2711/Q-learning-schedule-problem',
  },
  {
    owner: profile.id,
    slug: 'deepfake',
    title: 'Deepfake muzyczny',
    tab: 'deepfake',
    hint: 'praca magisterska',
    keywords: 'deepfake muzyka audio dźwięk xai wyjaśnialna ai sonics artifactnet audiolime okluzja spektrogram python pytorch librosa spleeter',
    visibility: 'public',
    hasPage: true,
    summary: 'Usuń z piosenki jeden dowód i sprawdź, czy detektor AI zmieni zdanie.',
    repository: 'https://github.com/Michal2711/Audio-Deepfake-Explainability',
  },
  {
    owner: profile.id,
    slug: 'sample',
    title: 'Generator sampli',
    tab: 'sample',
    hint: 'praca inżynierska',
    keywords: 'sample dźwięk muzyka gan wgan wgan-gp acgan nsynth generowanie audio synteza spektrogram python pytorch onnx pianino',
    visibility: 'public',
    hasPage: true,
    summary: 'Zagraj na sieci neuronowej, która tworzy brzmienia instrumentów.',
    repository: 'https://github.com/Michal2711/MusicSamplesGenerator',
  },
  {
    owner: profile.id,
    slug: 'rag',
    title: 'RAG Music Assistant',
    tab: 'rag',
    hint: 'rag, langgraph',
    keywords: 'rag asystent agent llm langgraph langchain chromadb openai embeddingi wyszukiwanie wektorowe mmr fastapi docker python publikacje symbotunes sonics',
    visibility: 'public',
    hasPage: true,
    summary: 'Zadaj pytanie i zobacz, które strony publikacji na nie odpowiadają.',
    repository: 'https://github.com/Michal2711/music-rag-assistant',
  },
  {
    owner: profile.id,
    slug: 'optymalizatory',
    title: 'Optymalizatory',
    tab: 'optymalizatory',
    hint: 'adopt, adam',
    keywords: '',
    visibility: 'public',
    hasPage: false,
    summary: 'Implementacja metody ADOPT i porównanie z Adam, AdamW, SGD i RMSProp.',
  },
];

const visible = projects.filter((project) => project.visibility === 'public');

export const liveProjects = visible.filter((project) => project.hasPage);
export const upcomingProjects = visible.filter((project) => !project.hasPage);
export const projectPath = (project: Project): string => `/projekty/${project.slug}.html`;

export function getProject(slug: string): Project {
  const project = liveProjects.find((candidate) => candidate.slug === slug);
  if (!project) throw new Error(`No public project "${slug}"`);
  return project;
}
