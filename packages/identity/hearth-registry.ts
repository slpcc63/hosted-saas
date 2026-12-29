import "server-only";

import { auth } from "@/packages/identity/auth";
import { ensureHearthClient, type ClientRegistry } from "@/packages/identity/hearth-client";

const registry: ClientRegistry = {
  find: async (clientId) =>
    (await auth.$context).adapter.findOne({ model: "oauthClient", where: [{ field: "clientId", value: clientId }] }),
  create: (body) => auth.api.adminCreateOAuthClient({ body })
};

export const ensureHearth = () => ensureHearthClient(registry);
