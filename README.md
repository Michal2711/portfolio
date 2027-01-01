# Portfolio

Strona z działającymi demami projektów. Teraz są cztery: szachy, harmonogram obron,
deepfake muzyczny i generator sampli.

## Uruchomienie

Potrzebny jest Node.js 22.23.4 lub nowszy.

```bash
npm install
npm run dev      # http://localhost:4321
npm test         # zgodność z kodem w Pythonie
npm run build    # gotowa strona w dist/
```

`dist/` to zwykłe pliki statyczne, więc strona zadziała na dowolnym hostingu.
Jeśli ma leżeć w podfolderze, uruchom po budowaniu `node tools/portable.mjs`
i użyj `dist-portable/`.

## Serwer

Strona działa w kontenerze na porcie 8090, dostępnym tylko z samego serwera.
Ruch z internetu i HTTPS obsługuje Caddy z projektu Duomi. Jego ustawienia dla
portfolio to `deploy/portfolio.caddy`, skopiowane do `/opt/Duomi/docker/sites/`.

Serwer co minutę sprawdza gałąź `main` i sam publikuje nowe commity. Jeśli testy
albo budowanie się nie udadzą, zostaje poprzednia wersja strony.

```bash
sh /opt/portfolio/deploy/install-updates.sh    # włączenie, raz
journalctl -u portfolio-update -n 50           # ostatnie publikacje i błędy
cd /opt/portfolio && docker compose up -d --build    # ponowienie po błędzie
```

## Gdzie co jest

| Miejsce | Zawartość |
| --- | --- |
| `src/data/profile.ts` | imię, GitHub, e-mail kontaktowy (`null` ukrywa przycisk) |
| `src/data/projects.ts` | lista projektów i ich widoczność |
| `src/pages/` | strona główna i strony projektów |
| `src/projects/chess/` | silnik szachowy, plansze 2D i 3D, przebieg alfa-beta |
| `src/projects/schedule/` | Q-learning, SARSA i wizualizacje |
| `src/projects/deepfake/` | wyniki pracy magisterskiej, spektrogramy 50 piosenek i odsłuch |
| `src/projects/samples/` | sieć z pracy inżynierskiej w ONNX, pianino i zamiana obrazu na dźwięk |
| `src/projects/rag/` | asystent RAG: wyszukiwanie w publikacjach, cięcie tekstu i ocena odpowiedzi |
| `src/assistant/` | okno rozmowy z asystentem |
| `src/styles/global.css` | kolory i wygląd |
| `tools/` | skrypty, które przygotowują dane z repozytoriów projektów |

## Asystent

Okno „Zapytaj mnie” korzysta z osobnej usługi, której kod jest prywatny. Caddy
przekazuje jej adresy `/asystent/*`. Gdy usługa nie działa, przycisku nie ma,
a reszta strony działa normalnie. Podczas `npm run dev` wystarczy uruchomić ją
na tym samym komputerze, na porcie 8200.

## Nowy projekt

1. Dodaj wpis w `src/data/projects.ts`. Widoczność: `public` (na stronie),
   `agent` (tylko dla agenta ofert) albo `hidden`.
2. Utwórz `src/pages/projekty/<slug>.astro` i ustaw `hasPage: true`.
   Bez strony projekt jest tylko na liście „W przygotowaniu”.

## Zgodność z Pythonem

Dema to algorytmy z repozytoriów przepisane na TypeScript. Pliki
`tests/*.fixtures.json` zawierają wyniki zapisane z wersji w Pythonie, a testy
sprawdzają, że strona liczy to samo. Po zmianie algorytmu w Pythonie odśwież je:

```bash
python tools/chess_fixtures.py ŚCIEŻKA/Chess-vs-AI-Player
python tools/schedule_data.py ŚCIEŻKA/Q-learning-schedule-problem
```

## Deepfake muzyczny

Ta strona nie uruchamia detektorów, tylko pokazuje zapisane wyniki z pracy
magisterskiej (`src/projects/deepfake/data.json`). Testy sprawdzają liczby, które
cytuje strona.

W `audio/` leżą tylko dwie piosenki z płatnego planu Suno. Pozostałych nie wolno
publikować, dlatego strona pokazuje je bez odsłuchu, a test pilnuje, żeby nie
trafiły tam przez pomyłkę.

## Generator sampli

Tu w przeglądarce działa prawdziwa sieć z repozytorium MusicSamplesGenerator, bez
przepisywania. Po kolejnym treningu odśwież pliki i przepisz `result.json` z Kaggle
do `src/projects/samples/results.json`:

```bash
pip install torch numpy onnx librosa pillow
python tools/samples_model.py ŚCIEŻKA/MusicSamplesGenerator
```

Skrypt sprawdza też, które klawisze stroją. Pozostałe strona przygasza.

## RAG Music Assistant

Strona nie pyta modelu językowego. Pokazuje sześć pytań z testów projektu, ich zapisane
odpowiedzi i fragmenty wybrane przez jego wyszukiwarkę w trybie lokalnym. Wybór MMR
i cięcie tekstu liczą się w przeglądarce, a testy porównują je z LangChain.

```bash
pip install pymupdf
EMBEDDING_MODEL=huggingface python tools/rag_data.py ŚCIEŻKA/music-rag-assistant
```

Skrypt potrzebuje pakietów z tamtego projektu i zbudowanej w tym trybie bazy.

## Przed publikacją

Strona prosi wyszukiwarki, żeby jej nie pokazywały. Gdy ma być publiczna, usuń
`noindex` z `src/layouts/Base.astro`.
