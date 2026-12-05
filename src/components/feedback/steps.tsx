import { cn } from "@/lib/utils";

/**
 * Where the person is in a flow of a few steps (UX audit PR-13): the current step is marked `aria-current="step"`,
 * finished steps carry a tick and `doneLabel` for screen readers.
 */
export function Steps({
  label,
  steps,
  current,
  doneLabel,
}: {
  label: string;
  steps: string[];
  /** Index of the current step; `steps.length` once every step is done. */
  current: number;
  doneLabel: string;
}) {
  return (
    <ol aria-label={label} className="flex flex-wrap items-center gap-2 text-sm">
      {steps.map((step, index) => (
        <li
          key={step}
          aria-current={index === current ? "step" : undefined}
          className={cn(
            "flex items-center gap-2 rounded-full border px-3 py-1",
            index === current ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground",
          )}
        >
          <span aria-hidden>{index < current ? "✓" : index + 1}</span>
          {step}
          {index < current ? <span className="sr-only">{doneLabel}</span> : null}
        </li>
      ))}
    </ol>
  );
}
