import { useEffect, useRef, useState } from 'preact/hooks';
import { Segmented } from '../../components/Segmented';
import { GOLD, TEXT } from '../../lib/colors';
import { polygon, polyline } from '../../lib/iso';
import { useCanvas } from '../../lib/useCanvas';
import { AI, AI_TEXT, HUMAN, INK, MUTED } from './colors';
import { DetectorBar } from './Player';
import {
  ARTIFACTNET, bandName, type Change, compare, DETECTORS, isAi, percent, SONGS, SONGS_PER_SOURCE, SONICS, SOURCES, STEMS, summarize, titles, VARIANTS,
} from './results';
import { write } from './text';

type Kind = 'stem' | 'window' | 'band' | 'variant';
const KINDS: readonly { value: Kind; text: string }[] = [
  { value: 'stem', text: 'Ścieżka' }, { value: 'window', text: 'Najważniejsze okno' },
  { value: 'band', text: 'Pasmo' }, { value: 'variant', text: 'Obróbka pliku' },
];
const EMPTY = '#4a4254';
const NARROW = 700;
const HEADER = 42;
const FLIPS_PER_SECOND = 2.6;

interface Side {
  x: number;
  y: number;
  tileWidth: number;
  tileHeight: number;
}

/** Tiles before and after the change, side by side or one under the other. */
function layout(width: number, height: number): [Side, Side] {
  const isNarrow = width < NARROW;
  const [left, gap] = isNarrow ? [78, 24] : [128, 76];
  const sideWidth = isNarrow ? width - left : (width - left - gap) / 2;
  const sideHeight = isNarrow ? (height - gap) / 2 : height;
  const size = { tileWidth: sideWidth / SONGS_PER_SOURCE, tileHeight: (sideHeight - HEADER) / SOURCES.length };
  return [
    { x: left, y: 0, ...size },
    isNarrow ? { x: left, y: sideHeight + gap, ...size } : { x: left + sideWidth + gap, y: 0, ...size },
  ];
}

interface Props {
  detector: number;
  onDetector: (detector: number) => void;
  onSong: (song: number) => void;
}

