// Every installed extension must have a catalog product with the same slug. The subscription check
// (getActiveSubscriptionForProduct) joins on products.slug, so a mismatch means a paid subscription
// could never be found. Cadence's catalog entry used "square-calendar-sync" while its code uses
// "square-calendar-sink" (known item P5, fixed Dec 2026).
import assert from "node:assert/strict";
import test from "node:test";

import { seedProducts } from "../lib/catalog-data.ts";
import { extensionRegistry } from "../lib/extension-registry.ts";

test("each installed extension's product slug exists in the catalog", () => {
  const catalogSlugs = new Set(seedProducts.map((product) => product.slug));
  for (const definition of extensionRegistry.definitions) {
    assert.ok(
      catalogSlugs.has(definition.productSlug),
      `${definition.displayName} uses slug "${definition.productSlug}", which is not in lib/catalog-data.ts`
    );
  }
});

test("Cadence's catalog entry uses the slug its code and Square connections use", () => {
  const cadence = seedProducts.find((product) => product.title === "Cadence");
  assert.equal(cadence?.slug, "square-calendar-sink");
});
