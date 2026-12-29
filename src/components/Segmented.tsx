interface Props<T extends string | number> {
  label: string;
  options: readonly { value: T; text: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
  isWide?: boolean;
}

/** A row of buttons of which one is on. */
export function Segmented<T extends string | number>({ label, options, value, onChange, isWide }: Props<T>) {
  return (
    <div role="group" aria-label={label} class={`segmented${isWide ? ' is-wide' : ''}`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          disabled={option.disabled}
          onClick={() => onChange(option.value)}
        >
          {option.text}
        </button>
      ))}
    </div>
  );
}
