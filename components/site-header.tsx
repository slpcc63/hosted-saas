import { SignOutButton } from "@/components/auth/sign-out-button";
import { AccountMenu } from "@/components/doxle/account-menu";
import { AppNavLink } from "@/components/doxle/app-nav-link";
import doxleD from "@/components/doxle/doxle-d-128.png";
import { ResponsiveNavMenu } from "@/components/responsive-nav-menu";
import { doxleSiteUrl } from "@/lib/doxle-brand";
import { getServerSession } from "@/packages/identity/auth/server";
import { getCustomerByUserId } from "@/packages/identity/customers";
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
  const customer = session?.user ? await getCustomerByUserId(session.user.id) : null;
  const appPath = (path: string) => (routing.appHost ? path : `/app${path}`);
  // The test-access page exists only outside production (it returns 404 there).
  const showTestAccess = admin && process.env.VERCEL_ENV !== "production";
  const accountLabel =
    customer?.companyName?.trim() || session?.user?.name?.trim() || session?.user?.email?.split("@")[0] || "Account";

  // Account, billing and admin pages live in the account menu, so the main bar only holds the products.
  const accountLinks = (
    <>
      <AppNavLink href={appPath("/account")}>Account</AppNavLink>
      <AppNavLink href={appPath("/subscriptions")}>Subscriptions</AppNavLink>
      {admin ? (
        <>
          <span className="doxle-menu-label">Admin</span>
          <AppNavLink href={appPath("/admin/products")}>Products</AppNavLink>
          <AppNavLink href={appPath("/admin/free-levels")}>Dry Run and Preview</AppNavLink>
          {showTestAccess ? <AppNavLink href={appPath("/admin/test-access")}>Test access</AppNavLink> : null}
        </>
      ) : null}
      <SignOutButton />
    </>
  );

  return (
    <header className="site-header doxle-header">
      <nav aria-label="Main" className="nav shell">
        <a className="brand doxle-brand" href={session?.user ? routing.dashboardPath : doxleSiteUrl}>
          <img alt="" height={32} src={doxleD.src} width={32} />
          Doxle
        </a>
        {session?.user ? (
          <>
            <ResponsiveNavMenu>
              <AppNavLink href={routing.dashboardPath}>Dashboard</AppNavLink>
              <AppNavLink href={appPath("/calendar-sink")}>Cadence</AppNavLink>
              <AppNavLink href={appPath("/time-card-manager")}>Sentinel</AppNavLink>
              {/* Phones: the account links sit at the bottom of the one Menu. */}
              <div className="doxle-menu-account">
                <span className="doxle-menu-label">{accountLabel}</span>
                {accountLinks}
              </div>
            </ResponsiveNavMenu>
            <AccountMenu initials={initialsFor(accountLabel)} label={accountLabel}>
              {accountLinks}
            </AccountMenu>
          </>
        ) : (
          <a className="doxle-header-link" href={doxleSiteUrl}>
            Back to doxleapps.com
          </a>
        )}
      </nav>
    </header>
  );
}

function initialsFor(label: string) {
  const words = label.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "D").slice(0, 2);
  return letters.toUpperCase();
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
