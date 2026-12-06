import type { Metadata } from "next";
import Link from "next/link";
import { EscrowExplainerSection } from "@/components/sections/EscrowExplainerSection";
import { PageHero } from "@/components/sections/PageHero";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "How independent escrow works",
  description: "Learn what an independent escrow service may do, watch BROKA’s 1:15 explainer, and check a provider’s terms before paying. BROKA does not handle buyer-seller funds.",
  path: "/escrow",
});

const checks = [
  {
    title: "Verify the provider",
    body: "Open the provider’s official website or app yourself. Do not rely on a payment link, paybill or “agent” supplied by the other party.",
  },
  {
    title: "Read its rules",
    body: "Check the provider’s fees, payment and release conditions, refund rules, and dispute process before you commit.",
  },
  {
    title: "Agree on the details",
    body: "Make sure you and the seller understand the transaction details and the conditions that would apply through the provider.",
  },
];

export default function EscrowPage() {
  return (
    <>
      <PageHero
        eyebrow="Payment guide"
        headline="Understand escrow before you pay."
        sub="If you and a seller agree on a deal, you may choose an independent escrow service. The provider—not BROKA—sets its process and handles any funds it accepts."
      >
        <Link href="#escrow-explainer" className="btn btn-primary">Watch the 1:15 explainer ↓</Link>
        <Link href="/terms#payments" className="btn btn-ghost">Payment terms</Link>
      </PageHero>

      <div id="escrow-explainer">
        <EscrowExplainerSection />
      </div>

      <section className="sec bg-1" aria-labelledby="provider-checklist-title">
        <div className="wrap">
          <div className="sec-header-center">
            <span className="t-eyebrow">Before choosing a service</span>
            <h2 className="t-h2" id="provider-checklist-title">Know what you’re agreeing to.</h2>
            <p className="t-body">Escrow providers operate independently and have their own terms. Review the details directly with the provider before paying.</p>
          </div>
          <div className="grid-3" style={{ marginTop: 40 }}>
            {checks.map((check, index) => (
              <article className="card" key={check.title}>
                <span className="t-eyebrow">0{index + 1}</span>
                <h3 className="t-h3" style={{ marginTop: 14 }}>{check.title}</h3>
                <p className="t-body" style={{ marginTop: 12 }}>{check.body}</p>
              </article>
            ))}
          </div>
          <p className="t-sm" style={{ textAlign: "center", marginTop: 28 }}>
            BROKA does not receive, process, hold, release or guarantee buyer-seller payments. Read the{" "}
            <Link href="/terms#payments">payment and escrow terms</Link>.
          </p>
        </div>
      </section>
    </>
  );
}
