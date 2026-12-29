import { DoxleProductPage, productMetadata } from "@/components/doxle/product-page";
import { cadencePage } from "@/lib/doxle-product-pages";

// Served only on www.doxleapps.com/cadence (see scripts/build-public-site.mjs).
export const metadata = productMetadata(cadencePage);

export default function CadenceProductPage() {
  return <DoxleProductPage p={cadencePage} />;
}
