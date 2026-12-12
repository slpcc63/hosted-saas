import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AuthForm } from "@/components/auth/auth-form";
import { AppFooter } from "@/components/doxle/app-footer";
import { SiteHeader } from "@/components/site-header";
import { isGoogleAuthConfigured } from "@/packages/identity/auth-provider-config";
import { getSafeLocalRedirect } from "@/packages/identity/auth-redirect";
import { getPublicRouting } from "@/lib/request-routing";
import { getServerSession } from "@/packages/identity/auth/server";

export const metadata: Metadata = { title: "Sign in" };

type SignInPageProps = {
  searchParams?: Promise<{
    next?: string;
  }>;
};

export default async function SignInPage({ searchParams }: SignInPageProps) {
  const session = await getServerSession();
  const routing = await getPublicRouting();
  const googleEnabled = isGoogleAuthConfigured({
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET
  });

  if (session?.user) {
    redirect(routing.dashboardPath);
  }

  const params = await searchParams;
  const nextPath = getSafeLocalRedirect(params?.next, routing.dashboardPath);
  const resetPath = routing.appHost ? "/reset-password" : "/app/reset-password";

  return (
    <>
      <SiteHeader appMode />
      <main className="shell auth-page doxle-auth-page">
        <article className="dashboard-card auth-card doxle-auth-card">
          <h1>Sign in to Doxle</h1>
          <p>
            Owners and managers sign in here to set up Cadence and Sentinel for their
            Square business. Employees don&apos;t need an account: use the private link
            your manager sent you.
          </p>
          <AuthForm
            googleEnabled={googleEnabled}
            nextPath={nextPath}
            resetPath={resetPath}
          />
        </article>
      </main>
      <AppFooter />
    </>
  );
}
