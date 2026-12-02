import { useState } from "react";
import { Globe } from "lucide-react";

import { cn } from "@/lib/utils";

export function ShowcaseIcon({
  name,
  favicon,
  className,
}: {
  name: string;
  favicon: string | null;
  className?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const letter = name.trim().slice(0, 1).toUpperCase();
  const showImage = Boolean(favicon) && !failed;
  const showLetter = !showImage || !loaded;

  const [lastFavicon, setLastFavicon] = useState(favicon);
  if (favicon !== lastFavicon) {
    setLastFavicon(favicon);
    setLoaded(false);
    setFailed(false);
  }

  return (
    <span
      aria-hidden
      className={cn(
        "relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted",
        className,
      )}
    >
      {showLetter ? (
        letter ? (
          <span className="text-xs font-semibold uppercase text-muted-foreground">
            {letter}
          </span>
        ) : (
          <Globe className="size-4 text-muted-foreground" />
        )
      ) : null}
      {showImage ? (
        <img
          key={favicon ?? ""}
          src={favicon ?? undefined}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={cn(
            "absolute inset-0 size-full object-contain transition-opacity",
            loaded ? "opacity-100" : "opacity-0",
          )}
        />
      ) : null}
    </span>
  );
}
