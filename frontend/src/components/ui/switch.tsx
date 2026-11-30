import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

interface SwitchProps {
  checked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  disabled?: boolean;
  pending?: boolean;
  "aria-label": string;
  className?: string;
}

export function Switch({
  checked,
  onCheckedChange,
  disabled = false,
  pending = false,
  className,
  "aria-label": ariaLabel,
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled || pending}
      onClick={() => onCheckedChange?.(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "disabled:cursor-not-allowed disabled:opacity-50",
        "before:absolute before:-inset-y-2 before:-left-1.5 before:-right-1.5 before:content-['']",
        checked
          ? "border-success bg-success"
          : "border-border bg-muted-foreground/30",
        className,
      )}
    >
      <span
        className={cn(
          "pointer-events-none absolute left-0.5 top-1/2 flex size-4 -translate-y-1/2 items-center justify-center rounded-full bg-white transition-transform",
          checked ? "translate-x-4" : "translate-x-0",
        )}
      >
        {pending ? (
          <Loader2 className="size-2.5 animate-spin text-muted-foreground" />
        ) : null}
      </span>
    </button>
  );
}
