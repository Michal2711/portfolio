/** Polish number formats. */
export const decimal = (value: number, digits = 2): string =>
  value.toFixed(digits).replace('.', ',').replace('-', '−');

export const integer = (value: number): string =>
  String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');

/** Picks the Polish plural form: 1 obrona, 2 obrony, 5 obron. */
export function plural(count: number, one: string, few: string, many: string): string {
  const tens = count % 100;
  const ones = count % 10;
  if (count === 1) return one;
  return ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? few : many;
}
