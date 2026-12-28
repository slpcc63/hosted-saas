import type { ReactNode } from "react";

import handoffIcon from "@/components/doxle/icons/handoff.webp";
import { doxleSiteUrl } from "@/lib/doxle-brand";

import { signOutStaffAction } from "./actions";
import "./staff.css";

type StaffShellProps = { appHost: boolean; children: ReactNode; signedIn: boolean };

// Staff see only Handoff: no dashboard menu, no billing, no other products.
export function StaffShell({ appHost, children, signedIn }: StaffShellProps) {
  const home = appHost ? "/handoff/staff" : "/app/handoff/staff";
  return (
    <>
      <header className="site-header doxle-header">
        <nav aria-label="Main" className="nav shell handoff-staff-nav">
          <a className="brand doxle-brand" href={home}>
            <img alt="" height={32} src={handoffIcon.src} width={32} />
            Handoff
          </a>
          {signedIn ? (
            <form action={signOutStaffAction}>
              <input name="appHost" type="hidden" value={appHost ? "1" : "0"} />
              <button className="pill pill-button" type="submit">Sign out</button>
            </form>
          ) : null}
        </nav>
      </header>
      {children}
      <footer className="handoff-staff-footer shell">
        <span>Handoff by Doxle</span>
        <a href={`${doxleSiteUrl}/privacy`}>Privacy</a>
        <a href={`${doxleSiteUrl}/terms`}>Terms</a>
      </footer>
    </>
  );
}
