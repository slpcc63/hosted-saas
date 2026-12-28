import { DoxleProductPage, productMetadata } from "@/components/doxle/product-page";
import { handoffPage } from "@/lib/doxle-product-pages";

// Served only on www.doxleapps.com/handoff (see scripts/build-public-site.mjs).
export const metadata = productMetadata(handoffPage);

export default function HandoffProductPage() {
  return <DoxleProductPage p={handoffPage} />;
}
