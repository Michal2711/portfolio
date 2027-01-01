import { useState } from 'preact/hooks';
import { questions } from './library';
import { Picking } from './Picking';
import { Search } from './Search';

const FIRST_QUESTION = 2;

/** The search and its explanation, which share the question. */
export default function Explorer() {
  const [index, setIndex] = useState(FIRST_QUESTION);
  return (
    <>
      <div class="wrap">
        <Search index={index} onIndex={setIndex} />
        <p class="note rag-note">Wyszukiwanie liczy lokalny model all-MiniLM-L6-v2, jeden z dwóch trybów projektu. Tu szuka w obu publikacjach naraz, a agent może też zawęzić wybór do jednej. Odpowiedzi pochodzą z zapisanego testu z gpt-4o-mini i embeddingami OpenAI, więc mogły powstać z innych fragmentów. Żółte słowa to te, których test szukał w odpowiedzi.</p>
        <p class="note rag-note">Podobieństwo mówi, czy fragment jest na ten sam temat, a nie czy zawiera odpowiedź. Dlatego najwyżej bywa ogólny akapit, a konkrety są niżej. Model dostaje wszystkie osiem fragmentów.</p>
      </div>
      <section class="wrap section">
        <div class="section-head">
          <h2>Trafne, ale nie osiem razy to samo</h2>
          <p>Metoda MMR wybiera po jednym fragmencie. Słupek w górę to podobieństwo do pytania, a w dół do fragmentów, które już ma. Przesuń suwak i zobacz, co się zmieni.</p>
        </div>
        <Picking key={index} question={questions[index]} />
        <p class="note">Projekt używa λ = 0,5, wartości domyślnej w LangChain. W tym teście λ = 0,9 trafia w lepsze miejsca: wszystkie 48 fragmentów z sześciu pytań pochodzi z właściwej publikacji zamiast 39. Pomiar w trybie lokalnym, bez zawężania do jednej publikacji.</p>
      </section>
    </>
  );
}
