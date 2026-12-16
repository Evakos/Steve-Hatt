"use client";

import Link, { useLinkStatus } from "next/link";
import { Loader2 } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

/**
 * Link that shows immediate feedback while Next.js is rendering the next route: dims slightly and shows a
 * small spinner. Use anywhere the admin navigates (tabs, filters, pagination, sidebar) so a click never
 * feels dead while the server builds the page.
 */
export default function PendingLink({
  className = "",
  children,
  spinnerClassName = "h-3.5 w-3.5",
  spinnerPosition = "before",
  ...rest
}: Omit<ComponentProps<typeof Link>, "className"> & {
  className?: string;
  spinnerClassName?: string;
  spinnerPosition?: "before" | "after";
  children: ReactNode;
}) {
  const { pending } = useLinkStatus();
  const spinner = pending ? <Loader2 className={`${spinnerClassName} animate-spin`} aria-hidden="true" /> : null;
  return (
    <Link
      {...rest}
      aria-busy={pending || undefined}
      className={`${className} inline-flex items-center gap-1.5 ${pending ? "opacity-70" : ""}`}
    >
      {spinnerPosition === "before" ? spinner : null}
      {children}
      {spinnerPosition === "after" ? spinner : null}
    </Link>
  );
}
