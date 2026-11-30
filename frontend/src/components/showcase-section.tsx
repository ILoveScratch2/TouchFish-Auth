import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";

import { ShowcaseIcon } from "@/components/showcase-icon";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/primitives";
import { api, type ShowcaseItem } from "@/lib/api";
import { useSiteName } from "@/lib/site";
import { cn } from "@/lib/utils";


export function ShowcaseSection({ className }: { className?: string }) {
  const siteName = useSiteName();
  const [items, setItems] = useState<ShowcaseItem[] | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .showcase()
      .then((result) => {
        if (!alive) return;
        setItems(result.enabled ? result.items : []);
      })
      .catch(() => {
        if (alive) setItems([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (items === null) {
    return (
      <Card className={className}>
        <CardHeader>
          <CardTitle>接入展示</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-16 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (items.length === 0) return null;

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>展示</CardTitle>
        <CardDescription>
          支持 {siteName} 的站点
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid gap-2 sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.id}>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  "group flex items-start gap-3 rounded-lg border border-border px-3 py-2.5 transition-colors",
                  "hover:border-foreground/20 hover:bg-accent",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                )}
              >
                <ShowcaseIcon name={item.name} favicon={item.favicon_url} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-sm font-medium">
                      {item.name}
                    </span>
                    <ArrowUpRight
                      aria-hidden
                      className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                    />
                  </div>
                  {item.description ? (
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {item.description}
                    </p>
                  ) : (
                    <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                      {hostOf(item.url)}
                    </p>
                  )}
                </div>
              </a>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
