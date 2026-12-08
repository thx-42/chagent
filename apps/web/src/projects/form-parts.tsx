import { cn } from "../lib/cn.ts";

export function Choice<T>({
  values,
  value,
  label,
  onChange,
  disabled = false,
}: {
  values: readonly T[];
  value: T;
  label: (value: T) => string;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="seg self-start">
      {values.map((entry) => (
        <button
          key={label(entry)}
          type="button"
          aria-pressed={entry === value}
          disabled={disabled}
          className={cn(entry === value && "on")}
          onClick={() => onChange(entry)}
        >
          {label(entry)}
        </button>
      ))}
    </div>
  );
}

export function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="eyebrow">{title}</div>
      {children}
    </section>
  );
}
