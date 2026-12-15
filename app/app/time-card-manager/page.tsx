import type { Metadata } from "next";
import { AppFooter } from "@/components/doxle/app-footer";
import { SiteHeader } from "@/components/site-header";
import { requireCurrentCustomer } from "@/packages/identity/customers";
import { getPublicRouting } from "@/lib/request-routing";
import { ensureSeedCatalog } from "@/lib/seed";

import { pickSentinelTab } from "./sentinel-tabs";
import { type SentinelQuery, SentinelView } from "./sentinel-view";

export const metadata: Metadata = { title: "Sentinel" };

// Sentinel's one page, in tabs (Inbox, Team, Schedule & rules, Reports, Settings).
export default async function TimeCardManagerPage({ searchParams }: { searchParams?: Promise<SentinelQuery> }) {
  const routing = await getPublicRouting();
  const redirectTo = routing.appHost ? "/time-card-manager" : "/app/time-card-manager";
  const { customer } = await requireCurrentCustomer(redirectTo);
  await ensureSeedCatalog();
  const query = (await searchParams) ?? {};

  return (
    <>
      <SiteHeader appMode />
      <SentinelView customerId={customer.id} query={query} routing={routing} tab={pickSentinelTab(query)} />
      <AppFooter />
    </>
  );
}
