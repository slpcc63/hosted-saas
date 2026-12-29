import appleTouchIcon from "@/components/doxle/apple-touch-icon.png";
import handoffIcon from "@/components/doxle/icons/handoff.webp";

import { isHandoffPreviewEnabled } from "../../preview";

// Makes "Add to Home Screen" open Handoff like an app. /app/… addresses work on every host.
export function GET() {
  if (!isHandoffPreviewEnabled()) return new Response("Not found", { status: 404 });
  return Response.json(
    {
      name: "Handoff",
      short_name: "Handoff",
      start_url: "/app/handoff/staff",
      scope: "/",
      display: "standalone",
      background_color: "#F7F8FC",
      theme_color: "#354AC8",
      icons: [
        { src: handoffIcon.src, sizes: `${handoffIcon.width}x${handoffIcon.height}`, type: "image/webp" },
        { src: appleTouchIcon.src, sizes: `${appleTouchIcon.width}x${appleTouchIcon.height}`, type: "image/png" }
      ]
    },
    { headers: { "Content-Type": "application/manifest+json" } }
  );
}
