import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/utils";

interface DropdownMenuProps {
  trigger: ReactNode;
  triggerLabel: string;
  children: ReactNode;
  align?: "start" | "end";
  className?: string;
}

interface DropdownMenuItemProps {
  onSelect: () => void;
  children: ReactNode;
  destructive?: boolean;
  icon?: ReactNode;
  disabled?: boolean;
}

interface MenuRect {
  top: number;
  left: number;
  minWidth: number;
}

const MENU_GAP = 4;
const MENU_MIN_WIDTH = 168;
const VIEWPORT_MARGIN = 8;

const MenuContext = createContext<{ close: () => void } | null>(null);

export function DropdownMenu({
  trigger,
  triggerLabel,
  children,
  align = "end",
  className,
}: DropdownMenuProps) {
  const [open, setOpen] = useState(false);
  const [rect, setRect] = useState<MenuRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const close = useCallback((restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  const place = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const width = Math.max(box.width, MENU_MIN_WIDTH);
    const left = align === "end" ? box.right - width : box.left;
    setRect({
      top: box.bottom + MENU_GAP,
      left: Math.min(
        Math.max(VIEWPORT_MARGIN, left),
        window.innerWidth - width - VIEWPORT_MARGIN,
      ),
      minWidth: width,
    });
  }, [align]);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    const first = menuRef.current?.querySelector<HTMLButtonElement>(
      '[role="menuitem"]:not(:disabled)',
    );
    first?.focus();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (triggerRef.current?.contains(target)) return;
      close(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close();
        return;
      }
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      const items = Array.from(
        menuRef.current?.querySelectorAll<HTMLButtonElement>(
          '[role="menuitem"]:not(:disabled)',
        ) ?? [],
      );
      if (items.length === 0) return;
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      const next =
        event.key === "ArrowDown"
          ? (index + 1) % items.length
          : (index - 1 + items.length) % items.length;
      items[next]?.focus();
    };
    const onViewportChange = () => close(false);

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onViewportChange, true);
    window.addEventListener("resize", onViewportChange);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onViewportChange, true);
      window.removeEventListener("resize", onViewportChange);
    };
  }, [open, close]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={triggerLabel}
        title={triggerLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          "inline-flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors",
          "hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          "sm:size-9",
          open && "bg-accent text-foreground",
          className,
        )}
      >
        {trigger}
      </button>
      {open && rect
        ? createPortal(
            <MenuContext.Provider value={{ close: () => close(false) }}>
              <div
                ref={menuRef}
                role="menu"
                aria-label={triggerLabel}
                style={{
                  position: "fixed",
                  top: rect.top,
                  left: rect.left,
                  minWidth: rect.minWidth,
                }}
                className="z-50 overflow-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl"
              >
                {children}
              </div>
            </MenuContext.Provider>,
            document.body,
          )
        : null}
    </>
  );
}

export function DropdownMenuItem({
  onSelect,
  children,
  destructive = false,
  icon,
  disabled = false,
}: DropdownMenuItemProps) {
  const menu = useContext(MenuContext);

  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={() => {
        menu?.close();
        onSelect();
      }}
      className={cn(
        "flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "disabled:pointer-events-none disabled:opacity-50",
        destructive
          ? "text-error-foreground hover:bg-error-soft"
          : "hover:bg-accent hover:text-accent-foreground",
      )}
    >
      {icon ? (
        <span aria-hidden className="shrink-0 [&_svg]:size-4">
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 truncate">{children}</span>
    </button>
  );
}

export function DropdownMenuSeparator() {
  return <div className="my-1 h-px bg-border" role="separator" />;
}
