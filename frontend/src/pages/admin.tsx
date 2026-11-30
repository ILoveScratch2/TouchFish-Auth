import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  KeyRound,
  Loader2,
  LogOut,
  MoreHorizontal,
  RotateCw,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";

import { InstanceEditor } from "@/components/admin/instance-editor";
import { IdentifierBlock } from "@/components/identifier-block";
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
import { ApiError, api, type AdminUserDetail } from "@/lib/api";
import { describeAgent, formatTime } from "@/lib/format";
import { useSiteName } from "@/lib/site";
import { cn } from "@/lib/utils";

type Overview = Awaited<ReturnType<typeof api.adminOverview>>;
type AdminUser = Overview["users"][number];

const PAGE_SIZE = 20;

const USER_FILTERS = [
  { key: "all", label: "全部" },
  { key: "admin", label: "管理员" },
  { key: "online", label: "在线" },
  { key: "suspended", label: "已停用" },
] as const;

type UserFilter = (typeof USER_FILTERS)[number]["key"];

type SortKey = "username" | "activity";

interface SortState {
  key: SortKey;
  dir: "asc" | "desc";
}

type ConfirmKind = "suspend" | "logout" | "grant" | "revoke" | "delete";

const USER_COLUMNS = "minmax(0,1fr) 5.5rem 7rem 3.5rem 7.5rem 8rem";

function matchesFilter(user: AdminUser, filter: UserFilter): boolean {
  if (filter === "admin") return user.role === "admin";
  if (filter === "suspended") return user.status === "suspended";
  if (filter === "online") return user.active_sessions > 0;
  return true;
}

function errorText(err: unknown, fallback: string): string {
  return err instanceof ApiError ? err.message : fallback;
}

