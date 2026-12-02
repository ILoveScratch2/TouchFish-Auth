import { useEffect } from "react";
import { Link, useNavigate, useNavigationType } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

import { MarkdownView } from "@/components/markdown";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageWrapper } from "@/components/ui/motion";
import { useSiteConfig, useSiteName } from "@/lib/site";

export type LegalKind = "terms" | "privacy";

const DOCS: Record<LegalKind, { title: string; description: string }> = {
  terms: {
    title: "用户协议",
    description: "使用本站服务前，请先阅读以下条款",
  },
  privacy: {
    title: "隐私政策",
    description: "我们如何收集、使用与保护你的信息",
  },
};

/**
 * 站内协议正文页
 */
export function LegalPage({ kind }: { kind: LegalKind }) {
  const siteName = useSiteName();
  const { config, loading } = useSiteConfig();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const doc = DOCS[kind];

  const content = (
    kind === "terms" ? config?.terms_content : config?.privacy_content
  )?.trim() ?? "";

  useEffect(() => {
    document.title = `${doc.title} · ${siteName}`;
  }, [doc.title, siteName]);

  // 直接打开链接（POP）时没有站内上一页可退，回登录页
  function goBack() {
    if (navigationType === "POP") navigate("/login");
    else navigate(-1);
  }

  return (
    <div className="h-dvh overflow-y-auto overscroll-contain bg-background px-4 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+6rem)] [@media(min-height:900px)]:pb-6 sm:px-8 sm:pt-8">
      <PageWrapper className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-8">
        <header className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/logo.png"
              alt={siteName}
              className="size-10 shrink-0 rounded-xl border bg-background object-contain p-1"
            />
            <div className="min-w-0">
              <h1 className="truncate font-display text-2xl font-semibold">
                {siteName}
              </h1>
              <p className="mt-0.5 truncate text-sm text-muted-foreground">
                {doc.title}
              </p>
            </div>
          </div>
          <Button variant="outline" onClick={goBack}>
            <ArrowLeft className="size-3.5" />
            返回
          </Button>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>{doc.title}</CardTitle>
            <CardDescription>{doc.description}</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-sm text-muted-foreground">正在读取文档…</p>
            ) : content ? (
              <MarkdownView content={content} />
            ) : (
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">
                  本站尚未配置{doc.title}。
                </p>
                <p className="text-xs text-muted-foreground">
                  需管理员配置！
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <footer className="pt-2 text-center text-xs text-muted-foreground">
          <Link
            to="/about"
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            关于本站
          </Link>
        </footer>
      </PageWrapper>
    </div>
  );
}
