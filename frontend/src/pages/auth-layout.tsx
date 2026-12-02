import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  authContainerVariants,
  authItemVariants,
  easings,
} from "@/components/ui/motion";
import { ShellThemeToggle } from "@/components/app-shell";
import { LegalNotice } from "@/components/legal-notice";
import { useSiteName } from "@/lib/site";
import { cn } from "@/lib/utils";

interface AuthLayoutProps {
  title: string;
  description?: ReactNode;
  eyebrow?: string;
  footer?: ReactNode;
  children: ReactNode;
}

export function AuthLayout({
  title,
  description,
  eyebrow,
  footer,
  children,
}: AuthLayoutProps) {
  const reduced = useReducedMotion();
  const siteName = useSiteName();
  return (
    <div className="h-dvh overflow-y-auto overscroll-contain px-4 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+6rem)] [@media(min-height:900px)]:pb-6">
      <div className="flex min-h-full flex-col gap-4">
        <motion.div
          className="flex shrink-0 justify-end gap-2"
          initial={reduced ? { opacity: 0 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={reduced ? { duration: 0 } : { duration: 0.15 }}
        >
          <ShellThemeToggle />
        </motion.div>

        <motion.div
          initial="hidden"
          animate="visible"
          variants={reduced ? undefined : authContainerVariants}
          className="my-auto w-full max-w-md shrink-0 self-center"
        >
          <Card className="overflow-hidden">
            <CardHeader className="text-center">
              <motion.div
                variants={reduced ? undefined : authItemVariants}
                className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border bg-background p-2 text-foreground"
              >
                <img
                  src="/logo.png"
                  alt={siteName}
                  className="h-full w-full object-contain"
                />
              </motion.div>
              {eyebrow ? (
                <motion.div variants={reduced ? undefined : authItemVariants}>
                  <p className="text-xs text-muted-foreground">{eyebrow}</p>
                </motion.div>
              ) : null}
              <motion.div variants={reduced ? undefined : authItemVariants}>
                <CardTitle className="font-display text-2xl">{title}</CardTitle>
              </motion.div>
              {description ? (
                <motion.div variants={reduced ? undefined : authItemVariants}>
                  {/* Hello World! */}
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.div
                      key={
                        typeof description === "string" ? description : "node"
                      }
                      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                      transition={
                        reduced
                          ? { duration: 0 }
                          : { duration: 0.18, ease: easings.easeOutExpo }
                      }
                    >
                      <CardDescription>{description}</CardDescription>
                    </motion.div>
                  </AnimatePresence>
                </motion.div>
              ) : null}
            </CardHeader>
            <CardContent>{children}</CardContent>
          </Card>
          {footer ? (
            <motion.div
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={
                reduced
                  ? { duration: 0 }
                  : { duration: 0.3, ease: easings.easeOutExpo, delay: 0.25 }
              }
              className="mt-4 text-center text-sm text-muted-foreground"
            >
              {footer}
            </motion.div>
          ) : null}
          <div className="mt-4 space-y-2 pb-2 text-center text-xs text-muted-foreground">
            <LegalNotice />
            <div>
              <Link
                to="/about"
                className="underline-offset-4 hover:text-foreground hover:underline"
              >
                关于本站
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

/** 单个入场元素，Layout 内继承错开 */
export function AuthItem({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      variants={reduced ? undefined : authItemVariants}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/** 表单内部字段再错开一次 */
export function AuthForm({
  children,
  onSubmit,
  className,
}: {
  children: ReactNode;
  onSubmit: (event: React.FormEvent) => void;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.form
      variants={reduced ? undefined : authContainerVariants}
      onSubmit={onSubmit}
      className={cn("space-y-4", className)}
    >
      {children}
    </motion.form>
  );
}
