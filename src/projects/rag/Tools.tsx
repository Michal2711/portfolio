import { useState } from 'preact/hooks';
import { CodeView } from '../../components/CodeView';
import { Segmented } from '../../components/Segmented';
import { useCanvas } from '../../lib/useCanvas';
import { pageOf, questions, toolPicks } from './library';
import { arrange, drawStack } from './stack';

const COLUMNS = 7;
const TOP = 44;

interface Tool {
  name: string;
  file: string;
  question: string;
  text: string;
  code: string[];
  active: number[];
  /** Null when the tool reads only the names of the papers. */
  picks: readonly number[] | null;
}

const TOOLS: Tool[] = [
  {
    name: 'Szukanie', file: 'app/agent.py', question: '„Na jakich zbiorach uczą się modele Symbotunes?”',
    text: 'Osiem fragmentów, każdy z nazwą źródła, żeby model mógł je zacytować. Filtr pozwala szukać tylko w jednej publikacji.',
    code: [
      'filter_metadata = source_metadata_filter(source_filter) if source_filter else None',
      'retriever = get_retriever(filter_metadata=filter_metadata)',
      'docs = retriever.invoke(query)',
    ],
    active: [2], picks: questions[1].picks,
  },
  {
    name: 'Porównanie', file: 'app/tools.py', question: '„Porównaj zbiory danych w obu publikacjach”',
    text: 'Dzieli znalezione fragmenty między publikacje i bierze najwyżej dwa z każdej, żeby żadna nie zagłuszyła drugiej.',
    code: [
      'for chunk in chunks:',
      '    source = chunk.metadata.get("source", "unknown").split("/")[-1]',
      '    by_source.setdefault(source, []).append(chunk.page_content)',
      'result = ""',
      'for source, contents in by_source.items():',
      '    result += f"\\n--- {source} ---\\n" + "\\n".join(contents[:2])',
    ],
    active: [5], picks: toolPicks.compare,
  },
  {
    name: 'Streszczenie', file: 'app/tools.py', question: '„Streść publikację Symbotunes”',
    text: 'Szuka wstępu i wniosków, ale tylko w jednej publikacji. Resztę streszcza model.',
    code: [
      'filter_meta = source_metadata_filter(document_name)',
      'retriever = get_retriever(filter_metadata=filter_meta)',
      'chunks = retriever.invoke("summary overview introduction conclusion")',
    ],
    active: [0, 1], picks: toolPicks.summarize,
  },
  {
    name: 'Lista', file: 'app/tools.py', question: '„Jakie dokumenty są dostępne?”',
    text: 'Czyta same metadane. Do modelu trafiają tylko nazwy plików, bez treści.',
    code: [
      'data = vectorstore.get()',
      'sources = list(set(',
      '    m.get("source", "unknown")',
      '    for m in (data.get("metadatas") or [])',
      '))',
    ],
    active: [1, 2, 3, 4], picks: null,
  },
];

/** What each tool of the agent takes from the papers. */
export default function Tools() {
  const [index, setIndex] = useState(0);
  const { question, text, file, code, active, picks } = TOOLS[index];
  const { ref } = useCanvas({
    draw: (c, width, height) => drawStack(c, arrange(width, height, COLUMNS, TOP), {
      light: new Float32Array(pageOf.length).fill(picks ? 0.06 : 0.32),
      picks: new Map(picks?.map((chunk) => [chunk, 1])),
      isOutlined: !picks,
    }),
  }, [index]);
  return (
    <div class="panel rag-tools">
      <div class="panel-bar">
        <Segmented label="Narzędzie" value={index} onChange={setIndex} options={TOOLS.map(({ name }, value) => ({ value, text: name }))} />
      </div>
      <div class="split">
        <div class="split-code">
          <div class="rag-tool"><h3>{question}</h3><p>{text}</p></div>
          <div class="mono file">{file}</div>
          <CodeView lines={code} active={active} />
        </div>
        <div class="split-canvas">
          <canvas ref={ref} role="img" aria-label="Strony obu publikacji z zaznaczonymi miejscami, z których korzysta narzędzie." />
        </div>
      </div>
    </div>
  );
}
