import { DoxleProductPage, productMetadata } from "@/components/doxle/product-page";
import { sentinelPage } from "@/lib/doxle-product-pages";

// Served only on www.doxleapps.com/sentinel (see scripts/build-public-site.mjs).
export const metadata = productMetadata(sentinelPage);

export default function SentinelProductPage() {
  return <DoxleProductPage p={sentinelPage} />;
}
