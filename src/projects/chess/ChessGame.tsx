import { useCallback, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Segmented } from '../../components/Segmented';
import { decimal, integer } from '../../lib/format';
import { Board2D } from './Board2D';
import Board3DView from './Board3DView';
import { type Kind, KING, type Move } from './engine/board';
import { Game, moveName } from './engine/game';
import type { Algorithm, Analysis, RootMove } from './engine/search';
import { pieceImage, pieceName } from './pieces';
import { PLAY_POSE, type Scene, SEARCH_POSE } from './scene';
import { formatScore } from './score';
import { Thinker } from './Thinker';
import { usePlayback } from './usePlayback';

type View = '2d' | '3d' | 'search';
type Opponent = 'computer' | 'person';

const MINIMAX_DEPTH = 3; // deeper minimax takes too long
const REPLY_DELAY = 480;

interface Report {
  analysis: Analysis;
  names: string[];
}

const wait = (milliseconds: number): Promise<void> => new Promise((resolve) => { setTimeout(resolve, milliseconds); });

export default function ChessGame() {
  const game = useRef(new Game());
  const thinker = useRef<Thinker | null>(null);
  const turnId = useRef(0); // changes whenever a running search is out of date
  const [version, setVersion] = useState(0);
  const [selected, setSelected] = useState(-1);
  const [view, setView] = useState<View>('3d');
  const [has3D, setHas3D] = useState(true);
  const [opponent, setOpponent] = useState<Opponent>('computer');
  const [algorithm, setAlgorithm] = useState<Algorithm>('alphabeta');
  const [depth, setDepth] = useState(3);
  const [isThinking, setIsThinking] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [replay, setReplay] = useState<readonly RootMove[] | null>(null);
  const [speed, setSpeed] = useState(1);
  const [isPaused, setIsPaused] = useState(false);
  const [promotion, setPromotion] = useState<Move[]>([]);
  const [homeKey, setHomeKey] = useState(0);
  const answer = useRef<RootMove | null>(null);
  const viewNow = useRef(view);
  viewNow.current = view;

  const refresh = useCallback(() => {
    setSelected(-1);
    setPromotion([]);
    setVersion((value) => value + 1);
  }, []);

  /** Plays the move that the computer has found. */
  const reply = useCallback(() => {
    const found = answer.current?.move;
    answer.current = null;
    if (!found) return;
    const move = game.current.legal.find((m) => m.from === found.from && m.to === found.to && m.promotion === found.promotion);
    if (move) game.current.play(move);
    setIsThinking(false);
    refresh();
  }, [refresh]);

  const playback = usePlayback(replay, speed, isPaused, reply);

  const think = useCallback(async () => {
    const id = ++turnId.current;
    const { board, turn } = game.current;
    setIsThinking(true);
    setHasFailed(false);
    setIsPaused(false);
    setReplay(null);
    thinker.current ??= new Thinker();
    try {
      const [analysis] = await Promise.all([thinker.current.analyse(board, turn, depth, algorithm), wait(REPLY_DELAY)]);
      if (id !== turnId.current) return;
      setReport({ analysis, names: analysis.rootMoves.map(({ move }) => moveName(board, move)) });
      answer.current = analysis.best;
      if (viewNow.current === 'search') setReplay(analysis.rootMoves);
      else reply();
    } catch {
      if (id !== turnId.current) return;
      setIsThinking(false);
      setHasFailed(true);
    }
  }, [algorithm, depth, reply]);

  const stop = useCallback(() => {
    turnId.current++;
    thinker.current?.cancel();
    answer.current = null;
    setReplay(null);
    setIsThinking(false);
  }, []);

  useEffect(() => () => thinker.current?.dispose(), []);

  // The columns belong to the algorithm view, so the other views do not wait for them.
  useEffect(() => {
    if (view === 'search') return;
    setReplay(null);
    reply();
  }, [view, reply]);

  const play = (move: Move): void => {
    game.current.play(move);
    setReplay(null);
    refresh();
    if (opponent === 'computer' && !game.current.isOver) void think();
  };

  const tap = (squares: number[]): void => {
    const { board, legal, turn } = game.current;
    if (isThinking || !squares.length) return;
    for (const square of squares) {
      const moves = legal.filter((move) => move.from === selected && move.to === square);
      if (moves.length > 1) return setPromotion(moves);
      if (moves.length) return play(moves[0]);
    }
    const own = squares.find((square) => board.squares[square] * turn > 0);
    setSelected(own === undefined || own === selected ? -1 : own);
  };

  const undo = (): void => {
    stop();
    const { history } = game.current;
    // Against the computer the visitor always gets back to an own move.
    const count = opponent === 'computer' && game.current.turn === 1 ? 2 : 1;
    for (let i = 0; i < count && history.length; i++) game.current.undo();
    setReport(null);
    refresh();
  };

  const restart = (): void => {
    stop();
    game.current = new Game();
    setReport(null);
    refresh();
  };

  const changeOpponent = (next: Opponent): void => {
    setOpponent(next);
    if (next === 'person') {
      stop();
      refresh();
    } else if (game.current.turn === -1 && !game.current.isOver) void think();
  };

  const changeAlgorithm = (next: Algorithm): void => {
    setAlgorithm(next);
    if (next === 'minimax') setDepth(Math.min(depth, MINIMAX_DEPTH));
  };

  const { isOver, isCheck, turn, history, legal, board } = game.current;
  const scene = useMemo((): Scene => ({
    squares: Int8Array.from(board.squares),
    lastMove: game.current.lastMove,
    selected,
    targets: new Map(legal.filter((move) => move.from === selected).map((move) => [move.to, move.captured !== 0])),
    check: isCheck ? board.squares.indexOf(KING * turn) : -1,
  }), [version, selected]);

  const isSearchView = view === 'search';
  const last = history.at(-1)?.name;
  const title = isOver
    ? isCheck
      ? opponent === 'computer' ? (turn > 0 ? 'Mat, wygrywa komputer' : 'Mat, wygrywasz') : `Mat, wygrywają ${turn > 0 ? 'czerwone' : 'białe'}`
      : 'Pat, remis'
    : isThinking ? 'Komputer liczy'
      : (isCheck ? 'Szach. ' : '') + (opponent === 'computer' ? 'Twój ruch' : turn > 0 ? 'Ruch białych' : 'Ruch czerwonych');
  const lead = hasFailed ? 'Szukanie ruchu się nie udało. Cofnij ruch i spróbuj ponownie.'
    : isSearchView ? 'Im wyższe pole, tym więcej pozycji sprawdził po ruchu na nie.'
      : !last ? 'Kliknij figurę, potem pole.'
        : opponent === 'computer' && turn > 0 ? `Komputer zagrał ${last}.` : `Ostatni ruch: ${last}.`;

  const rows = Array.from({ length: Math.ceil(history.length / 2) }, (_, i) => history.slice(i * 2, i * 2 + 2));
  const moves = useRef<HTMLOListElement>(null);
  useEffect(() => { moves.current?.scrollTo({ top: moves.current.scrollHeight }); }, [version]);

  return (
    <div class="panel game">
      <div class="game-board">
        <div class="game-status" aria-live="polite">
          <h2>{title}</h2>
          <p>{lead}</p>
        </div>
        {view === '2d' ? <Board2D scene={scene} onTap={tap} /> : (
          <Board3DView
            scene={scene}
            label="Szachownica 3D. Z klawiatury zagrasz w widoku 2D."
            heights={isSearchView ? playback.heights : undefined}
            current={isSearchView && replay ? playback.current?.move.to : undefined}
            pose={isSearchView ? SEARCH_POSE : PLAY_POSE}
            homeKey={homeKey}
            onTap={tap}
            onUnavailable={() => { setHas3D(false); setView('2d'); }}
          />
        )}
        {view !== '2d' && (
          <div class="game-hint">
            <span>Przeciągnij, aby obrócić.</span>
            <button type="button" class="link" onClick={() => setHomeKey(homeKey + 1)}>Ustaw widok</button>
          </div>
        )}
        {promotion.length > 0 && (
          <div class="promotion" role="dialog" aria-label="Wybierz figurę">
            <h3>Wybierz figurę</h3>
            <div>
              {promotion.map((move) => {
                const piece = (move.promotion as Kind) * turn;
                return (
                  <button key={move.promotion} type="button" onClick={() => play(move)}>
                    <img src={pieceImage(piece)} alt={pieceName(piece)} />
                  </button>
                );
              })}
            </div>
            <button type="button" class="link" onClick={() => setPromotion([])}>Wróć</button>
          </div>
        )}
      </div>

      <div class="game-side">
        <Segmented
          label="Widok"
          isWide
          value={view}
          onChange={setView}
          options={[
            { value: '2d', text: '2D' },
            { value: '3d', text: '3D', disabled: !has3D },
            { value: 'search', text: 'Algorytm', disabled: !has3D },
          ]}
        />
        {!has3D && <p class="note">Ta przeglądarka nie obsługuje WebGL, dlatego działa tylko widok 2D.</p>}

        <div class="game-settings">
          <Segmented
            label="Przeciwnik"
            isWide
            value={opponent}
            onChange={changeOpponent}
            options={[{ value: 'computer', text: 'Komputer' }, { value: 'person', text: 'Druga osoba' }]}
          />
          {opponent === 'computer' && (
            <>
              <Segmented
                label="Algorytm"
                isWide
                value={algorithm}
                onChange={changeAlgorithm}
                options={[{ value: 'alphabeta', text: 'Alfa-beta' }, { value: 'minimax', text: 'Minimax' }]}
              />
              <div class="setting">
                <span>Ruchy naprzód</span>
                <Segmented
                  label="Ruchy naprzód"
                  value={depth}
                  onChange={setDepth}
                  options={[1, 2, 3, 4].map((value) => ({
                    value, text: String(value), disabled: algorithm === 'minimax' && value > MINIMAX_DEPTH,
                  }))}
                />
              </div>
            </>
          )}
        </div>

        {opponent === 'computer' && (replay ? (
          <SearchProgress moves={replay} names={report?.names ?? []} playback={playback} />
        ) : <SearchReport report={report} />)}

        {isSearchView && opponent === 'computer' && (
          <div class="game-speed">
            <Segmented
              label="Tempo"
              value={speed}
              onChange={setSpeed}
              options={[{ value: 0.5, text: '0,5×' }, { value: 1, text: '1×' }, { value: 2, text: '2×' }]}
            />
            <button type="button" class="button" disabled={!replay} onClick={() => setIsPaused(!isPaused)}>
              {isPaused ? 'Wznów' : 'Pauza'}
            </button>
          </div>
        )}

        <ol class="moves" ref={moves} aria-label="Zapis partii" tabIndex={0}>
          {rows.map((pair, i) => (
            <li key={i}>
              <span>{i + 1}</span>
              {pair.map((played, side) => <b key={side}>{played.name}</b>)}
            </li>
          ))}
        </ol>

        <div class="game-actions">
          <button type="button" class="button" disabled={!history.length} onClick={undo}>Cofnij</button>
          <button type="button" class="button" disabled={!history.length} onClick={restart}>Nowa partia</button>
        </div>
      </div>
    </div>
  );
}

