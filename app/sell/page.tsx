import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MessageCircle, Store, Tag } from "lucide-react";
import { PageHero } from "@/components/sections/PageHero";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Sell products online with BROKA",
  description: "Present your products clearly, reach more buyers and discuss any sale directly with them.",
  path: "/sell",
});

const paths = [
  { index: "01", icon: Store, title: "Open your online store", body: "Your own shop link, logo, photos and catalogue in one place. Set it up right here on the web — no app download needed.", href: "/store-entry", label: "Open your online store" },
  { index: "02", icon: Tag, title: "Create a listing", body: "Photograph what you sell, add a clear price and location, and publish it to buyers across Kenya.", href: "/sell/listing", label: "Create a listing" },
  { index: "03", icon: MessageCircle, title: "Answer buyer questions directly", body: "Chat with buyers right here on BROKA. Agree the price, handover and payment directly with each buyer.", href: "/account?next=/browse", label: "Sign in to message buyers" },
];

export default function SellPage() {
  return (
    <>
      <PageHero
        eyebrow="For sellers / BROKA marketplace"
        headline="Sell more, with a shop of your own."
        sub="Create your account, open your online store and list your products right here on BROKA. Message buyers directly and agree sales and payments together — BROKA does not process or hold funds."
      >
        <Link href="/store-entry" className="btn btn-primary"><Store size={17} /> Open your online store <ArrowRight size={17} /></Link>
        <Link href="/sell/listing" className="btn btn-ghost">Create a listing</Link>
      </PageHero>

      <section className="sec sell-route-intro" aria-labelledby="sell-route-title">
        <div className="wrap sell-route-intro-grid">
          <div><span className="t-eyebrow">Your next move</span><h2 className="t-h2" id="sell-route-title">The better buyer is not always the closest one.</h2></div>
          <p className="t-body-lg">Whether you have one product or a whole catalogue, make the details clear so interested buyers know how to reach you.</p>
        </div>
      </section>

      <section className="sec sell-route-paths" aria-label="Seller paths">
        <div className="wrap">
          <div className="sell-route-path-grid">
            {paths.map(({ index, icon: Icon, title, body, href, label }) => (
              <article key={title} className="sell-route-path">
                <div className="sell-route-path-top"><span>{index}</span><Icon size={19} /></div>
                <h3>{title}</h3>
                <p>{body}</p>
                <Link href={href} className="preview-link">{label} <ArrowRight size={15} /></Link>
              </article>
            ))}
          </div>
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
