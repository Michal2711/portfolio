interface Props {
  lines: readonly string[];
  /** Indexes of the highlighted lines. */
  active: readonly number[];
}

export function CodeView({ lines, active }: Props) {
  return (
    <div class="code" tabIndex={0} role="region" aria-label="Kod">
      <pre>
        {lines.map((line, i) => (
          <span key={i} class={active.includes(i) ? 'is-active' : undefined}>
            <i aria-hidden="true">{String(i + 1).padStart(2)}</i>
            {line || ' '}
          </span>
        ))}
      </pre>
    </div>
  );
}
