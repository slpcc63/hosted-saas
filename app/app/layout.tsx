import type { Metadata } from "next";

import appleTouchIcon from "@/components/doxle/apple-touch-icon.png";
import favicon from "@/components/doxle/favicon-48.png";

// Every signed-in app page: Doxle tab titles ("Dashboard · Doxle"), Doxle icon, kept out of search.
export const metadata: Metadata = {
  title: { default: "Doxle", template: "%s · Doxle" },
  description: "Your Doxle account for Cadence and Sentinel.",
  icons: { icon: favicon.src, apple: appleTouchIcon.src },
  robots: { index: false, follow: false }
};

export default function AppSectionLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
