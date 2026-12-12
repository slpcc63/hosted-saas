import { SignOutButton } from "@/components/auth/sign-out-button";
import { AppNavLink } from "@/components/doxle/app-nav-link";
import doxleD from "@/components/doxle/doxle-d-128.png";
import { ResponsiveNavMenu } from "@/components/responsive-nav-menu";
import { doxleSiteUrl } from "@/lib/doxle-brand";
import { getServerSession } from "@/packages/identity/auth/server";
import { isAdmin } from "@/packages/identity/authorization";
import { getPublicRouting } from "@/lib/request-routing";

type SiteHeaderProps = {
  appMode?: boolean;
  /**
   * Keeps the pre-Doxle header. Used only by pages tied to the approved Twilio campaign
   * (employee time-card pages), which stay exactly as they are until the new campaign is approved.
   */
  legacyBrand?: boolean;
};

export async function SiteHeader({ appMode = false, legacyBrand = false }: SiteHeaderProps) {
  if (!appMode) return <LegacyPublicHeader />;
  if (legacyBrand) return <LegacyAppHeader />;
  return <DoxleAppHeader />;
}

async function DoxleAppHeader() {
  const routing = await getPublicRouting();
  const session = await getServerSession();
  const admin = session?.user ? await isAdmin(session.user.id) : false;
  const appPath = (path: string) => (routing.appHost ? path : `/app${path}`);
  // The test-access page exists only outside production (it returns 404 there).
  const showTestAccess = admin && process.env.VERCEL_ENV !== "production";

  return (
    <header className="site-header doxle-header">
      <nav aria-label="Main" className="nav shell">
        <a className="brand doxle-brand" href={session?.user ? routing.dashboardPath : doxleSiteUrl}>
          <img alt="" height={32} src={doxleD.src} width={32} />
          Doxle
        </a>
        {session?.user ? (
          <ResponsiveNavMenu>
            <AppNavLink href={routing.dashboardPath}>Dashboard</AppNavLink>
            <AppNavLink href={appPath("/calendar-sink")}>Cadence</AppNavLink>
            <AppNavLink href={appPath("/time-card-manager")}>Sentinel</AppNavLink>
            <AppNavLink href={appPath("/subscriptions")}>Subscriptions</AppNavLink>
            <AppNavLink href={appPath("/account")}>Account</AppNavLink>
            {admin ? (
              <span className="doxle-admin-links">
                <span className="doxle-admin-label">Admin</span>
                <AppNavLink href={appPath("/admin/products")}>Products</AppNavLink>
                {showTestAccess ? <AppNavLink href={appPath("/admin/test-access")}>Test access</AppNavLink> : null}
              </span>
            ) : null}
            <SignOutButton />
          </ResponsiveNavMenu>
        ) : (
          <a className="doxle-header-link" href={doxleSiteUrl}>
            Back to doxleapps.com
          </a>
        )}
      </nav>
    </header>
  );
}

// Unchanged pre-Doxle header for the employee time-card pages (approved Twilio campaign).
async function LegacyAppHeader() {
  const routing = await getPublicRouting();
  const session = await getServerSession();
  const admin = session?.user ? await isAdmin(session.user.id) : false;

  return (
    <header className="site-header shell">
      <nav className="nav">
        <a className="brand" href="/">
          SLPCC63
        </a>
        <ResponsiveNavMenu>
          <a href={routing.marketingHref}>Marketing Site</a>
          <a href={routing.dashboardPath}>Dashboard</a>
          <a href={routing.appHost ? "/calendar-sink" : "/app/calendar-sink"}>Calendar Sync</a>
          <a href={routing.appHost ? "/time-card-manager" : "/app/time-card-manager"}>Time Card Manager</a>
          <a href={routing.appHost ? "/subscriptions" : "/app/subscriptions"}>Subscriptions</a>
          <a href={routing.appHost ? "/account" : "/app/account"}>Account</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          {admin ? (
            <a href={routing.appHost ? "/admin/products" : "/app/admin/products"}>Admin Products</a>
          ) : null}
          <SignOutButton />
        </ResponsiveNavMenu>
      </nav>
    </header>
  );
}

// Unchanged header for the public pages tied to the approved Twilio campaign (/privacy, /terms, SMS consent).
async function LegacyPublicHeader() {
  const routing = await getPublicRouting();

  return (
    <header className="site-header shell">
      <nav className="nav">
        <a className="brand" href="/">
          SLPCC63
        </a>
        <ResponsiveNavMenu>
          <a href="#products">Products</a>
          <a href="#filters">Filters</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
          <a href={routing.launchProductHref}>App</a>
          <a className="pill primary" href={routing.launchProductHref}>
            Launch Product
          </a>
        </ResponsiveNavMenu>
      </nav>
    </header>
  );
}
