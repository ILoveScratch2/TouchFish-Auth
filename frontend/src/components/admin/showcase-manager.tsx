import { useCallback, useEffect, useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";

import { ShowcaseIcon } from "@/components/showcase-icon";
import { Alert } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/primitives";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { ApiError, api, type ShowcaseItem } from "@/lib/api";
import { cn } from "@/lib/utils";

interface Draft {
  name: string;
  url: string;
  description: string;
  favicon_url: string;
  sort_order: string;
  enabled: boolean;
}

const EMPTY_DRAFT: Draft = {
  name: "",
  url: "",
  description: "",
  favicon_url: "",
  sort_order: "",
  enabled: true,
};

function toDraft(item: ShowcaseItem): Draft {
  return {
    name: item.name,
    url: item.url,
    description: item.description,
    favicon_url: item.favicon_url ?? "",
    sort_order: String(item.sort_order),
    enabled: item.enabled,
  };
}

export function ShowcaseManager() {
  const [items, setItems] = useState<ShowcaseItem[] | null>(null);
  const [loadError, setLoadError] = useState("");

  const [draft, setDraft] = useState<Draft | null>(null);
  const [editing, setEditing] = useState<ShowcaseItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ShowcaseItem | null>(null);

  const load = useCallback(async () => {
    const result = await api.adminShowcase();
    setItems(result.items);
    setLoadError("");
  }, []);

  useEffect(() => {
    load().catch((err) =>
      setLoadError(
        err instanceof ApiError ? err.message : "读取接入展示失败，请稍后重试",
      ),
    );
  }, [load]);

  function openCreate() {
    setEditing(null);
    setDraft({ ...EMPTY_DRAFT });
    setFormError("");
  }

  function openEdit(item: ShowcaseItem) {
    setEditing(item);
    setDraft(toDraft(item));
    setFormError("");
  }

  async function submit() {
    if (!draft || saving) return;
    setSaving(true);
    setFormError("");
    const body = {
      name: draft.name.trim(),
      url: draft.url.trim(),
      description: draft.description.trim(),
      favicon_url: draft.favicon_url.trim() || null,
      sort_order: draft.sort_order.trim()
        ? Number(draft.sort_order)
        : undefined,
      enabled: draft.enabled,
    };
    try {
      if (editing) {
        await api.adminUpdateShowcase(editing.id, body);
        toast.success(`已更新 ${body.name}`);
      } else {
        await api.adminCreateShowcase(body);
        toast.success(`已添加 ${body.name}`);
      }
      await load();
      setDraft(null);
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "保存失败，请稍后重试",
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleEnabled(item: ShowcaseItem) {
    setBusyId(item.id);
    try {
      await api.adminUpdateShowcase(item.id, { enabled: !item.enabled });
      await load();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "操作失败，请稍后重试",
      );
    } finally {
      setBusyId("");
    }
  }

  const invalid =
    !draft || !draft.name.trim() || !/^https?:\/\//i.test(draft.url.trim());

  return (
    <div className="space-y-3 rounded-lg border bg-muted/40 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">展示的站点</div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            条目即时保存；按排序值从小到大排列
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={openCreate}>
          <Plus className="size-3.5" />
          新增站点
        </Button>
      </div>

      {loadError ? <Alert variant="destructive">{loadError}</Alert> : null}

      {items === null ? (
        <Skeleton className="h-20 w-full" />
      ) : items.length === 0 ? (
        <p className="py-4 text-center text-xs text-muted-foreground">
          还没有条目。新增后会出现在账户页与开发者页底部。
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-card">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <ShowcaseIcon
                  name={item.name}
                  favicon={item.favicon_url}
                  className="size-8"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "truncate text-sm font-medium",
                        !item.enabled && "text-muted-foreground",
                      )}
                    >
                      {item.name}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                      #{item.sort_order}
                    </span>
                  </div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block truncate font-mono text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    {item.url}
                  </a>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <StatusBadge tone={item.enabled ? "success" : "neutral"}>
                  {item.enabled ? "展示中" : "已隐藏"}
                </StatusBadge>
                <Switch
                  checked={item.enabled}
                  pending={busyId === item.id}
                  aria-label={`${item.name} 是否展示`}
                  onCheckedChange={() => void toggleEnabled(item)}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  title="编辑站点"
                  aria-label={`编辑 ${item.name}`}
                  onClick={() => openEdit(item)}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  title="删除站点"
                  aria-label={`删除 ${item.name}`}
                  className="text-error-foreground hover:text-error-foreground"
                  onClick={() => setDeleteTarget(item)}
                >
                  <Trash2 />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={draft !== null}
        onClose={() => {
          if (saving) return;
          setDraft(null);
        }}
        title={editing ? `编辑 ${editing.name}` : "新增展示站点"}
        description="图标留空则用名称首字母"
        className="max-w-xl"
        footer={
          <>
            <Button
              variant="outline"
              disabled={saving}
              onClick={() => setDraft(null)}
            >
              取消
            </Button>
            <Button
              variant="primary"
              disabled={saving || invalid}
              onClick={submit}
            >
              {saving ? (
                <>
                  <Loader2 className="animate-spin" />
                  保存中…
                </>
              ) : (
                "保存"
              )}
            </Button>
          </>
        }
      >
        {draft ? (
          <div className="space-y-4">
            {formError ? (
              <Alert variant="destructive">{formError}</Alert>
            ) : null}
            <Field>
              <FieldLabel htmlFor="showcase-name">站点名称</FieldLabel>
              <Input
                id="showcase-name"
                value={draft.name}
                onChange={(event) =>
                  setDraft({ ...draft, name: event.target.value })
                }
                placeholder="TouchFish 社区"
                autoComplete="off"
                maxLength={48}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="showcase-url">站点链接</FieldLabel>
              <Input
                id="showcase-url"
                value={draft.url}
                onChange={(event) =>
                  setDraft({ ...draft, url: event.target.value })
                }
                placeholder="https://example.com"
                autoComplete="off"
                inputMode="url"
              />
              <FieldDescription>只接受 http(s) 绝对地址</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="showcase-desc">
                一句话简介（可选）
              </FieldLabel>
              <Input
                id="showcase-desc"
                value={draft.description}
                onChange={(event) =>
                  setDraft({ ...draft, description: event.target.value })
                }
                placeholder="留空则显示域名"
                autoComplete="off"
                maxLength={120}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
              <Field>
                <FieldLabel htmlFor="showcase-icon">
                  图标地址（可选）
                </FieldLabel>
                <Input
                  id="showcase-icon"
                  value={draft.favicon_url}
                  onChange={(event) =>
                    setDraft({ ...draft, favicon_url: event.target.value })
                  }
                  placeholder="https://example.com/favicon.ico"
                  autoComplete="off"
                  inputMode="url"
                />
                <FieldDescription>
                  留空或加载失败时用首字母方块
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="showcase-order">排序</FieldLabel>
                <Input
                  id="showcase-order"
                  type="number"
                  value={draft.sort_order}
                  onChange={(event) =>
                    setDraft({ ...draft, sort_order: event.target.value })
                  }
                  placeholder="自动"
                />
              </Field>
            </div>
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-sm font-medium">在页面上展示</div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  关闭后保留条目，但访客看不到
                </p>
              </div>
              <Switch
                checked={draft.enabled}
                aria-label="是否展示该站点"
                onCheckedChange={(next) =>
                  setDraft({ ...draft, enabled: next })
                }
              />
            </div>
          </div>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={`删除 ${deleteTarget?.name ?? ""}`}
        description="条目会被移除，账户页与开发者页立即不再显示。"
        detail={
          deleteTarget ? (
            <code className="break-all font-mono">{deleteTarget.url}</code>
          ) : null
        }
        confirmLabel="删除"
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await api.adminDeleteShowcase(deleteTarget.id);
            await load();
            toast.success(`已删除 ${deleteTarget.name}`);
            setDeleteTarget(null);
          } catch (err) {
            toast.error(
              err instanceof ApiError ? err.message : "删除失败，请稍后重试",
            );
            throw err;
          }
        }}
      />
    </div>
  );
}
