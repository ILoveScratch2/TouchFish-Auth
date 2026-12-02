import { Link } from "react-router-dom";

import { useSiteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

export function LegalNotice({ className }: { className?: string }) {
  const { config } = useSiteConfig();
  const terms = config?.terms_content?.trim() ?? "";
  const privacy = config?.privacy_content?.trim() ?? "";

  const docs: { to: string; label: string }[] = [];
  if (terms) docs.push({ to: "/legal/terms", label: "《用户协议》" });
  if (privacy) docs.push({ to: "/legal/privacy", label: "《隐私政策》" });

  // 一份都没配：什么都不显示
  if (docs.length === 0) return null;

  return (
    <p className={cn("text-xs leading-relaxed text-muted-foreground", className)}>
      通过登录注册即代表同意
      {docs.map((doc, index) => (
        <span key={doc.to}>
          {index > 0 ? "和" : null}
          <Link
            to={doc.to}
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            {doc.label}
          </Link>
        </span>
      ))}
    </p>
  );
}
