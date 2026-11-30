import * as React from "react";

import { cn } from "@/lib/utils";


export type DataListAlign = "start" | "end";

interface DataListProps extends React.HTMLAttributes<HTMLDivElement> {
  columns: string;
}

export function DataList({
  className,
  columns,
  style,
  ...props
}: DataListProps) {
  return (
    <div
      className={cn("tf-list", className)}
      style={{ ...style, "--tf-list-columns": columns } as React.CSSProperties}
      {...props}
    />
  );
}

export function DataListHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("tf-list-header", className)} {...props} />;
}

interface DataListHeadProps extends React.HTMLAttributes<HTMLDivElement> {
  align?: DataListAlign;
  sort?: "ascending" | "descending" | "none";
  onSort?: () => void;
}

export function DataListHead({
  className,
  align = "start",
  sort,
  onSort,
  children,
  ...props
}: DataListHeadProps) {
  const content =
    onSort && sort ? (
      <button
        type="button"
        onClick={onSort}
        aria-label={`按此列排序，当前${
          sort === "ascending"
            ? "升序"
            : sort === "descending"
              ? "降序"
              : "未排序"
        }`}
        className="inline-flex items-center gap-1 rounded-sm transition-colors hover:text-foreground"
      >
        {children}
        <span aria-hidden className="text-[10px] leading-none">
          {sort === "ascending" ? "▲" : sort === "descending" ? "▼" : "↕"}
        </span>
      </button>
    ) : (
      children
    );

  return (
    <div
      className={cn("tf-list-head min-w-0 truncate", className)}
      data-align={align}
      {...props}
    >
      {content}
    </div>
  );
}

export function DataListBody({
  className,
  ...props
}: React.HTMLAttributes<HTMLUListElement>) {
  return <ul className={cn("divide-y divide-border", className)} {...props} />;
}

interface DataListCellProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: React.ReactNode;
  align?: DataListAlign;
  primary?: boolean;
}

export function DataListCell({
  className,
  label,
  align = "start",
  primary = false,
  children,
  ...props
}: DataListCellProps) {
  return (
    <div
      className={cn("tf-list-cell", className)}
      data-label={label != null ? "" : undefined}
      data-align={align}
      data-primary={primary ? "" : undefined}
      {...props}
    >
      {label != null ? (
        <span className="tf-list-cell-label text-xs text-muted-foreground">
          {label}
        </span>
      ) : null}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function DataListRow({
  className,
  ...props
}: React.LiHTMLAttributes<HTMLLIElement>) {
  return <li className={cn("tf-list-row", className)} {...props} />;
}

export function DataListActions({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("tf-list-actions", className)} {...props} />;
}
