// Extension registry: the one place a product declares the facts that shared code needs about it.
// Shared code looks products up here instead of writing "if this product … else that product".
// This file must stay product-neutral: no product names, ids or vendor-specific defaults.

// Settings for one outside service a product connects to through OAuth. The provider's name is the
// key in `connections` (e.g. a POS or scheduling service); this file never names a provider.
export type ConnectionSettings = {
  // OAuth scopes requested when the product's own scopes setting is not configured.
  readonly defaultScopes: readonly string[];
  // Legacy shared-root deployments may read the provider's unprefixed settings for this product.
  readonly legacyUnprefixedSettings?: boolean;
  // Legacy shared-root redirect URI used when the product's own redirect setting is not configured.
  readonly legacyRedirectUri?: string;
  // This product owns the connection row saved before connections were split per product (stored
  // with no product id). At most one product per provider may claim it.
  readonly ownsLegacySharedConnection?: boolean;
};

// A QA deployment that opens straight into one product. Each value names the environment setting
// to read (the setting names are the product's own; shared code only reads what is named here).
export type QaFocusSettings = {
  // Hostname that should open straight into this product (e.g. a QA subdomain).
  readonly hostSetting: string;
  // Overrides the app origin used in links and auth when set.
  readonly appOriginSetting: string;
  // Database URL that takes precedence over DATABASE_URL on the shared runtime when set.
  readonly databaseUrlSetting: string;
};

// A product's own address served by the shared app. The setting names the hostname to answer on;
// its home page opens at rootPath (an app path without the /app prefix). Unset = no own address.
export type OwnHostSettings = {
  readonly hostSetting: string;
  readonly rootPath: string;
};

export type ExtensionDefinition = {
  // Runtime id (SLPCC63_PRODUCT_RUNTIME value, products/<id> folder).
  readonly technicalId: string;
  readonly displayName: string;
  // Catalog / billing / installation id (products.slug, plugin_id columns).
  readonly productSlug: string;
  // Path of the product's own home page inside the customer app.
  readonly homePath: string;
  // Prefix for the product's own environment settings, e.g. <PREFIX>_DATABASE_URL.
  readonly environmentPrefix: string;
  // Outside services the product connects to, keyed by provider name. Absent for products that
  // connect to none.
  readonly connections?: Readonly<Record<string, ConnectionSettings>>;
  // Present only for a product with a dedicated QA deployment.
  readonly qa?: QaFocusSettings;
  // Present only for a product with its own address (e.g. a product subdomain) on the shared app.
  readonly ownHost?: OwnHostSettings;
};

export type ExtensionRegistry<T extends ExtensionDefinition> = {
  readonly definitions: readonly T[];
  readonly technicalIds: readonly T["technicalId"][];
  byTechnicalId(id: T["technicalId"]): T;
  findByTechnicalId(id: string | null | undefined): T | null;
  byProductSlug(slug: T["productSlug"]): T;
};

const environmentPrefixPattern = /^[A-Z][A-Z0-9_]*[A-Z0-9]$/;
const homePathPattern = /^\/[a-z0-9-]+(\/[a-z0-9-]+)*$/;

export function createExtensionRegistry<const T extends ExtensionDefinition>(
  definitions: readonly T[]
): ExtensionRegistry<T> {
  const seen = {
    id: new Set<string>(),
    slug: new Set<string>(),
    prefix: new Set<string>(),
    legacyOwner: new Set<string>()
  };

  for (const definition of definitions) {
    if (!definition.technicalId || seen.id.has(definition.technicalId)) {
      throw new Error(`Extension id must be present and unique: "${definition.technicalId}".`);
    }
    if (!definition.productSlug || seen.slug.has(definition.productSlug)) {
      throw new Error(`Extension product slug must be present and unique: "${definition.productSlug}".`);
    }
    if (!environmentPrefixPattern.test(definition.environmentPrefix) || seen.prefix.has(definition.environmentPrefix)) {
      throw new Error(`Extension environment prefix must be UPPER_SNAKE and unique: "${definition.environmentPrefix}".`);
    }
    if (!homePathPattern.test(definition.homePath)) {
      throw new Error(`Extension home path must look like /some-path: "${definition.homePath}".`);
    }
    for (const [provider, connection] of Object.entries(definition.connections ?? {})) {
      if (connection.defaultScopes.length === 0) {
        throw new Error(`Extension "${definition.technicalId}" declares ${provider} without default scopes.`);
      }
      if (connection.ownsLegacySharedConnection) {
        if (seen.legacyOwner.has(provider)) {
          throw new Error(`Only one extension may own the legacy shared ${provider} connection.`);
        }
        seen.legacyOwner.add(provider);
      }
    }

    seen.id.add(definition.technicalId);
    seen.slug.add(definition.productSlug);
    seen.prefix.add(definition.environmentPrefix);
  }

  const byId = new Map(definitions.map((definition) => [definition.technicalId, definition]));
  const bySlug = new Map(definitions.map((definition) => [definition.productSlug, definition]));

  return {
    definitions,
    technicalIds: definitions.map((definition) => definition.technicalId),
    byTechnicalId(id) {
      const definition = byId.get(id);
      if (!definition) throw new Error(`Unknown extension id "${id}".`);
      return definition;
    },
    findByTechnicalId(id) {
      return id ? byId.get(id) ?? null : null;
    },
    byProductSlug(slug) {
      const definition = bySlug.get(slug);
      if (!definition) throw new Error(`Unknown extension product slug "${slug}".`);
      return definition;
    }
  };
}
