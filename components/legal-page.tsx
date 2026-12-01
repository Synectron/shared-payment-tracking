import type { ReactNode } from "react";
import Link from "next/link";
import { SiteFooter } from "@/components/site-footer";
import { ThemeToggle } from "@/components/theme-toggle";

export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-2xl flex-1 flex-col px-4 py-10">
      <div className="mb-8 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-primary">
            <Link href="/" className="hover:underline">
              Settora
            </Link>
          </p>
          <h1 className="font-heading text-3xl tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Last updated {updated}
          </p>
        </div>
        <ThemeToggle />
      </div>

      <article className="prose-legal flex-1 space-y-5 text-sm leading-relaxed text-foreground">
        {children}
      </article>

      <p className="mt-10 text-xs text-muted-foreground">
        <Link href="/privacy" className="underline-offset-2 hover:underline">
          Privacy
        </Link>
        {" · "}
        <Link href="/terms" className="underline-offset-2 hover:underline">
          Terms
        </Link>
        {" · "}
        <Link href="/" className="underline-offset-2 hover:underline">
          Home
        </Link>
      </p>

      <SiteFooter className="mt-8 -mx-4" />
    </div>
  );
}

export function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <h2 className="font-heading text-lg tracking-tight">{title}</h2>
      <div className="space-y-2 text-muted-foreground [&_a]:text-primary [&_a]:underline-offset-2 hover:[&_a]:underline [&_strong]:text-foreground">
        {children}
      </div>
    </section>
  );
}
