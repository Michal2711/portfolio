const files = import.meta.glob<{ default: { src: string } }>('./pieces/*.png', { eager: true });

const NAMES = ['', 'pion', 'skoczek', 'goniec', 'wieża', 'hetman', 'król'];

export const pieceImage = (piece: number): string =>
  files[`./pieces/${piece > 0 ? 'w' : 'b'}${Math.abs(piece)}.png`].default.src;

export const pieceName = (piece: number): string =>
  `${NAMES[Math.abs(piece)]}, ${piece > 0 ? 'białe' : 'czerwone'}`;
