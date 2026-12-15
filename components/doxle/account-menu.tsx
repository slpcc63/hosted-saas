"use client";

import type { ReactNode } from "react";
import { useEffect, useRef } from "react";

// The business-name button on the right of the header. Opens a small menu with
// Account, Subscriptions, admin pages and Sign out. Closes on outside click, Escape or a link click.
export function AccountMenu({ label, initials, children }: { label: string; initials: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    function close(event: Event) {
      const menu = ref.current;
      if (!menu?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        menu.open = false;
        menu.querySelector("summary")?.focus();
        return;
      }
      if (!menu.contains(event.target as Node)) menu.open = false;
    }
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  return (
    <details className="doxle-account-menu" ref={ref}>
      <summary aria-label={`Account menu for ${label}`}>
        <span aria-hidden="true" className="doxle-avatar">
          {initials}
        </span>
        <span className="doxle-account-name">{label}</span>
        <span aria-hidden="true" className="doxle-caret" />
      </summary>
      <div
        className="doxle-account-panel"
        onClick={(event) => {
          if ((event.target as Element).closest("a") && ref.current) ref.current.open = false;
        }}
      >
        {children}
      </div>
    </details>
  );
}