function SearchReport({ report }: { report: Report | null }) {
  if (!report) return <p class="work-empty">Tu zobaczysz, ile pracy kosztował ruch komputera.</p>;
  const { analysis, names } = report;
  const most = Math.max(...analysis.rootMoves.map((move) => move.positions));
  return (
    <div class="work">
      <dl class="stats">
        <div><dt>Pozycje</dt><dd>{integer(analysis.positions)}</dd></div>
        <div><dt>Czas</dt><dd>{decimal(analysis.seconds)} s</dd></div>
        <div><dt>Ocena</dt><dd>{formatScore(analysis.best.score)}</dd></div>
      </dl>
      <div class="work-title">
        <span>Praca nad każdym ruchem</span>
        <span>maks. {integer(most)}</span>
      </div>
      <div class="work-bars" role="img" aria-label={`Najwięcej pozycji kosztował jeden ruch: ${integer(most)}. Wybrany ruch: ${names[analysis.rootMoves.indexOf(analysis.best)]}`}>
        {analysis.rootMoves.map((move, i) => (
          <i
            key={i}
            title={`${names[i]}: ${integer(move.positions)}`}
            class={move === analysis.best ? 'is-best' : undefined}
            style={{ height: `${Math.max(3, (100 * move.positions) / most)}%` }}
          />
        ))}
      </div>
    </div>
  );
}

function SearchProgress({ moves, names, playback }: {
  moves: readonly RootMove[]; names: string[]; playback: ReturnType<typeof usePlayback>;
}) {
  const { shown, positions, best } = playback;
  return (
    <div class="work">
      <div class="work-title">
        <span>{names[Math.max(0, shown - 1)]}</span>
        <span>ruch {shown} z {moves.length}</span>
      </div>
      <progress max={moves.length} value={shown} aria-label="Sprawdzone ruchy" />
      <dl class="stats">
        <div><dt>Pozycje</dt><dd>{integer(positions)}</dd></div>
        <div><dt>Najlepszy dotąd</dt><dd>{best ? names[moves.indexOf(best)] : '…'}</dd></div>
        <div><dt>Ocena</dt><dd>{best ? formatScore(best.score) : '…'}</dd></div>
      </dl>
    </div>
  );
}
