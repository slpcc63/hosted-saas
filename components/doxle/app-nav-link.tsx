"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

// A header link that marks itself as the current page (aria-current) so the nav shows where you are.
export function AppNavLink({ href, children }: { href: string; children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const current = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <a aria-current={current ? "page" : undefined} href={href}>
      {children}
    </a>
  );
}
