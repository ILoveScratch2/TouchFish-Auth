import { useState } from "react";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DataList,
  DataListActions,
  DataListBody,
  DataListCell,
  DataListHead,
  DataListHeader,
  DataListRow,
} from "@/components/ui/data-list";
import { Dialog } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { Instance } from "@/lib/api";
import { toast } from "@/components/ui/toast";

const COLUMNS = "minmax(0,1.2fr) minmax(0,1.8fr) 5.5rem";

interface InstanceDraft {
  id: string;
  base_url: string;
  display_name: string;
  audience: string;
}

const EMPTY_DRAFT: InstanceDraft = {
  id: "",
  base_url: "",
  display_name: "",
  audience: "",
};

interface InstanceEditorProps {
  instances: Instance[];
  onSave: (body: {
    id: string;
    base_url: string;
    display_name: string;
    audience?: string;
  }) => Promise<unknown>;
  onDelete: (instanceId: string) => Promise<unknown>;
}


export function InstanceEditor({
  instances,
  onSave,
  onDelete,
}: InstanceEditorProps) {
  const [draft, setDraft] = useState<InstanceDraft | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Instance | null>(null);

  function openCreate() {
    setDraft({ ...EMPTY_DRAFT });
    setEditing(false);
    setFormError("");
  }

  function openEdit(instance: Instance) {
    setDraft({
      id: instance.id,
      base_url: instance.base_url,
      display_name: instance.display_name,
      audience: instance.audience ?? "",
    });
    setEditing(true);
    setFormError("");
  }

  async function submit() {
    if (!draft || saving) return;
    setSaving(true);
    setFormError("");
    try {
      await onSave({
        id: draft.id.trim(),
        base_url: draft.base_url.trim(),
        display_name: draft.display_name.trim(),
        audience: draft.audience.trim() || undefined,
      });
      toast.success(editing ? "实例已更新" : "实例已创建");
      setDraft(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  }

  const invalidId = draft ? !/^[a-z0-9_-]+$/.test(draft.id.trim()) : true;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
        <div className="min-w-0">
          <CardTitle>TouchFish 实例</CardTitle>
          <CardDescription>
            改动后需同步服务器侧的 jwt_external_issuers
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={openCreate}>
          <Plus className="size-3.5" />
          新增实例
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        {instances.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm text-muted-foreground">
            还没有实例，先新增一个再让客户端接入
          </p>
        ) : (
          <DataList columns={COLUMNS}>
            <DataListHeader>
              <DataListHead>实例</DataListHead>
              <DataListHead>服务器地址</DataListHead>
              <DataListHead align="end">操作</DataListHead>
            </DataListHeader>
            <DataListBody>
              {instances.map((instance) => (
                <DataListRow key={instance.id}>
                  <DataListCell primary>
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">
                        {instance.display_name}
                      </span>
                      <code className="shrink-0 font-mono text-xs text-muted-foreground">
                        {instance.id}
                      </code>
                    </div>
                    {instance.audience ? (
                      <div className="truncate text-xs text-muted-foreground">
                        audience: {instance.audience}
                      </div>
                    ) : null}
                  </DataListCell>
                  <DataListCell label="服务器地址">
                    <code className="block truncate font-mono text-xs text-muted-foreground">
                      {instance.base_url}
                    </code>
                  </DataListCell>
                  <DataListActions>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="编辑实例"
                      aria-label={`编辑实例 ${instance.display_name}`}
                      onClick={() => openEdit(instance)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="删除实例"
                      aria-label={`删除实例 ${instance.display_name}`}
                      className="text-error-foreground hover:text-error-foreground"
                      onClick={() => setDeleteTarget(instance)}
                    >
                      <Trash2 />
                    </Button>
                  </DataListActions>
                </DataListRow>
              ))}
            </DataListBody>
          </DataList>
        )}
      </CardContent>

      <Dialog
        open={draft !== null}
        onClose={() => {
          if (saving) return;
          setDraft(null);
        }}
        title={editing ? "编辑实例" : "新增实例"}
        description={
          editing
            ? "实例 ID 是服务器侧认的标识，不可修改"
            : "实例 ID 会写进服务器侧的 jwt_external_issuers"
        }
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
              disabled={
                saving ||
                !draft ||
                invalidId ||
                !draft.base_url.trim() ||
                !draft.display_name.trim()
              }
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
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="inst-id">实例 ID</FieldLabel>
                <Input
                  id="inst-id"
                  value={draft.id}
                  readOnly={editing}
                  onChange={(event) =>
                    setDraft({ ...draft, id: event.target.value })
                  }
                  placeholder="main"
                  autoComplete="off"
                  className={editing ? "bg-muted font-mono" : "font-mono"}
                />
                <FieldDescription>
                  小写字母、数字、下划线或连字符
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="inst-name">显示名</FieldLabel>
                <Input
                  id="inst-name"
                  value={draft.display_name}
                  onChange={(event) =>
                    setDraft({ ...draft, display_name: event.target.value })
                  }
                  placeholder="TouchFish"
                  autoComplete="off"
                />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="inst-url">服务器地址</FieldLabel>
              <Input
                id="inst-url"
                value={draft.base_url}
                onChange={(event) =>
                  setDraft({ ...draft, base_url: event.target.value })
                }
                placeholder="https://touchfish.xin"
                autoComplete="off"
              />
              <FieldDescription>不带结尾斜杠</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="inst-aud">audience（可选）</FieldLabel>
              <Input
                id="inst-aud"
                value={draft.audience}
                onChange={(event) =>
                  setDraft({ ...draft, audience: event.target.value })
                }
                autoComplete="off"
              />
              <FieldDescription>
                须与服务器 jwt_external_issuers[].audience 一致
              </FieldDescription>
            </Field>
          </div>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={`删除实例 ${deleteTarget?.display_name ?? ""}`}
        description="实例记录会被移除，已绑定该实例的用户需要重新绑定。"
        detail={
          deleteTarget ? (
            <code className="break-all font-mono">{deleteTarget.base_url}</code>
          ) : null
        }
        confirmLabel="删除"
        confirmWord={deleteTarget?.id}
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await onDelete(deleteTarget.id);
            toast.success(`已删除实例 ${deleteTarget.id}`);
          } catch (err) {
            toast.error(
              err instanceof Error ? err.message : "删除失败，请稍后重试",
            );
            throw err;
          }
        }}
      />
    </Card>
  );
}
