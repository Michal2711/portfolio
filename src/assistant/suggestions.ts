interface Suggestion {
  text: string;
  repo: string;
  /** On the page of this project the question comes first. */
  slug?: string;
}

const COUNT = 3;

const SUGGESTIONS: readonly Suggestion[] = [
  { text: 'Jak budowałeś sieci neuronowe?', repo: 'MusicSamplesGenerator', slug: 'sample' },
  { text: 'Jak działa przeciwnik w szachach?', repo: 'Chess-vs-AI-Player', slug: 'szachy' },
  { text: 'Jak zbudowałeś system RAG?', repo: 'music-rag-assistant', slug: 'rag' },
  { text: 'Jak agent uczy się układać harmonogram?', repo: 'Q-learning-schedule-problem', slug: 'harmonogram' },
  { text: 'Jak wyjaśniałeś decyzje detektora muzyki z AI?', repo: 'Audio-Deepfake-Explainability', slug: 'deepfake' },
  { text: 'Jak porównywałeś optymalizatory?', repo: 'ZZSN-optimizers' },
  { text: 'Czy piszesz testy?', repo: 'Chess-vs-AI-Player' },
];

/** Questions about the open page first, only about code that the assistant knows. */
export function suggest(path: string, repositories: readonly string[], asked: readonly string[]): string[] {
  const isHere = ({ slug }: Suggestion): boolean => !!slug && path.includes(`/${slug}`);
  return SUGGESTIONS
    .filter(({ text, repo }) => repositories.includes(repo) && !asked.includes(text))
    .sort((a, b) => Number(isHere(b)) - Number(isHere(a)))
    .slice(0, COUNT)
    .map(({ text }) => text);
}
