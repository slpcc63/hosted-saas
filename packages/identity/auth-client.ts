"use client";

import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import { createAuthClient } from "better-auth/react";

// The plugin carries a "Login with Doxle" request from an app through the sign-in form.
export const authClient = createAuthClient({ plugins: [oauthProviderClient()] });
