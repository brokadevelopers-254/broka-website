import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { StoreExplainer } from "@/components/store-setup/StoreExplainer";

export const metadata: Metadata = pageMetadata({
  title: "Your online store · BROKA",
  description: "Your whole shop behind one link. See how a BROKA online store helps buyers find everything you sell.",
  path: "/store-explainer",
});

export default function StoreExplainerPage() {
  return (
    <div className="ss-page">
      <StoreExplainer />
    </div>
  );
}