export function AdminPage() {
  const siteName = useSiteName();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<UserFilter>("all");
  const [sort, setSort] = useState<SortState | null>(null);
  const [page, setPage] = useState(1);

  const [confirm, setConfirm] = useState<{
    kind: ConfirmKind;
    user: AdminUser;
  } | null>(null);

  const [resetTarget, setResetTarget] = useState<AdminUser | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetResult, setResetResult] = useState<{
    temporary?: string;
    revoked: number;
  } | null>(null);
  const [resetError, setResetError] = useState("");
  const [copied, setCopied] = useState(false);

  const [detailTarget, setDetailTarget] = useState<AdminUser | null>(null);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createUsername, setCreateUsername] = useState("");
  const [createEmail, setCreateEmail] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createRole, setCreateRole] = useState<"user" | "admin">("user");
  const [createError, setCreateError] = useState("");
  const [createResult, setCreateResult] = useState<{
    username: string;
    temporary?: string;
  } | null>(null);

  const load = useCallback(async () => {
    const result = await api.adminOverview();
    setData(result);
    setError("");
  }, []);

  useEffect(() => {
    load().catch((err) => setError(errorText(err, "加载失败，请稍后重试")));
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    try {
      await load();
    } catch (err) {
      setError(errorText(err, "刷新失败"));
    } finally {
      setRefreshing(false);
    }
  }

  const users = data?.users ?? [];

  const counts = useMemo(() => {
    const base = { all: users.length } as Record<UserFilter, number>;
    for (const item of USER_FILTERS) {
      if (item.key === "all") continue;
      base[item.key] = users.filter((user) =>
        matchesFilter(user, item.key),
      ).length;
    }
    return base;
  }, [users]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return users.filter((user) => {
      if (!matchesFilter(user, filter)) return false;
      if (!needle) return true;
      return (
        user.username.toLowerCase().includes(needle) ||
        (user.email ?? "").toLowerCase().includes(needle) ||
        user.id.toLowerCase().includes(needle)
      );
    });
  }, [users, filter, query]);

  // null 表示沿用后端顺序（创建时间倒序），避免出现无法返回的排序状态
  const sorted = useMemo(() => {
    if (!sort) return filtered;
    const factor = sort.dir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sort.key === "username") {
        return a.username.localeCompare(b.username, "zh-Hans-CN") * factor;
      }
      return ((a.last_active_at ?? 0) - (b.last_active_at ?? 0)) * factor;
    });
  }, [filtered, sort]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = sorted.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function toggleSort(key: SortKey) {
    setPage(1);
    setSort((previous) => {
      if (previous?.key === key) {
        return { key, dir: previous.dir === "asc" ? "desc" : "asc" };
      }
      return { key, dir: key === "username" ? "asc" : "desc" };
    });
  }

  function sortStateFor(key: SortKey): "ascending" | "descending" | "none" {
    if (sort?.key !== key) return "none";
    return sort.dir === "asc" ? "ascending" : "descending";
  }

  async function openDetail(user: AdminUser) {
    setDetailTarget(user);
    setDetail(null);
    setDetailLoading(true);
    try {
      setDetail(await api.adminUserDetail(user.id));
    } catch (err) {
      toast.error(errorText(err, "加载用户详情失败"));
      setDetailTarget(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function act(key: string, fn: () => Promise<unknown>, message: string) {
    setBusy(key);
    try {
      await fn();
      await load();
      toast.success(message);
    } catch (err) {
      toast.error(errorText(err, "操作失败，请稍后重试"));
    } finally {
      setBusy("");
    }
  }

  const confirmSpec = confirm
    ? buildConfirmSpec(confirm.kind, confirm.user)
    : null;

  async function runConfirm() {
    if (!confirm) return;
    const { kind, user } = confirm;
    try {
      switch (kind) {
        case "suspend":
          await api.adminSetStatus(user.id, "suspended");
          toast.success(`已停用 ${user.username}，其会话已全部失效`);
          break;
        case "logout":
          await api.adminLogoutAll(user.id);
          toast.success(`已使 ${user.username} 的全部会话失效`);
          break;
        case "grant":
          await api.adminSetRole(user.id, "admin");
          toast.success(`已授予 ${user.username} 管理员权限`);
          break;
        case "revoke":
          await api.adminSetRole(user.id, "user");
          toast.success(`已收回 ${user.username} 的管理员权限`);
          break;
        case "delete":
          await api.adminDeleteUser(user.id);
          toast.success(`已删除用户 ${user.username}`);
          if (detailTarget?.id === user.id) setDetailTarget(null);
          break;
      }
      await load();
    } catch (err) {
      toast.error(errorText(err, "操作失败，请稍后重试"));
      throw err;
    }
  }

  function openReset(user: AdminUser) {
    setResetTarget(user);
    setResetPassword("");
    setResetResult(null);
    setResetError("");
    setCopied(false);
  }

  function closeReset() {
    setResetTarget(null);
    setResetPassword("");
    setResetResult(null);
    setResetError("");
    setCopied(false);
  }

  async function doReset() {
    if (!resetTarget) return;
    setBusy(`reset-${resetTarget.id}`);
    setResetError("");
    try {
      const result = await api.adminResetPassword(
        resetTarget.id,
        resetPassword.trim() || undefined,
      );
      setResetResult({
        temporary: result.temporary_password,
        revoked: result.revoked,
      });
      await load();
    } catch (err) {
      // 错误留在弹窗内：页面顶部提示会被遮罩挡住
      setResetError(errorText(err, "重置失败，请稍后重试"));
    } finally {
      setBusy("");
    }
  }

  function openCreate() {
    setCreateOpen(true);
    setCreateUsername("");
    setCreateEmail("");
    setCreatePassword("");
    setCreateRole("user");
    setCreateError("");
    setCreateResult(null);
    setCopied(false);
  }

  function closeCreate() {
    setCreateOpen(false);
    setCreateError("");
    setCreateResult(null);
  }

  async function doCreate() {
    setBusy("create-user");
    setCreateError("");
    try {
      const result = await api.adminCreateUser({
        username: createUsername.trim(),
        password: createPassword.trim() || undefined,
        email: createEmail.trim() || undefined,
        role: createRole,
      });
      setCreateResult({
        username: result.user.username,
        temporary: result.temporary_password,
      });
      await load();
      toast.success(`已创建用户 ${result.user.username}`);
    } catch (err) {
      setCreateError(errorText(err, "创建失败，请稍后重试"));
    } finally {
      setBusy("");
    }
  }

  async function copyText(text?: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* 剪贴板不可用时用户仍可手动选中复制 */
    }
  }

  const me = data?.me;

  return (
    <PageWrapper className="flex flex-col gap-6">
      <PageHeader
        title="管理"
        description="用户、实例与签名密钥"
        actions={
          <>
            <Button
              variant="outline"
              disabled={busy === "rotate"}
              onClick={() => {
                void act(
                  "rotate",
                  api.adminRotateKeys,
                  "已轮换签名密钥，旧公钥将保留 7 天",
                );
              }}
            >
              {busy === "rotate" ? (
                <Loader2 className="animate-spin" />
              ) : (
                <RotateCw />
              )}
              轮换密钥
            </Button>
            <Button variant="primary" onClick={openCreate}>
              <UserPlus />
              创建用户
            </Button>
          </>
        }
      />

      {error ? (
        <Alert variant="destructive">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <Button variant="outline" size="sm" onClick={refresh}>
              重试
            </Button>
          </div>
        </Alert>
      ) : null}

      {!data ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-[4.5rem] w-full" />
            ))}
          </div>
          <Skeleton className="h-64 w-full" />
        </div>
      ) : (
        <>
          <div className="grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
            <Stat label="用户" value={data.stats.users} />
            <Stat label="管理员" value={data.stats.admins} />
            <Stat label="活跃会话" value={data.stats.active_sessions} />
            <Stat label="已绑定连接" value={data.stats.connections} />
            <Stat
              label="已绑定用户"
              value={data.stats.bound_users}
              className="col-span-2 sm:col-span-1"
            />
          </div>

          {data.users_truncated ? (
            <Alert variant="warning">
              共 {data.stats.users} 个用户，列表只加载了最近 {users.length}{" "}
              个。搜索与筛选仅在这个范围内生效，需要管理更早的账户请按用户名精确查找。
            </Alert>
          ) : null}

          <DataTableShell
            toolbar={
              <>
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <div className="relative w-full sm:w-64">
                    <Search
                      aria-hidden
                      className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                      value={query}
                      onChange={(event) => {
                        setQuery(event.target.value);
                        setPage(1);
                      }}
                      placeholder="搜索用户名、邮箱或 ID"
                      className="pl-9 pr-9"
                      aria-label="搜索用户"
                    />
                    {query ? (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery("");
                          setPage(1);
                        }}
                        aria-label="清除搜索"
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        <X className="size-3.5" />
                      </button>
                    ) : null}
                  </div>
                  <div
                    className="flex flex-wrap gap-1 rounded-lg border border-border p-1"
                    role="group"
                    aria-label="按状态筛选"
                  >
                    {USER_FILTERS.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => {
                          setFilter(item.key);
                          setPage(1);
                        }}
                        aria-pressed={filter === item.key}
                        className={cn(
                          "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                          filter === item.key
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        {item.label}
                        <span
                          className={cn(
                            "tabular-nums",
                            filter === item.key
                              ? "text-primary-foreground/70"
                              : "text-muted-foreground/70",
                          )}
                        >
                          {counts[item.key]}
                        </span>
                      </button>
                    ))}
                  </div>
                  {sort ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSort(null);
                        setPage(1);
                      }}
                    >
                      清除排序
                    </Button>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <p className="text-sm tabular-nums text-muted-foreground">
                    {sorted.length === users.length
                      ? `共 ${users.length} 人`
                      : `筛出 ${sorted.length} / ${users.length} 人`}
                  </p>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="刷新列表"
                    title="刷新列表"
                    disabled={refreshing}
                    onClick={refresh}
                  >
                    {refreshing ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <RotateCw />
                    )}
                  </Button>
                </div>
              </>
            }
            emptyState={
              users.length === 0 ? (
                <EmptyState
                  icon={<Users className="size-10" aria-hidden />}
                  title="还没有用户"
                  description={`用右上角的「创建用户」建第一个账户，或等待用户自行注册。`}
                />
              ) : (
                <EmptyState
                  icon={<Search className="size-10" aria-hidden />}
                  title="没有匹配的用户"
                  description="换个关键词，或把筛选切回「全部」。"
                  action={
                    <Button
                      variant="outline"
                      onClick={() => {
                        setQuery("");
                        setFilter("all");
                        setPage(1);
                      }}
                    >
                      清除筛选
                    </Button>
                  }
                />
              )
            }
            isEmpty={sorted.length === 0}
            footer={
              pageCount > 1 ? (
                <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                  <p className="tabular-nums text-muted-foreground">
                    第 {(currentPage - 1) * PAGE_SIZE + 1}–
                    {Math.min(currentPage * PAGE_SIZE, sorted.length)} 条，共{" "}
                    {sorted.length} 条
                  </p>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={currentPage <= 1}
                      onClick={() => setPage(currentPage - 1)}
                    >
                      上一页
                    </Button>
                    <span className="px-2 tabular-nums text-muted-foreground">
                      {currentPage} / {pageCount}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={currentPage >= pageCount}
                      onClick={() => setPage(currentPage + 1)}
                    >
                      下一页
                    </Button>
                  </div>
                </div>
              ) : undefined
            }
          >
            <DataList columns={USER_COLUMNS}>
              <DataListHeader>
                <DataListHead
                  sort={sortStateFor("username")}
                  onSort={() => toggleSort("username")}
                >
                  用户
                </DataListHead>
                <DataListHead>角色</DataListHead>
                <DataListHead>状态</DataListHead>
                <DataListHead align="end">会话</DataListHead>
                <DataListHead
                  sort={sortStateFor("activity")}
                  onSort={() => toggleSort("activity")}
                >
                  最近活跃
                </DataListHead>
                <DataListHead align="end">操作</DataListHead>
              </DataListHeader>
              <DataListBody>
                {pageRows.map((user) => {
                  const isSelf = user.id === me?.id;
                  const suspended = user.status === "suspended";
                  return (
                    <DataListRow key={user.id}>
                      <DataListCell primary>
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            aria-hidden
                            className={cn(
                              "flex size-8 shrink-0 items-center justify-center rounded-full border border-border text-xs font-semibold uppercase",
                              suspended
                                ? "bg-muted text-muted-foreground"
                                : "bg-secondary text-secondary-foreground",
                            )}
                          >
                            {user.username.slice(0, 1)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <span
                                className={cn(
                                  "truncate text-sm font-medium",
                                  suspended && "text-muted-foreground",
                                )}
                              >
                                {user.username}
                              </span>
                              {isSelf ? (
                                <StatusBadge tone="neutral">我</StatusBadge>
                              ) : null}
                            </div>
                            <div className="truncate text-xs text-muted-foreground">
                              {user.email ?? "未绑定邮箱"}
                            </div>
                          </div>
                        </div>
                      </DataListCell>

                      <DataListCell label="角色">
                        {user.role === "admin" ? (
                          <StatusBadge tone="info">
                            <ShieldCheck className="size-3" aria-hidden />
                            管理员
                          </StatusBadge>
                        ) : (
                          <StatusBadge tone="neutral">普通用户</StatusBadge>
                        )}
                      </DataListCell>

                      <DataListCell label="状态">
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={!suspended}
                            disabled={isSelf || busy === `status-${user.id}`}
                            pending={busy === `status-${user.id}`}
                            aria-label={`${user.username} 的登录状态`}
                            onCheckedChange={(next) => {
                              if (next) {
                                void act(
                                  `status-${user.id}`,
                                  () => api.adminSetStatus(user.id, "active"),
                                  `已恢复 ${user.username} 的登录`,
                                );
                              } else {
                                setConfirm({ kind: "suspend", user });
                              }
                            }}
                          />
                          <span
                            className={cn(
                              "text-xs",
                              suspended
                                ? "text-error-foreground"
                                : "text-muted-foreground",
                            )}
                          >
                            {suspended ? "已停用" : "正常"}
                          </span>
                        </div>
                      </DataListCell>

                      <DataListCell label="会话" align="end">
                        {user.active_sessions > 0 ? (
                          <span className="tabular-nums">
                            {user.active_sessions}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </DataListCell>

                      <DataListCell label="最近活跃">
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {user.last_active_at
                            ? formatTime(user.last_active_at)
                            : "从未登录"}
                        </span>
                      </DataListCell>

                      <DataListActions>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="查看详情"
                          aria-label={`查看 ${user.username} 的详情`}
                          onClick={() => void openDetail(user)}
                        >
                          <Eye />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="重置密码"
                          aria-label={`重置 ${user.username} 的密码`}
                          disabled={isSelf}
                          onClick={() => openReset(user)}
                        >
                          <KeyRound />
                        </Button>
                        <DropdownMenu
                          trigger={<MoreHorizontal />}
                          triggerLabel={`${user.username} 的更多操作`}
                        >
                          <DropdownMenuItem
                            icon={
                              user.role === "admin" ? (
                                <Shield />
                              ) : (
                                <ShieldCheck />
                              )
                            }
                            disabled={isSelf}
                            onSelect={() => {
                              setConfirm({
                                kind:
                                  user.role === "admin" ? "revoke" : "grant",
                                user,
                              });
                            }}
                          >
                            {user.role === "admin"
                              ? "收回管理员权限"
                              : "设为管理员"}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            icon={<LogOut />}
                            disabled={user.active_sessions === 0}
                            onSelect={() =>
                              setConfirm({ kind: "logout", user })
                            }
                          >
                            强制下线
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            icon={<Trash2 />}
                            destructive
                            disabled={isSelf}
                            onSelect={() =>
                              setConfirm({ kind: "delete", user })
                            }
                          >
                            删除用户
                          </DropdownMenuItem>
                        </DropdownMenu>
                      </DataListActions>
                    </DataListRow>
                  );
                })}
              </DataListBody>
            </DataList>
          </DataTableShell>

          <InstanceEditor
            instances={data.instances}
            onSave={(body) => api.adminUpsertInstance(body).then(() => load())}
            onDelete={(id) => api.adminDeleteInstance(id).then(() => load())}
          />

          <Card>
            <CardHeader>
              <CardTitle>签名密钥</CardTitle>
              <CardDescription>
                轮换后新 token 用新钥签发，旧公钥保留 7 天
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-medium text-muted-foreground">
                  当前 kid
                </span>
                <code className="break-all font-mono text-xs">
                  {data.keys.active_kid}
                </code>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-xs font-medium text-muted-foreground">
                  公钥数量
                </span>
                <span className="tabular-nums">
                  {data.keys.all_kids.length}
                </span>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <Dialog
        open={resetTarget !== null}
        onClose={closeReset}
        title="重置密码"
        description={
          resetTarget ? `为 ${resetTarget.username} 设置新密码` : undefined
        }
        footer={
          resetResult ? (
            <Button variant="primary" onClick={closeReset}>
              完成
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={closeReset}>
                取消
              </Button>
              <Button
                variant="primary"
                disabled={busy === `reset-${resetTarget?.id}`}
                onClick={doReset}
              >
                {busy === `reset-${resetTarget?.id}` ? (
                  <>
                    <Loader2 className="animate-spin" />
                    正在重置…
                  </>
                ) : (
                  "确认重置"
                )}
              </Button>
            </>
          )
        }
      >
        {resetError ? <Alert variant="destructive">{resetError}</Alert> : null}
        {resetResult ? (
          <div className="space-y-3 text-sm">
            <Alert variant="success">
              已重置密码，并吊销该用户 {resetResult.revoked} 个会话。
            </Alert>
            {resetResult.temporary ? (
              <div className="space-y-2">
                <p className="text-muted-foreground">
                  临时密码（仅显示一次）：
                </p>
                <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2">
                  <code className="flex-1 break-all font-mono text-sm">
                    {resetResult.temporary}
                  </code>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="复制临时密码"
                    onClick={() => copyText(resetResult.temporary)}
                  >
                    {copied ? <Check className="text-success" /> : <Copy />}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  建议用户登录后立即在账户页修改。
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <Field>
            <FieldLabel htmlFor="reset-password">新密码</FieldLabel>
            <Input
              id="reset-password"
              type="text"
              value={resetPassword}
              onChange={(event) => setResetPassword(event.target.value)}
              placeholder="留空则生成 16 位临时密码"
              autoComplete="new-password"
            />
            <FieldDescription>重置会吊销该用户全部会话。</FieldDescription>
          </Field>
        )}
      </Dialog>

      <Dialog
        open={createOpen}
        onClose={closeCreate}
        title="创建用户"
        description="管理员直接建号，可指定初始密码"
        footer={
          createResult ? (
            <Button variant="primary" onClick={closeCreate}>
              完成
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={closeCreate}>
                取消
              </Button>
              <Button
                variant="primary"
                disabled={
                  busy === "create-user" || createUsername.trim().length < 2
                }
                onClick={doCreate}
              >
                {busy === "create-user" ? (
                  <>
                    <Loader2 className="animate-spin" />
                    正在创建…
                  </>
                ) : (
                  "创建"
                )}
              </Button>
            </>
          )
        }
      >
        {createError ? (
          <Alert variant="destructive">{createError}</Alert>
        ) : null}
        {createResult ? (
          <div className="space-y-3 text-sm">
            <Alert variant="success">
              已创建用户 {createResult.username}。
            </Alert>
            {createResult.temporary ? (
              <div className="space-y-2">
                <p className="text-muted-foreground">
                  临时密码（仅显示一次）：
                </p>
                <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2">
                  <code className="flex-1 break-all font-mono text-sm">
                    {createResult.temporary}
                  </code>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="复制临时密码"
                    onClick={() => copyText(createResult.temporary)}
                  >
                    {copied ? <Check className="text-success" /> : <Copy />}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="text-muted-foreground">密码已指定。</p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <Field>
              <FieldLabel htmlFor="new-username">用户名</FieldLabel>
              <Input
                id="new-username"
                value={createUsername}
                onChange={(event) => setCreateUsername(event.target.value)}
                placeholder="2–32 位，字母 / 数字 / 下划线 / 连字符 / 中文"
                autoComplete="off"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="new-email">邮箱（可选）</FieldLabel>
              <Input
                id="new-email"
                type="email"
                value={createEmail}
                onChange={(event) => setCreateEmail(event.target.value)}
                placeholder="留空则不绑定邮箱"
                autoComplete="off"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="new-password">密码（可选）</FieldLabel>
              <Input
                id="new-password"
                type="text"
                value={createPassword}
                onChange={(event) => setCreatePassword(event.target.value)}
                placeholder="留空则生成 16 位临时密码"
                autoComplete="new-password"
              />
              <FieldDescription>填写至少 8 位</FieldDescription>
            </Field>
            <Field>
              <FieldLabel>角色</FieldLabel>
              <div className="flex gap-1 rounded-lg border border-border p-1">
                {(["user", "admin"] as const).map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setCreateRole(role)}
                    aria-pressed={createRole === role}
                    className={cn(
                      "flex-1 rounded-md px-3 py-1 text-xs font-medium transition-colors",
                      createRole === role
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {role === "admin" ? "管理员" : "普通用户"}
                  </button>
                ))}
              </div>
              <FieldDescription>
                拥有 {siteName} 平台管理员权限
              </FieldDescription>
            </Field>
          </div>
        )}
      </Dialog>

      <Dialog
        open={detailTarget !== null}
        onClose={() => {
          // 确认框叠在详情之上时，Esc 不应把详情一起关掉
          if (!confirm) setDetailTarget(null);
        }}
        title={detailTarget ? `${detailTarget.username}` : "用户详情"}
        description="账户、连接与会话"
        className="max-w-2xl"
        footer={
          <>
            {detailTarget ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setConfirm({ kind: "logout", user: detailTarget })
                }
              >
                <LogOut className="size-3.5" />
                强制下线
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => setDetailTarget(null)}>
              关闭
            </Button>
          </>
        }
      >
        {detailLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            正在加载…
          </div>
        ) : null}

        {detail && detailTarget ? (
          <div className="space-y-5 text-sm">
            <section>
              <h4 className="mb-2 text-xs font-medium text-muted-foreground">
                基本信息
              </h4>
              <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                <DetailRow label="用户名" value={detail.user.username} />
                <DetailRow
                  label="角色"
                  value={detail.user.role === "admin" ? "管理员" : "普通用户"}
                />
                <DetailRow
                  label="状态"
                  value={detail.user.status === "active" ? "正常" : "已停用"}
                />
                <DetailRow label="邮箱" value={detail.user.email ?? "未绑定"} />
                <DetailRow
                  label="密码"
                  value={detail.user.has_password ? "已设置" : "未设置"}
                />
                <DetailRow
                  label="注册于"
                  value={formatTime(detail.user.created_at)}
                />
                <DetailRow
                  label="活跃会话"
                  value={`${detailTarget.active_sessions} 个`}
                />
                <DetailRow
                  label="最近活跃"
                  value={
                    detailTarget.last_active_at
                      ? formatTime(detailTarget.last_active_at)
                      : "从未登录"
                  }
                />
              </div>
              <div className="mt-3">
                <IdentifierBlock label="用户 ID" value={detail.user.id} />
              </div>
            </section>

            <section>
              <h4 className="mb-2 text-xs font-medium text-muted-foreground">
                TouchFish 连接（{detail.connections.length}）
              </h4>
              {detail.connections.length === 0 ? (
                <p className="text-muted-foreground">未连接任何服务器</p>
              ) : (
                <div className="space-y-2">
                  {detail.connections.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-md border border-border px-3 py-2"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">
                          {item.instance_name}
                        </span>
                        <StatusBadge tone="neutral">
                          {item.bind_channel === "platform"
                            ? "平台绑定"
                            : "旧版迁移"}
                        </StatusBadge>
                        {item.has_cached_session ? (
                          <StatusBadge tone="success">可静默续期</StatusBadge>
                        ) : null}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {item.tfv5_username} · uid {item.tfv5_uid} · 绑定于{" "}
                        {formatTime(item.bound_at)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h4 className="mb-2 text-xs font-medium text-muted-foreground">
                第三方绑定（{detail.oauth_links.length}）
              </h4>
              {detail.oauth_links.length === 0 ? (
                <p className="text-muted-foreground">未绑定第三方账号</p>
              ) : (
                <div className="space-y-2">
                  {detail.oauth_links.map((item) => (
                    <div
                      key={`${item.provider}:${item.provider_uid}`}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
                    >
                      <div className="min-w-0">
                        <span className="font-medium">{item.provider}</span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          {item.login ?? item.provider_uid}
                        </span>
                        <div className="text-xs text-muted-foreground">
                          {item.email ?? "无邮箱"} · 绑定于{" "}
                          {formatTime(item.linked_at)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <h4 className="mb-2 text-xs font-medium text-muted-foreground">
                会话（{detail.sessions.length}）
              </h4>
              {detail.sessions.length === 0 ? (
                <p className="text-muted-foreground">没有登录记录</p>
              ) : (
                <div className="space-y-1.5">
                  {detail.sessions.map((session) => (
                    <div
                      key={session.id}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5 text-xs last:border-0"
                    >
                      <div className="min-w-0">
                        <span className="text-foreground">
                          {describeAgent(session.user_agent)}
                        </span>
                        <span className="ml-2 font-mono text-muted-foreground">
                          {session.ip ?? "未知 IP"}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-muted-foreground">
                        {session.active ? (
                          <StatusBadge tone="success">在线</StatusBadge>
                        ) : session.revoked ? (
                          <StatusBadge tone="neutral">已吊销</StatusBadge>
                        ) : (
                          <StatusBadge tone="neutral">已过期</StatusBadge>
                        )}
                        <span className="tabular-nums">
                          最近{" "}
                          {formatTime(
                            session.last_seen_at ?? session.created_at,
                          )}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-lg border border-error-border bg-error-soft/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-medium">删除该用户</div>
                  <div className="text-xs text-muted-foreground">
                    会话、连接、第三方绑定与令牌一并清除，不可恢复
                  </div>
                </div>
                <Button
                  variant="ghost"
                  className="text-error-foreground hover:text-error-foreground"
                  disabled={me?.id === detailTarget.id}
                  onClick={() =>
                    setConfirm({ kind: "delete", user: detailTarget })
                  }
                >
                  <Trash2 className="size-3.5" />
                  删除
                </Button>
              </div>
            </section>
          </div>
        ) : null}
      </Dialog>

      {/* 放在最后：确认框可能由详情弹窗触发，需要盖在它上面 */}
      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirmSpec?.title ?? ""}
        description={confirmSpec?.description}
        detail={confirmSpec?.detail}
        confirmLabel={confirmSpec?.confirmLabel ?? "确认"}
        tone={confirmSpec?.tone ?? "danger"}
        confirmWord={confirmSpec?.confirmWord}
        onConfirm={runConfirm}
      />
    </PageWrapper>
  );
}

function Stat({
  label,
  value,
  className,
}: {
  label: string;
  value: number;
  className?: string;
}) {
  return (
    <div className={cn("rounded-lg border bg-card px-4 py-3", className)}>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-right">{value}</span>
    </div>
  );
}

function buildConfirmSpec(kind: ConfirmKind, user: AdminUser) {
  const sessions = user.active_sessions;
  switch (kind) {
    case "suspend":
      return {
        title: `停用 ${user.username}`,
        description: "停用后该用户无法登录，已签发的会话立即失效。",
        detail:
          sessions > 0
            ? `将吊销 ${sessions} 个活跃会话。可随时在同一位置恢复。`
            : "当前没有活跃会话。可随时在同一位置恢复。",
        confirmLabel: "停用",
        tone: "danger" as const,
        confirmWord: undefined,
      };
    case "logout":
      return {
        title: `强制下线 ${user.username}`,
        description: "使该用户全部会话失效，需要重新登录。",
        detail:
          sessions > 0
            ? `将吊销 ${sessions} 个活跃会话，账号状态不变。`
            : "当前没有活跃会话，此操作无实际效果。",
        confirmLabel: "强制下线",
        tone: "danger" as const,
        confirmWord: undefined,
      };
    case "grant":
      return {
        title: `授予 ${user.username} 管理员权限`,
        description: "管理员可管理全部用户、实例与 OAuth 配置。",
        detail: "权限提升会写入审计日志。",
        confirmLabel: "授予权限",
        tone: "default" as const,
        confirmWord: undefined,
      };
    case "revoke":
      return {
        title: `收回 ${user.username} 的管理员权限`,
        description: "该用户将降为普通用户，立即失去管理页访问权。",
        detail: "若该用户正在管理页操作，下一次请求会被拒绝。",
        confirmLabel: "收回权限",
        tone: "danger" as const,
        confirmWord: undefined,
      };
    case "delete":
      return {
        title: `删除 ${user.username}`,
        description: "不可恢复。会话、连接、第三方绑定与令牌都会被清除。",
        detail: (
          <>
            该用户有 {sessions} 个活跃会话、{user.connections} 个 TouchFish
            连接。
          </>
        ),
        confirmLabel: "永久删除",
        tone: "danger" as const,
        confirmWord: user.username,
      };
  }
}
