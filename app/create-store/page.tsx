import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { pageMetadata } from "@/lib/seo";
import { ACCESS_COOKIE } from "@/lib/auth/session";
import { readSessionUserFromAccessToken } from "@/lib/auth/page-user";
import { StoreSetupWizard } from "@/components/store-setup/StoreSetupWizard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "Set up your online store · BROKA",
  description: "Open your BROKA online store — choose your link, categories, photos and share one link with buyers.",
  path: "/create-store",
  noIndex: true,
});

export default async function CreateStoreAliasPage() {
  const store = await cookies();
  const initialUser = await readSessionUserFromAccessToken(store.get(ACCESS_COOKIE)?.value);
  if (!initialUser) redirect("/account?next=/create-store");

  return (
    <main className="ss-page" aria-label="Set up your online store">
      <StoreSetupWizard user={initialUser} />
    </main>
  );
}
