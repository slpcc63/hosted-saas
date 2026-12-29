// Catalog seed data, kept free of database and server-only imports so the
// public homepage can render it at build time without a database (PLAN 1.3).
// lib/seed.ts writes this same data to the database for the app pages.

import type { MarketingProduct } from "@/packages/billing/products";

export type SeedPlan = {
  billingInterval: string;
  description: string;
  featuresIncluded: string[];
  isActive?: boolean;
  monthlyTextLimit?: number;
  name: string;
  price: number;
  sortOrder: number;
  // null: can't be bought. Only an admin can put an account on it.
  stripePriceLookupKey: string | null;
  textingEnabled?: boolean;
};

export type SeedProduct = {
  category: string;
  demoAvailable?: boolean;
  plans?: SeedPlan[];
  platform?: string;
  pricingModel: string;
  published?: boolean;
  shortDescription: string;
  slug: string;
  status?: string;
  title: string;
};

export const seedProducts: SeedProduct[] = [
  {
    title: "Sentinel",
    slug: "square-time-card-manager",
    category: "square_plugin",
    platform: "Square",
    pricingModel: "subscription",
    shortDescription: "Catch missed punches before they pile up: Sentinel spots missing clock-ins and clock-outs in Square and asks the employee for their real times.",
    status: "active",
    published: true,
    demoAvailable: true,
    plans: [
      {
        name: "Operations",
        description: "Missed-punch alerts and employee confirmations by email.",
        price: 79,
        billingInterval: "monthly",
        featuresIncluded: ["Email notifications"],
        sortOrder: 1,
        stripePriceLookupKey: "slpcc63_square_time_card_manager_operations_monthly",
        textingEnabled: false,
        monthlyTextLimit: 0
      },
      {
        name: "Scale",
        description: "Everything in Operations, plus text messages (up to 500 a month).",
        price: 149,
        billingInterval: "monthly",
        featuresIncluded: ["Email notifications", "Text notifications"],
        sortOrder: 2,
        stripePriceLookupKey: "slpcc63_square_time_card_manager_scale_monthly",
        textingEnabled: true,
        monthlyTextLimit: 500
      },
      // Free levels, given out on the admin page (packages/billing/free-levels.ts). isActive false
      // keeps them out of the public plan list, checkout and the "from $" price.
      {
        name: "Dry Run",
        description: "Everything in Sentinel, on your real Square data, with nothing sent.",
        price: 0,
        billingInterval: "monthly",
        featuresIncluded: ["Email notifications", "Text notifications"],
        isActive: false,
        sortOrder: 90,
        stripePriceLookupKey: null,
        textingEnabled: true,
        monthlyTextLimit: 500
      },
      {
        name: "Preview",
        description: "Everything in Sentinel, live and free for a limited time.",
        price: 0,
        billingInterval: "monthly",
        featuresIncluded: ["Email notifications", "Text notifications"],
        isActive: false,
        sortOrder: 91,
        stripePriceLookupKey: null,
        textingEnabled: true,
        monthlyTextLimit: 500
      }
    ]
  },
  {
    title: "Cadence",
    slug: "square-calendar-sink",
    category: "square_plugin",
    platform: "Square",
    pricingModel: "subscription",
    shortDescription: "Backlog placeholder. Not currently offered to customers.",
    status: "draft",
    published: false,
    demoAvailable: false
  },
  {
    title: "Custom iOS and Android App Development",
    slug: "custom-ios-android-app-development",
    category: "mobile_app_development",
    platform: "iOS + Android",
    pricingModel: "custom_quote",
    shortDescription: "Backlog placeholder. Not currently offered to customers.",
    status: "draft",
    published: false
  },
  {
    title: "Square Plugin Consulting and Custom Development",
    slug: "square-plugin-consulting-custom-development",
    category: "consulting",
    platform: "Square + Web",
    pricingModel: "custom_quote",
    shortDescription: "Backlog placeholder. Not currently offered to customers.",
    status: "draft",
    published: false
  }
];

// Same selection and ordering as getPublishedMarketingProducts() in packages/billing/products.ts,
// computed from the seed data instead of the database.
export function getPublishedSeedMarketingProducts(): MarketingProduct[] {
  const products = seedProducts
    .filter((product) => product.published === true && product.status === "active")
    .map((product): MarketingProduct => {
      const activePlans = (product.plans ?? []).filter((plan) => plan.isActive ?? true);
      const monthlyPrices = activePlans
        .filter((plan) => plan.billingInterval === "monthly")
        .map((plan) => plan.price);

      return {
        category: product.category,
        id: product.slug,
        monthlyStartingPrice: monthlyPrices.length ? Math.min(...monthlyPrices) : null,
        platform: product.platform ?? null,
        planCount: activePlans.length,
        pricingModel: product.pricingModel,
        shortDescription: product.shortDescription || null,
        slug: product.slug,
        title: product.title
      };
    });

  return products.sort((a, b) => {
    const modelOrder =
      (a.pricingModel === "subscription" ? 0 : 1) - (b.pricingModel === "subscription" ? 0 : 1);
    if (modelOrder !== 0) return modelOrder;
    const priceOrder = (a.monthlyStartingPrice ?? 999999) - (b.monthlyStartingPrice ?? 999999);
    if (priceOrder !== 0) return priceOrder;
    return a.title < b.title ? -1 : a.title > b.title ? 1 : 0;
  });
}
