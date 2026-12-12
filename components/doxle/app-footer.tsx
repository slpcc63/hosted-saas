import { doxleSiteUrl, doxleSupportEmail, doxleSupportHref } from "@/lib/doxle-brand";
import doxleD from "./doxle-d-128.png";

export function AppFooter() {
  return (
    <footer className="doxle-footer shell">
      <span className="doxle-footer-brand">
        <img alt="" height={20} src={doxleD.src} width={20} />
        © {new Date().getFullYear()} Doxle
      </span>
      <nav aria-label="Footer">
        <a href={doxleSiteUrl}>doxleapps.com</a>
        <a href={`${doxleSiteUrl}/privacy`}>Privacy</a>
        <a href={`${doxleSiteUrl}/terms`}>Terms</a>
        <a href={doxleSupportHref}>{doxleSupportEmail}</a>
      </nav>
    </footer>
  );
}
