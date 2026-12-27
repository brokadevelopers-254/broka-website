import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHero } from "@/components/sections/PageHero";
import { SellHeroActions } from "@/components/sell/SellHeroActions";
import { SellPaths } from "@/components/sell/SellPaths";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Sell products online with BROKA",
  description: "Present your products clearly, reach more buyers and discuss any sale directly with them.",
  path: "/sell",
});

export default function SellPage() {
  return (
    <>
      <PageHero
        eyebrow="For sellers / BROKA marketplace"
        headline="Sell more, with a shop of your own."
        sub="List your products right here on BROKA and reach buyers across Kenya. Open an online store when you want your own shop link, message buyers directly and agree sales and payments together — BROKA does not process or hold funds."
      >
        <SellHeroActions />
      </PageHero>

      <section className="sec sell-route-intro" aria-labelledby="sell-route-title">
        <div className="wrap sell-route-intro-grid">
          <div><span className="t-eyebrow">Your next move</span><h2 className="t-h2" id="sell-route-title">The better buyer is not always the closest one.</h2></div>
          <p className="t-body-lg">Whether you have one product or a whole catalogue, make the details clear so interested buyers know how to reach you.</p>
        </div>
      </section>

      <section className="sec sell-route-paths" aria-label="Seller paths">
        <div className="wrap">
          <SellPaths />
        </div>
      </section>

      <section className="sec sell-route-flow" aria-labelledby="sell-flow-title">
        <div className="wrap sell-route-flow-grid">
          <div className="sell-route-poster" aria-hidden="true">
            <span>SELLER / READY</span>
            <strong>LIST<br /><em>ONCE.</em></strong>
            <small>Be understood by the right buyer.</small>
            <div className="sell-route-poster-bars"><i /><i /><i /><i /></div>
          </div>
          <div className="sell-route-flow-copy">
            <span className="t-eyebrow">Start with one product</span>
            <h2 className="t-h2" id="sell-flow-title">A premium listing takes minutes.</h2>
            <p className="t-body-lg">Add the details buyers need, upload strong photos and publish when everything looks right. Your listing becomes part of a marketplace that is designed to carry context forward.</p>
            <div className="sell-route-checks"><span>Product context</span><span>Seller signals</span><span>Clear next step</span></div>
            <div className="sell-route-actions"><Link href="/sell/listing" className="btn btn-primary">Create a listing <ArrowRight size={17} /></Link><Link href="/how-it-works" className="btn btn-ghost">How it works</Link></div>
          </div>
        </div>
      </section>
    </>
  );
}
