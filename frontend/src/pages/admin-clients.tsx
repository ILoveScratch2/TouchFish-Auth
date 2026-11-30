import { useCallback, useEffect, useState } from "react";
import {
  AppWindow,
  Check,
  Copy,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCw,
  Search,
  ShieldCheck,
  Trash2,
  Undo2,
  UserPlus,
  Users,
  X,
} from "lucide-react";

import { PageHeader } from "@/components/page-header";
import { Alert } from "@/components/ui/alert";
import { StatusBadge } from "@/components/ui/badge";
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
import { DataTableShell } from "@/components/ui/data-table-shell";
import { Dialog } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PageWrapper } from "@/components/ui/motion";
import { Skeleton } from "@/components/ui/primitives";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { ApiError, api, type AdminUserBrief, type OidcClient } from "@/lib/api";
import { formatTime } from "@/lib/format";
import { useSession } from "@/lib/session";
import { useSiteName } from "@/lib/site";
import { cn } from "@/lib/utils";

const CLIENT_COLUMNS = "minmax(0,1fr) 9rem 7rem 7.5rem 9rem";

const ALL_SCOPES = [
  { id: "openid", label: "openid", hint: "身份标识（必选，id_token 的基础）" },
  { id: "profile", label: "profile", hint: "用户名与昵称" },
  { id: "email", label: "email", hint: "邮箱地址与验证状态" },
  {
    id: "touchfish:bind",
    label: "touchfish:bind",
    hint: "读取绑定的 TouchFish 账号信息（只读，不能用于登录）",
  },
];

const ORIGIN = typeof window === "undefined" ? "" : window.location.origin;

const ENDPOINTS = [
  { label: "发现文档", value: `${ORIGIN}/.well-known/openid-configuration` },
  { label: "授权端点", value: `${ORIGIN}/authorize` },
  { label: "令牌端点", value: `${ORIGIN}/token` },
  { label: "用户信息", value: `${ORIGIN}/api/userinfo` },
  { label: "公钥", value: `${ORIGIN}/.well-known/jwks.json` },
];

type FormState = {
  name: string;
  redirects: string;
  scopes: string[];
  isPublic: boolean;
  isOfficial: boolean;
};

const EMPTY: FormState = {
  name: "",
  redirects: "",
  scopes: ["openid", "profile", "email"],
  isOfficial: false,
  isPublic: true,
};

