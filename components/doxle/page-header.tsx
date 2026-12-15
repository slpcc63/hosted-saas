import type { ReactNode } from "react";

import cadenceIcon from "@/components/doxle/icons/cadence.webp";
import sentinelIcon from "@/components/doxle/icons/sentinel.webp";

const productIcons = { cadence: cadenceIcon, sentinel: sentinelIcon } as const;

type PageHeaderProps = {
  title: ReactNode;
  description?: ReactNode;
  /** Product icon shown left of the title. */
  product?: keyof typeof productIcons;
  /** A short status chip, e.g. "Running" or "Square needs attention". */
  status?: { label: ReactNode; tone?: "good" | "attention" | "neutral" };
  /** The page's main action (one button) and any secondary links. */
  actions?: ReactNode;
  /** Sits under the title row, e.g. tabs. */
  children?: ReactNode;
};

// One header layout for every app page: icon, title, status, main action, then an optional row of tabs.
export function PageHeader({ title, description, product, status, actions, children }: PageHeaderProps) {
  const icon = product ? productIcons[product] : null;
  return (
    <header className="doxle-page-header">
      <div className="doxle-page-header-row">
        <div className="doxle-page-title">
          {icon ? <img alt="" className="doxle-page-icon" height={48} src={icon.src} width={48} /> : null}
          <h1>{title}</h1>
          {status ? (
            <span className={`doxle-status-chip ${status.tone ?? "neutral"}`}>
              <span aria-hidden="true" className="doxle-status-dot" />
              {status.label}
            </span>
          ) : null}
        </div>
        {actions ? <div className="doxle-page-actions">{actions}</div> : null}
      </div>
      {description ? <p className="doxle-page-description">{description}</p> : null}
      {children}
    </header>
  );
}
