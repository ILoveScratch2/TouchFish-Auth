import * as React from "react";
import { Search } from "lucide-react";

import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface DataTableShellProps extends React.HTMLAttributes<HTMLDivElement> {
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  emptyState?: React.ReactNode;
  isEmpty?: boolean;
}

/** 列表容器 */
export function DataTableShell({
  className,
  toolbar,
  footer,
  emptyState,
  isEmpty = false,
  children,
  ...props
}: DataTableShellProps) {
  return (
    <div className={cn("space-y-3", className)} {...props}>
      {toolbar ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          {toolbar}
        </div>
      ) : null}
      {isEmpty && emptyState ? (
        emptyState
      ) : (
        <Card className="overflow-hidden">
          {children}
          {footer ? (
            <div className="border-t border-border px-6 py-3">{footer}</div>
          ) : null}
        </Card>
      )}
    </div>
  );
}

interface TableToolbarSearchProps extends React.ComponentProps<typeof Input> {
  containerClassName?: string;
}

export function TableToolbarSearch({
  className,
  containerClassName,
  ...props
}: TableToolbarSearchProps) {
  return (
    <div className={cn("relative w-full sm:w-64", containerClassName)}>
      <Search
        aria-hidden
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <Input className={cn("w-full pl-9", className)} {...props} />
    </div>
  );
}