export function OidcClientsPage() {
  const siteName = useSiteName();
  const { user: me } = useSession();
  const [clients, setClients] = useState<OidcClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  const [editing, setEditing] = useState<OidcClient | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<OidcClient | null>(null);
  /** 行内动作的进行中标记，值是 client_id。 */
  const [busyId, setBusyId] = useState("");

  const [ownerTarget, setOwnerTarget] = useState<OidcClient | null>(null);
  const [ownerQuery, setOwnerQuery] = useState("");
  const [ownerResults, setOwnerResults] = useState<AdminUserBrief[]>([]);
  const [ownerLoading, setOwnerLoading] = useState(false);

  const [secretInfo, setSecretInfo] = useState<{
    clientId: string;
    secret: string;
  } | null>(null);
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    try {
      const result = await api.adminOidcClients();
      setClients(result.clients);
    } catch (err) {
      setPageError(
        err instanceof ApiError ? err.message : "加载客户端失败，请稍后重试",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      window.setTimeout(() => setCopied(""), 1500);
    } catch {
      /* 剪贴板不可用时静默失败，用户仍可手动选中 */
    }
  }

  function openCreate() {
    setEditing(null);
    setForm(EMPTY);
    setFormError("");
    setOpen(true);
  }

  function openEdit(item: OidcClient) {
    setEditing(item);
    setForm({
      name: item.name,
      redirects: item.redirect_uris.join("\n"),
      scopes: item.scopes,
      isPublic: item.is_public,
      isOfficial: item.is_official,
    });
    setFormError("");
    setOpen(true);
  }

  function parseRedirects(raw: string): string[] {
    return raw
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  }

  async function save() {
    if (saving) return;
    const redirectUris = parseRedirects(form.redirects);
    if (!form.name.trim()) {
      setFormError("请填写应用名称");
      return;
    }
    if (redirectUris.length === 0) {
      setFormError("至少填写一个回调地址");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      if (editing) {
        // 公开/机密在创建后不可改
        await api.adminUpdateOidcClient(editing.client_id, {
          name: form.name.trim(),
          redirect_uris: redirectUris,
          scopes: form.scopes,
          is_official: form.isOfficial,
        });
      } else {
        const result = await api.adminCreateOidcClient({
          name: form.name.trim(),
          redirect_uris: redirectUris,
          scopes: form.scopes,
          public: form.isPublic,
          is_official: form.isOfficial,
        });
        if (result.client_secret) {
          setSecretInfo({
            clientId: result.client.client_id,
            secret: result.client_secret,
          });
        }
      }
      setOpen(false);
      await load();
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "保存失败，请稍后重试",
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleEnabled(item: OidcClient) {
    setBusyId(item.client_id);
    try {
      await api.adminUpdateOidcClient(item.client_id, {
        enabled: !item.enabled,
      });
      await load();
      toast.success(
        item.enabled ? `已停用应用 ${item.name}` : `已启用应用 ${item.name}`,
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "操作失败");
    } finally {
      setBusyId("");
    }
  }

  async function rotate(item: OidcClient) {
    setBusyId(item.client_id);
    try {
      const result = await api.adminRotateOidcSecret(item.client_id);
      setSecretInfo({ clientId: item.client_id, secret: result.client_secret });
      await load();
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "重置密钥失败，请稍后重试",
      );
    } finally {
      setBusyId("");
    }
  }
  useEffect(() => {
    if (!ownerTarget) return;
    let alive = true;
    setOwnerLoading(true);
    const timer = window.setTimeout(
      () => {
        api
          .adminSearchUsers(ownerQuery.trim(), 20)
          .then((result) => {
            if (alive) setOwnerResults(result.users);
          })
          .catch(() => {
            if (alive) setOwnerResults([]);
          })
          .finally(() => {
            if (alive) setOwnerLoading(false);
          });
      },
      ownerQuery.trim() ? 250 : 0,
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [ownerTarget, ownerQuery]);

  async function assignOwner(
    item: OidcClient,
    ownerId: string | null,
    label: string,
  ) {
    setBusyId(item.client_id);
    try {
      await api.adminSetClientOwner(item.client_id, ownerId);
      await load();
      toast.success(
        ownerId
          ? `已把 ${item.name} 分配给 ${label}`
          : `已收回 ${item.name} 的所有者`,
      );
      setOwnerTarget(null);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "分配失败，请稍后重试",
      );
    } finally {
      setBusyId("");
    }
  }

  function openOwnerPicker(item: OidcClient) {
    setOwnerTarget(item);
    setOwnerQuery("");
    setOwnerResults([]);
  }

  async function remove() {
    if (!deleteTarget) return;
    await api.adminDeleteOidcClient(deleteTarget.client_id);
    toast.success(`已删除应用 ${deleteTarget.name}`);
    await load();
  }

  return (
    <PageWrapper className="space-y-6">
      <PageHeader
        title="应用接入"
        description={`${siteName} 作为 OIDC 授权服务器`}
      />

      {pageError ? <Alert variant="destructive">{pageError}</Alert> : null}

      <Card>
        <CardHeader>
          <CardTitle>接入信息</CardTitle>
          <CardDescription>应用侧按标准 OIDC 配置</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {ENDPOINTS.map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between gap-3 border-b border-border pb-2 last:border-0 last:pb-0"
            >
              <span className="text-xs font-medium text-muted-foreground">
                {item.label}
              </span>
              <button
                type="button"
                onClick={() => copy(item.value, item.label)}
                className="inline-flex min-w-0 items-center gap-1 font-mono text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {copied === item.label ? (
                  <Check className="size-3 shrink-0" />
                ) : (
                  <Copy className="size-3 shrink-0" />
                )}
                <span className="truncate">{item.value}</span>
              </button>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">已注册应用</h2>
        <Button variant="primary" onClick={openCreate}>
          <Plus />
          新建应用
        </Button>
      </div>

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : (
        <DataTableShell
          isEmpty={clients.length === 0}
          emptyState={
            <EmptyState
              icon={<AppWindow className="size-10" aria-hidden />}
              title="还没有注册任何应用"
              description="注册后把 client_id 与回调地址交给应用方，按上方端点接入即可。"
            />
          }
        >
          <DataList columns={CLIENT_COLUMNS}>
            <DataListHeader>
              <DataListHead>应用</DataListHead>
              <DataListHead>所有者</DataListHead>
              <DataListHead>状态</DataListHead>
              <DataListHead>创建于</DataListHead>
              <DataListHead align="end">操作</DataListHead>
            </DataListHeader>
            <DataListBody>
              {clients.map((item) => (
                <DataListRow key={item.client_id}>
                  <DataListCell primary>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium">
                          {item.name}
                        </span>
                        <StatusBadge tone={item.is_public ? "info" : "neutral"}>
                          {item.is_public ? "公开" : "机密"}
                        </StatusBadge>
                        {item.is_official ? (
                          <StatusBadge tone="success">
                            <ShieldCheck className="size-3" aria-hidden />
                            官方
                          </StatusBadge>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => copy(item.client_id, item.client_id)}
                        title="点击复制 client_id"
                        className="mt-0.5 inline-flex max-w-full items-center gap-1 font-mono text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                      >
                        {copied === item.client_id ? (
                          <Check className="size-3 shrink-0" />
                        ) : (
                          <Copy className="size-3 shrink-0" />
                        )}
                        <span className="truncate">{item.client_id}</span>
                      </button>
                      <div
                        className="truncate text-xs text-muted-foreground"
                        title={item.redirect_uris.join("\n")}
                      >
                        回调：{item.redirect_uris.join("、")}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        scope：{item.scopes.join(" ")}
                      </div>
                    </div>
                  </DataListCell>

                  <DataListCell label="所有者">
                    {item.owner_id ? (
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm">
                          {item.owner_username ?? "未知用户"}
                        </span>
                        {item.owner_id === me?.id ? (
                          <StatusBadge tone="neutral">我</StatusBadge>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        系统应用
                      </span>
                    )}
                  </DataListCell>

                  <DataListCell label="状态">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={item.enabled}
                        disabled={busyId === item.client_id}
                        pending={busyId === item.client_id}
                        aria-label={`${item.name} 的启用状态`}
                        onCheckedChange={() => void toggleEnabled(item)}
                      />
                      <span
                        className={cn(
                          "text-xs",
                          item.enabled
                            ? "text-muted-foreground"
                            : "text-warning-foreground",
                        )}
                      >
                        {item.enabled ? "已启用" : "已停用"}
                      </span>
                    </div>
                  </DataListCell>

                  <DataListCell label="创建于">
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {formatTime(item.created_at)}
                    </span>
                  </DataListCell>

                  <DataListActions>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="编辑应用"
                      aria-label={`编辑 ${item.name}`}
                      onClick={() => openEdit(item)}
                    >
                      <Pencil />
                    </Button>
                    <DropdownMenu
                      trigger={<MoreHorizontal />}
                      triggerLabel={`${item.name} 的更多操作`}
                    >
                      <DropdownMenuItem
                        icon={<UserPlus />}
                        disabled={!me?.id || item.owner_id === me.id}
                        onSelect={() =>
                          void assignOwner(item, me?.id ?? null, "你")
                        }
                      >
                        分配给自己
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        icon={<Users />}
                        onSelect={() => openOwnerPicker(item)}
                      >
                        分配给其他用户…
                      </DropdownMenuItem>
                      {item.owner_id ? (
                        <DropdownMenuItem
                          icon={<Undo2 />}
                          onSelect={() =>
                            void assignOwner(item, null, "系统应用")
                          }
                        >
                          收回为系统应用
                        </DropdownMenuItem>
                      ) : null}
                      {item.is_public ? null : (
                        <DropdownMenuItem
                          icon={<RotateCw />}
                          disabled={busyId === item.client_id}
                          onSelect={() => void rotate(item)}
                        >
                          重置密钥
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        icon={<Trash2 />}
                        destructive
                        onSelect={() => setDeleteTarget(item)}
                      >
                        删除应用
                      </DropdownMenuItem>
                    </DropdownMenu>
                  </DataListActions>
                </DataListRow>
              ))}
            </DataListBody>
          </DataList>
        </DataTableShell>
      )}

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? `编辑 ${editing.name}` : "新建应用"}
        description={
          editing ? "改动回调地址会立即生效" : "服务端应用请选机密客户端"
        }
        className="max-w-xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              取消
            </Button>
            <Button variant="primary" onClick={save} disabled={saving}>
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
        <div className="space-y-4">
          {formError ? <Alert variant="destructive">{formError}</Alert> : null}

          <Field>
            <FieldLabel htmlFor="client-name">应用名称</FieldLabel>
            <Input
              id="client-name"
              value={form.name}
              placeholder="公司内部工具"
              onChange={(event) =>
                setForm({ ...form, name: event.target.value })
              }
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="client-redirects">
              回调地址（每行一个）
            </FieldLabel>
            <textarea
              id="client-redirects"
              value={form.redirects}
              rows={3}
              placeholder="https://app.example.com/auth/callback"
              onChange={(event) =>
                setForm({ ...form, redirects: event.target.value })
              }
              className="w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-sm"
            />
            <FieldDescription>逐字符精确匹配，不支持通配符</FieldDescription>
          </Field>

          <Field>
            <FieldLabel>允许申请的 scope</FieldLabel>
            <div className="space-y-2">
              {ALL_SCOPES.map((scope) => (
                <label
                  key={scope.id}
                  className="flex items-start gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={form.scopes.includes(scope.id)}
                    disabled={scope.id === "openid"}
                    onChange={(event) => {
                      const next = event.target.checked
                        ? [...form.scopes, scope.id]
                        : form.scopes.filter((item) => item !== scope.id);
                      setForm({
                        ...form,
                        scopes: next.length ? next : ["openid"],
                      });
                    }}
                  />
                  <span>
                    <span className="font-mono">{scope.label}</span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {scope.hint}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </Field>

          {editing ? null : (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.isPublic}
                onChange={(event) =>
                  setForm({ ...form, isPublic: event.target.checked })
                }
              />
              <span>
                公开客户端（无 client_secret，强制 PKCE）
                <span className="ml-2 text-xs text-muted-foreground">
                  无密钥的客户端（如客户端应用）
                </span>
              </span>
            </label>
          )}

          {/* 官方标记 */}
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.isOfficial}
              onChange={(event) =>
                setForm({ ...form, isOfficial: event.target.checked })
              }
            />
            <span>
              标记为 TouchFish 官方应用
              <span className="ml-2 text-xs text-muted-foreground">
                授权页显示「TouchFish 官方应用」；不勾选则显示「不由 TouchFish
                官方管理」
              </span>
            </span>
          </label>
        </div>
      </Dialog>

      <Dialog
        open={secretInfo !== null}
        onClose={() => setSecretInfo(null)}
        title="密钥只显示这一次"
        description="关闭后无法再次查看。请立刻复制并交给应用方，遗失只能重置。"
        footer={
          <Button variant="primary" onClick={() => setSecretInfo(null)}>
            我已保存
          </Button>
        }
      >
        <div className="space-y-3">
          <div>
            <div className="text-xs font-medium text-muted-foreground">
              client_id
            </div>
            <div className="mt-1 font-mono text-sm break-all">
              {secretInfo?.clientId}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-muted-foreground">
              client_secret
            </div>
            <div className="mt-1 flex items-start gap-2">
              <code className="min-w-0 flex-1 rounded-md border bg-muted px-2 py-1 font-mono text-sm break-all">
                {secretInfo?.secret}
              </code>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => copy(secretInfo?.secret ?? "", "secret")}
              >
                {copied === "secret" ? <Check /> : <Copy />}
              </Button>
            </div>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={ownerTarget !== null}
        onClose={() => setOwnerTarget(null)}
        title="分配应用所有者"
        description={
          ownerTarget
            ? `${ownerTarget.name} 被分配给某人后，该用户可在开发者页管理它`
            : undefined
        }
        className="max-w-lg"
        footer={
          <Button variant="outline" onClick={() => setOwnerTarget(null)}>
            关闭
          </Button>
        }
      >
        {ownerTarget ? (
          <div className="space-y-3">
            <div className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                value={ownerQuery}
                onChange={(event) => setOwnerQuery(event.target.value)}
                placeholder="搜索用户名、邮箱或用户 ID"
                className="pl-9 pr-9"
                aria-label="搜索用户"
                autoFocus
              />
              {ownerQuery ? (
                <button
                  type="button"
                  onClick={() => setOwnerQuery("")}
                  aria-label="清除搜索"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>

            {ownerLoading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                正在搜索…
              </div>
            ) : ownerResults.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                没有匹配的用户
              </p>
            ) : (
              <ul className="max-h-72 divide-y divide-border overflow-y-auto rounded-md border border-border">
                {ownerResults.map((user) => {
                  const current = user.id === ownerTarget.owner_id;
                  return (
                    <li key={user.id}>
                      <button
                        type="button"
                        disabled={current || busyId === ownerTarget.client_id}
                        onClick={() =>
                          void assignOwner(ownerTarget, user.id, user.username)
                        }
                        className={cn(
                          "flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors",
                          current
                            ? "cursor-default bg-muted/60"
                            : "hover:bg-accent",
                        )}
                      >
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-medium">
                              {user.username}
                            </span>
                            {user.role === "admin" ? (
                              <StatusBadge tone="info">管理员</StatusBadge>
                            ) : null}
                            {user.status === "suspended" ? (
                              <StatusBadge tone="danger">已停用</StatusBadge>
                            ) : null}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {user.email ?? "未绑定邮箱"}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {current ? "当前所有者" : "选择"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {ownerTarget.owner_id ? (
              <Button
                variant="outline"
                size="sm"
                disabled={busyId === ownerTarget.client_id}
                onClick={() => void assignOwner(ownerTarget, null, "系统应用")}
              >
                <Undo2 className="size-3.5" />
                收回为系统应用（不属于任何用户）
              </Button>
            ) : null}
          </div>
        ) : null}
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={`删除应用 ${deleteTarget?.name ?? ""}`}
        description="该应用已签发的访问令牌与刷新令牌会立刻失效，且无法撤销。"
        detail={
          deleteTarget ? (
            <div className="space-y-1">
              <div>
                回调：
                <span className="break-all font-mono text-foreground">
                  {deleteTarget.redirect_uris.join("、")}
                </span>
              </div>
            </div>
          ) : null
        }
        confirmLabel="永久删除"
        confirmWord={deleteTarget?.name}
        onConfirm={async () => {
          try {
            await remove();
            setDeleteTarget(null);
          } catch (err) {
            toast.error(
              err instanceof ApiError ? err.message : "删除失败，请稍后重试",
            );
            throw err;
          }
        }}
      />
    </PageWrapper>
  );
}
