import type { ReactNode } from "react";
import doxleD from "./doxle-d-128.png";
import styles from "./doxle-legal.module.css";
import { doxleAppSignIn, doxleSupportEmail, doxleSupportHref } from "@/lib/doxle-contact";

export { styles as doxleLegalStyles };

export function DoxleLegalShell({ children }: { children: ReactNode }) {
  return <div className={styles.page}>
    <header className={styles.header}>
      <a className={styles.brand} href="/"><img src={doxleD.src} alt="" width={32} height={32} />Doxle</a>
      <a className={styles.signIn} href={doxleAppSignIn}>Sign in</a>
    </header>
    <main className={styles.main}><article className={styles.card}>{children}</article></main>
    <footer className={styles.footer}>
      <span>Doxle</span><a href="/privacy">Privacy</a><a href="/terms">Terms</a>
      <a href="/sentinel/sms-consent">Sentinel text consent</a><a href={doxleSupportHref}>{doxleSupportEmail}</a>
    </footer>
  </div>;
}
