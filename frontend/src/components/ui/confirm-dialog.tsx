import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  detail?: ReactNode;
  confirmLabel: string;
  pendingLabel?: string;
  tone?: "danger" | "default";
  onConfirm: () => Promise<unknown> | void;
  confirmWord?: string;
}


export function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  detail,
  confirmLabel,
  pendingLabel = "处理中…",
  tone = "danger",
  onConfirm,
  confirmWord,
}: ConfirmDialogProps) {
  const [pending, setPending] = useState(false);
  const [typed, setTyped] = useState("");

  const blockedByWord =
    confirmWord !== undefined && typed.trim() !== confirmWord;

  function close() {
    setTyped("");
    onClose();
  }

  async function confirm() {
    if (pending || blockedByWord) return;
    setPending(true);
    try {
      await onConfirm();
      close();
    } catch {
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (pending) return;
        close();
      }}
      title={title}
      description={typeof description === "string" ? description : undefined}
      footer={
        <>
          <Button variant="outline" disabled={pending} onClick={close}>
            取消
          </Button>
          <Button
            variant={tone === "danger" ? "destructive" : "primary"}
            disabled={pending || blockedByWord}
            onClick={confirm}
          >
            {pending ? (
              <>
                <Loader2 className="animate-spin" />
                {pendingLabel}
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm">
        {typeof description !== "string" && description ? description : null}
        {detail ? (
          <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            {detail}
          </div>
        ) : null}
        {confirmWord !== undefined ? (
          <div className="space-y-1.5">
            <label
              htmlFor="confirm-word"
              className="text-xs font-medium text-muted-foreground"
            >
              请输入{" "}
              <code className={cn("font-mono text-foreground")}>
                {confirmWord}
              </code>{" "}
              以确认
            </label>
            <input
              id="confirm-word"
              value={typed}
              onChange={(event) => setTyped(event.target.value)}
              autoComplete="off"
              autoFocus
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
