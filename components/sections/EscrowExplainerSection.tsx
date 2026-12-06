import Link from "next/link";

import { EscrowExplainerVideo } from "./EscrowExplainerVideo";
import styles from "./escrow-explainer.module.css";

export function EscrowExplainerSection() {
  return (
    <section className={`sec bg-1 ${styles.section}`} aria-labelledby="escrow-section-title">
      <div className={`wrap ${styles.wrap}`}>
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.eyebrow}>Escrow basics</p>
            <h2 className="t-h2" id="escrow-section-title">What does escrow do?</h2>
          </div>
          <p className={styles.lead}>
            If you and a seller agree on a deal, you may choose an independent escrow service. It may hold the buyer’s
            payment and release it according to the agreed conditions and the provider’s own rules. The service—not
            BROKA—handles those funds.
          </p>
        </div>

        <EscrowExplainerVideo />

        <aside className={styles.notice} aria-label="Escrow payment safety">
          <span className={styles.noticeMark} aria-hidden="true">!</span>
          <p>
            <strong>Use the provider’s official channel.</strong> BROKA does not receive, process, hold, release or
            guarantee buyer-seller payments. Check the provider’s fees, terms, refunds and dispute process before
            paying. Open its official site or app yourself; do not use a payment link, paybill or “agent” sent by the
            other party.
          </p>
        </aside>

        <p className={styles.termsLink}>
          <Link href="/terms#payments">Read BROKA’s payment and escrow terms <span aria-hidden="true">→</span></Link>
        </p>
      </div>
    </section>
  );
}
