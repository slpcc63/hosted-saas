import type { Metadata } from "next";
import { AppFooter } from "@/components/doxle/app-footer";
import { SiteHeader } from "@/components/site-header";
import { requireCurrentCustomer } from "@/packages/identity/customers";
import { getPublicRouting } from "@/lib/request-routing";

import { pickSentinelTab } from "../sentinel-tabs";
import { type SentinelQuery, SentinelView } from "../sentinel-view";

export const metadata: Metadata = { title: "Sentinel" };

// Kept as its own address (forms and emails return here); shows the same tabbed Sentinel page.
export default async function ManagerResponsesPage({ searchParams }: { searchParams?: Promise<SentinelQuery> }) {
  const routing = await getPublicRouting();
  const redirectTo = routing.appHost ? "/time-card-manager/responses" : "/app/time-card-manager/responses";
  const { customer } = await requireCurrentCustomer(redirectTo);
  const query = (await searchParams) ?? {};

  return (
    <>
      <SiteHeader appMode />
      <SentinelView customerId={customer.id} query={query} routing={routing} tab={pickSentinelTab(query)} />
      <AppFooter />
    </>
  );
}
