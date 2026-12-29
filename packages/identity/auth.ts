import { oauthProvider } from "@better-auth/oauth-provider";
import { betterAuth } from "better-auth";
import { jwt } from "better-auth/plugins";

import { db } from "@/lib/db";
import { getEmailAndPasswordConfig } from "@/packages/identity/auth-password-config";
import { getBetterAuthOrigin, getBetterAuthTrustedOrigins } from "@/lib/deployment";
import { getGoogleProviderConfig } from "@/packages/identity/auth-provider-config";
import { sendPasswordResetEmail } from "@/packages/identity/auth-recovery";
import { refuseKeptAccount, removeEmptyProfile, sendDeleteAccountEmail, sendVerifyEmail } from "@/packages/identity/account-lifecycle";
import { nextClientId, nextClientSecret } from "@/packages/identity/hearth-client";

const authSecret =
  process.env.BETTER_AUTH_SECRET ?? "slpcc63-local-dev-secret-change-before-prod";
export const auth = betterAuth({
  appName: process.env.NEXT_PUBLIC_APP_NAME ?? "SLPCC63",
  secret: authSecret,
  baseURL: getBetterAuthOrigin(),
  trustedOrigins: getBetterAuthTrustedOrigins(),
  database: db,
  emailAndPassword: getEmailAndPasswordConfig(
    async ({ user, url }) => {
      await sendPasswordResetEmail({ user, url });
    }
  ),
  socialProviders: getGoogleProviderConfig({
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET
  }),
  // A confirmed email is needed only for signing in to the Doxle creative apps. Signing in here does not need it,
  // and no email is sent unless someone asks for one on the Account page.
  emailVerification: {
    sendOnSignUp: false,
    sendVerificationEmail: async ({ user, url }) => {
      await sendVerifyEmail({ user, url });
    }
  },
  user: {
    deleteUser: {
      enabled: true,
      // No email goes out for an account that has to stay (Better Auth logs the refusal here, and the Account page
      // does not offer it), and the link is refused again when it is used.
      sendDeleteAccountVerification: async ({ user, url }) => {
        await refuseKeptAccount(user);
        await sendDeleteAccountEmail({ user, url });
      },
      beforeDelete: async (user) => {
        await refuseKeptAccount(user);
      },
      afterDelete: async (user) => {
        await removeEmptyProfile(user);
      }
    }
  },
  plugins: [
    jwt(),
    // "Login with Doxle" for the creative apps. Hearth is the one client; it is registered from its settings.
    oauthProvider({
      loginPage: "/sign-in",
      consentPage: "/sign-in",
      accessTokenExpiresIn: 15 * 60,
      generateClientId: nextClientId,
      generateClientSecret: nextClientSecret,
      silenceWarnings: { oauthAuthServerConfig: true, openidConfig: true }
    })
  ]
});
