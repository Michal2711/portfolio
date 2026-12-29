import { useEffect, useRef, useState } from 'preact/hooks';
import { GOLD, SOFT, TEXT } from '../../lib/colors';
import { type Ctx, polyline } from '../../lib/iso';
import { useCanvas } from '../../lib/useCanvas';
import { AI, HUMAN, INK, LINE, MUTED } from './colors';
import { frequencyAt, heightOf, loadSound, paint, type Painting, type Region, regionOf, type Sound, WIDTH } from './picture';
import { bandName, clock, DETECTORS, durations, effectOf, type Evidence } from './results';
import { write } from './text';

const TICKS = [100, 500, 1000, 2000, 4000, 8000, 16000];
const GROUND = '#0d0b12';
const WAVE = '#8b6fb8';
const NARROW = 700;

export type View = 'spectrogram' | 'wave';

interface Props {
  detector: number;
  song: number;
  evidence: Evidence;
  isRemoved: boolean;
  view: View;
  label: string;
  /** Current time of the playback in seconds. */
  playhead?: () => number;
  /** A click at a moment, and at a frequency when the picture is a spectrogram. */
  onPick?: (seconds: number, frequency: number | null) => void;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const boxOf = (width: number, height: number): Box => {
  const isNarrow = width < NARROW;
  const x = isNarrow ? 60 : 92;
  return { x, y: 16, width: width - x - (isNarrow ? 14 : 28), height: height - 50 };
};

/** Mean of a column range, brought back to the real loudness. */
function meanOf(values: Float32Array, gain: Float32Array, bar: number, bars: number): number {
  const from = Math.floor((bar / bars) * WIDTH);
  const to = Math.max(from + 1, Math.floor(((bar + 1) / bars) * WIDTH));
  let sum = 0;
  for (let x = from; x < to; x++) sum += values[x] * gain[x];
  return sum / (to - from);
}

/** A song as a spectrogram or a wave, with the evidence marked on it. */
export function SongPicture({ detector, song, evidence, isRemoved, view, label, playhead, onPick }: Props) {
  const [sound, setSound] = useState<Sound | null>(null);
  const [hasFailed, setHasFailed] = useState(false);
  const removal = useRef(isRemoved ? 1 : 0);
  const lastPlayhead = useRef(0);
  const painting = useRef<{ key: string; now: Painting; full: Painting } | null>(null);
  const { bands, top } = DETECTORS[detector];
  const duration = durations[song];
  const region = regionOf(song, top, bands, evidence);
  const soundsLikeAi = (effectOf(detector, song, evidence) ?? 0) >= 0;
  const color = soundsLikeAi ? AI : HUMAN;

  useEffect(() => {
    let isCurrent = true;
    setHasFailed(false);
    loadSound(detector, song).then(
      (loaded) => isCurrent && setSound(loaded),
      () => isCurrent && setHasFailed(true),
    );
    return () => { isCurrent = false; };
  }, [detector, song]);

  const paintings = (loaded: Sound): { now: Painting; full: Painting } => {
    const base = [detector, song, evidence.kind, evidence.index].join();
    const key = `${base},${removal.current}`;
    const last = painting.current;
    if (last?.key === key) return last;
    const full = last?.key.startsWith(`${base},`) ? last.full : paint(null, loaded, evidence, region, soundsLikeAi, 0);
    const now = paint(last?.now.canvas ?? null, loaded, evidence, region, soundsLikeAi, removal.current);
    painting.current = { key, now, full };
    return painting.current;
  };

  const drawWave = (c: Ctx, box: Box, { gain }: Sound, now: Painting, full: Painting): void => {
    const isBand = evidence.kind === 'band';
    const height = isBand ? box.height * 0.6 : box.height;
    const middle = box.y + height / 2;
    const bars = Math.round(box.width / 4);
    const step = box.width / bars;
    const every = Array.from({ length: bars }, (_, bar) => bar);
    const bar = (index: number, y: number, half: number, fill: string): void => {
      c.fillStyle = fill;
      c.fillRect(box.x + (index + 0.15) * step, y - half, step * 0.7, half * 2);
    };
    let loudest = 0;
    for (let x = 0; x < WIDTH; x++) loudest = Math.max(loudest, full.total[x] * gain[x]);

    c.fillStyle = GROUND;
    c.fillRect(box.x, box.y, box.width, box.height);
    polyline(c, LINE, 1, [box.x, middle, box.x + box.width, middle]);
    for (const index of every) {
      const power = meanOf(now.total, gain, index, bars);
      const half = Math.max(1.5, Math.sqrt(power / loudest) * (height / 2 - 10));
      bar(index, middle, half, WAVE);
      if (isBand) continue;
      let share = power > 0 ? Math.sqrt(Math.min(1, meanOf(now.marked, gain, index, bars) / power)) : 0;
      if (region) {
        const place = (index + 0.5) / bars;
        share = place >= region.left && place < region.right ? Math.max(share, 0.35) * (1 - removal.current) : 0;
      }
      if (share > 0.01) bar(index, middle, half * share, color);
    }
    if (!isBand) return;

    const lane = box.height - height - 30;
    const laneMiddle = box.y + box.height - lane / 2 - 2;
    const levels = every.map((index) => meanOf(full.marked, gain, index, bars));
    const highest = Math.max(...levels) || 1;
    polyline(c, LINE, 1, [box.x, box.y + height, box.x + box.width, box.y + height]);
    levels.forEach((level, index) =>
      bar(index, laneMiddle, Math.max(1, (Math.sqrt(level / highest) * lane) / 2 * (1 - 0.75 * removal.current)), color));
    const isNarrow = box.width < 560;
    const caption = `Tylko ${bandName(bands[evidence.index])}${isNarrow ? '' : ', powiększone'}${removal.current > 0.5 ? ', po ściszeniu' : ''}`;
    write(c, caption, box.x + 10, box.y + height + 14, { size: isNarrow ? 12 : 15, color: GOLD });
  };

  const drawFrame = (c: Ctx, box: Box, { left, right, low, high }: Region): void => {
    const isWave = view === 'wave';
    if (isWave && evidence.kind === 'band') return;
    const isHidden = removal.current > 0.5;
    const x = box.x + left * box.width;
    const width = (right - left) * box.width;
    const y = isWave ? box.y : box.y + box.height * (1 - high);
    const height = isWave ? box.height : Math.max(8, box.height * (high - low));
    c.save();
    c.setLineDash(isHidden ? [6, 5] : []);
    for (const [stroke, thickness] of [[INK, 5], [GOLD, 2.5]] as const) {
      c.strokeStyle = stroke;
      c.lineWidth = thickness;
      c.strokeRect(x, y, width, height);
    }
    c.restore();
    if (evidence.kind !== 'window') return;
    const caption = isHidden ? 'zasłonięte' : 'ten moment';
    const size = box.width < 560 ? 13 : 15;
    c.font = `700 ${size}px "Archivo Variable", sans-serif`;
    const tag = c.measureText(caption).width + 16;
    const tagX = x + width + tag + 8 < box.x + box.width ? x + width + 6 : x - 6 - tag;
    const tagY = Math.min(box.y + box.height - 32, Math.max(box.y + 4, y + height / 2 - 14));
    c.fillStyle = GOLD;
    c.fillRect(tagX, tagY, tag, 28);
    write(c, caption, tagX + 8, tagY + 15, { size, color: INK, weight: 700 });
  };

  const drawAxes = (c: Ctx, box: Box, isNarrow: boolean): void => {
    const style = { size: isNarrow ? 11 : 13, color: MUTED, isMono: true };
    if (view === 'wave') {
      write(c, isNarrow ? 'głośn.' : 'głośność', box.x - 10, box.y + box.height / 2, { ...style, align: 'right' });
    } else {
      for (const tick of TICKS) {
        if (tick > top || (isNarrow && tick === 500)) continue;
        const y = box.y + box.height * (1 - heightOf(tick, top));
        const textY = Math.min(box.y + box.height - 7, Math.max(box.y + 7, y));
        write(c, tick < 1000 ? `${tick} Hz` : `${tick / 1000} kHz`, box.x - 10, textY, { ...style, align: 'right' });
        polyline(c, 'rgb(247 243 236 / .08)', 1, [box.x, y, box.x + box.width, y]);
      }
    }
    for (let second = 0; second <= duration; second += isNarrow ? 60 : 20) {
      const x = box.x + (box.width * second) / duration;
      write(c, clock(second), x, box.y + box.height + 18, {
        ...style, align: !second ? 'left' : second > duration * 0.97 ? 'right' : 'center',
      });
    }
  };

  const { ref, locate } = useCanvas({
    animate: (seconds, isStill) => {
      let hasChanged = false;
      const goal = isRemoved ? 1 : 0;
      const gap = goal - removal.current;
      if (gap) {
        removal.current = isStill || Math.abs(gap) < 0.01 ? goal : removal.current + gap * (1 - Math.exp(-7 * seconds));
        hasChanged = true;
      }
      const time = playhead?.() ?? 0;
      if (time !== lastPlayhead.current) {
        lastPlayhead.current = time;
        hasChanged = true;
      }
      return hasChanged;
    },
    draw: (c, width, height) => {
      const box = boxOf(width, height);
      const isNarrow = width < NARROW;
      if (sound?.song === song && sound.top === top) {
        const { now, full } = paintings(sound);
        c.imageSmoothingQuality = 'high';
        if (view === 'wave') drawWave(c, box, sound, now, full);
        else c.drawImage(now.canvas, box.x, box.y, box.width, box.height);
        if (region) drawFrame(c, box, region);
      } else {
        c.fillStyle = GROUND;
        c.fillRect(box.x, box.y, box.width, box.height);
        write(c, hasFailed ? 'Nie udało się wczytać obrazu' : 'Wczytuję obraz piosenki', box.x + box.width / 2, box.y + box.height / 2,
          { size: isNarrow ? 14 : 18, color: SOFT, align: 'center' });
      }
      drawAxes(c, box, isNarrow);
      const time = playhead?.() ?? 0;
      if (time > 0) {
        const x = box.x + (box.width * Math.min(time, duration)) / duration;
        polyline(c, TEXT, 2, [x, box.y, x, box.y + box.height]);
      }
    },
  }, [sound, hasFailed, detector, song, evidence.kind, evidence.index, view]);

  const pick = (event: MouseEvent): void => {
    const canvas = ref.current!;
    const box = boxOf(canvas.clientWidth, canvas.clientHeight);
    const [x, y] = locate(event);
    const place = (x - box.x) / box.width;
    const height = 1 - (y - box.y) / box.height;
    if (place < 0 || place >= 1) return;
    onPick?.(place * duration, view === 'wave' ? null : frequencyAt(Math.min(0.999, Math.max(0, height)), top));
  };

  return <canvas ref={ref} class="song-picture" role="img" aria-label={label} onClick={onPick && pick} />;
}