/** The same change made in all songs. */
export function Grid({ detector, onDetector, onSong }: Props) {
  const [wantedKind, setKind] = useState<Kind>('band');
  const [indexes, setIndexes] = useState<{ stem: number; band: number | null; variant: number }>({ stem: 1, band: null, variant: 2 });
  const [hovered, setHovered] = useState(-1);
  const turned = useRef(new Float32Array(SONGS).fill(1));
  const isFirst = useRef(true);
  const { bands, name } = DETECTORS[detector];
  const kinds = KINDS.filter(({ value }) => detector === SONICS || value === 'band' || value === 'variant');
  const kind = kinds.some(({ value }) => value === wantedKind) ? wantedKind : 'band';
  // Each detector starts from the band that it reacts to.
  const band = Math.min(indexes.band ?? (detector === SONICS ? 1 : 0), bands.length - 1);
  const change: Change = kind === 'window' ? { kind } : { kind, index: kind === 'band' ? band : indexes[kind] };
  const index = 'index' in change ? change.index : -1;
  const pairs = titles.map((_, song) => compare(detector, song, change));
  const { measured, aiBefore, aiAfter, changed } = summarize(detector, change);

  useEffect(() => {
    if (isFirst.current) isFirst.current = false;
    else turned.current.forEach((_, song) => { turned.current[song] = -(song % SONGS_PER_SOURCE) * 0.06; });
  }, [detector, kind, index]);

  const { ref, locate } = useCanvas({
    animate: (seconds, isStill) => {
      let hasChanged = false;
      turned.current.forEach((value, song) => {
        if (value >= 1) return;
        turned.current[song] = isStill ? 1 : Math.min(1, value + seconds * FLIPS_PER_SECOND);
        hasChanged = true;
      });
      return hasChanged;
    },
    draw: (c, width, height) => {
      const isNarrow = width < NARROW;
      const sides = layout(width, height);
      sides.forEach(({ x, y, tileWidth, tileHeight }, side) => {
        const isAfter = side === 1;
        write(c, isAfter ? 'Po zmianie' : 'Przed zmianą', x + 2, y + 14, { size: isNarrow ? 14 : 18, color: TEXT, weight: 700 });
        write(c, `${isAfter ? aiAfter : aiBefore} z ${measured} jako AI`, x + tileWidth * SONGS_PER_SOURCE - 2, y + 14,
          { size: isNarrow ? 13 : 16, color: AI_TEXT, align: 'right' });
        if (!isAfter || isNarrow) {
          SOURCES.forEach((source, row) =>
            write(c, source, 0, y + HEADER + tileHeight * (row + 0.5), { size: isNarrow ? 13 : 17, color: TEXT }));
        }
        pairs.forEach((pair, song) => {
          const left = x + (song % SONGS_PER_SOURCE) * tileWidth + 2;
          const top = y + HEADER + Math.floor(song / SONGS_PER_SOURCE) * tileHeight + 2;
          const [w, h] = [tileWidth - 4, tileHeight - 4];
          if (!pair) {
            c.strokeStyle = EMPTY;
            c.lineWidth = 1;
            c.strokeRect(left + 0.5, top + 0.5, w - 1, h - 1);
            polyline(c, EMPTY, 1, [left + 4, top + h - 4, left + w - 4, top + 4]);
            return;
          }
          const hasFlipped = isAi(pair[0]) !== isAi(pair[1]);
          const isFaded = isAfter && !hasFlipped;
          const turn = isAfter && hasFlipped ? turned.current[song] : 1;
          const score = pair[turn < 0.5 ? 0 : side];
          const share = Math.max(0.04, Math.min(1, Math.abs(turn * 2 - 1)));
          c.globalAlpha = isFaded ? 0.3 : 1;
          c.fillStyle = isAi(score) ? AI : HUMAN;
          c.beginPath();
          c.roundRect(left, top + (h * (1 - share)) / 2, w, h * share, 4);
          c.fill();
          c.globalAlpha = 1;
          if (isAfter && hasFlipped) {
            c.strokeStyle = GOLD;
            c.lineWidth = 3;
            c.stroke();
          }
          if (!isNarrow && turn > 0.9) {
            write(c, String(Math.round(score * 100)), left + w / 2, top + h / 2 + 1,
              { size: 13, color: isFaded ? MUTED : INK, align: 'center', isMono: true });
          }
          if (song === hovered) {
            c.beginPath();
            c.roundRect(left - 1, top - 1, w + 2, h + 2, 5);
            c.strokeStyle = TEXT;
            c.lineWidth = 2;
            c.stroke();
          }
        });
      });
      if (isNarrow) return;
      const x = sides[1].x - 38;
      const y = HEADER + sides[0].tileHeight * 2.5;
      polyline(c, TEXT, 3, [x - 18, y, x + 12, y]);
      polygon(c, TEXT, [x + 8, y - 9, x + 20, y, x + 8, y + 9]);
    },
  }, [detector, kind, index, hovered]);

  const find = (event: MouseEvent): number => {
    const [x, y] = locate(event);
    for (const side of layout(ref.current!.clientWidth, ref.current!.clientHeight)) {
      const column = Math.floor((x - side.x) / side.tileWidth);
      const row = Math.floor((y - side.y - HEADER) / side.tileHeight);
      if (column >= 0 && column < SONGS_PER_SOURCE && row >= 0 && row < SOURCES.length) return row * SONGS_PER_SOURCE + column;
    }
    return -1;
  };

  const options = {
    stem: STEMS.map((stem) => stem.name as string), window: [],
    band: bands.map(bandName), variant: VARIANTS.map((variant) => variant.name as string),
  }[kind].map((text, value) => ({ value, text }));
  const action = {
    stem: `Usuwam ${STEMS[kind === 'stem' ? index : 0].removed} z każdej piosenki`,
    window: 'W każdej piosence zasłaniam jej najważniejsze 4 sekundy w jednym paśmie',
    band: `W każdej piosence ściszam ${bandName(bands[kind === 'band' ? index : 0])} do 25%`,
    variant: `${VARIANTS[kind === 'variant' ? index : 0].action} w każdej piosence`,
  }[kind];
  const hoveredPair = pairs[hovered];
  const best = [SONICS, ARTIFACTNET].map((item) => summarize(item, { kind: 'strongest-band' }));

  return (
    <div class="panel deepfake">
      <DetectorBar detector={detector} onDetector={onDetector} />
      <div class="deepfake-bar is-plain">
        <strong>Co zmieniam</strong>
        <Segmented label="Co zmieniam" options={kinds} value={kind} onChange={setKind} />
        {options.length > 0 && (
          <Segmented label="Szczegóły zmiany" options={options} value={index} onChange={(value) => setIndexes({ ...indexes, [kind]: value })} />
        )}
      </div>
      <div class="grid-result">
        <p aria-live="polite">{action}. {name} {changed ? `zmienia zdanie w ${changed} z ${measured}` : `nie zmienia zdania w żadnym z ${measured}`} nagrań.</p>
        <ul class="grid-legend">
          <li><i style={{ background: AI }} />detektor słyszy AI</li>
          <li><i style={{ background: HUMAN }} />detektor słyszy człowieka</li>
          <li class="note">{kind === 'stem' ? 'szacunek AudioLIME' : 'zmierzone na modelu'}</li>
        </ul>
      </div>
      <canvas
        ref={ref}
        class="grid-tiles"
        role="img"
        aria-label={`Siatka 50 nagrań przed zmianą i po niej. Jako AI: przed ${aiBefore}, po ${aiAfter} z ${measured}.`}
        onPointerMove={(event) => setHovered(find(event))}
        onPointerLeave={() => setHovered(-1)}
        onClick={(event) => {
          const song = find(event);
          if (song >= 0) onSong(song);
        }}
      />
      <p class="mono grid-tip">
        {hovered < 0 ? 'Wskaż kafelek, żeby zobaczyć tytuł. Kliknij, żeby wczytać piosenkę wyżej.'
          : `${titles[hovered]}: ${hoveredPair ? `${percent(hoveredPair[0])} → ${percent(hoveredPair[1])}` : 'brak poprawnego pomiaru'}`}
      </p>
      <p class="panel-note note">
        Liczba na kafelku to szansa na AI w procentach. Od 50% detektor uznaje piosenkę za AI. Gdy dobieram pasmo osobno do każdej
        piosenki, SONICS zmienia zdanie w {best[0].changed} z {best[0].measured}, a ArtifactNet w {best[1].changed} z {best[1].measured}.
        Przekreślony kafelek to brak poprawnego pomiaru.
      </p>
    </div>
  );
}
