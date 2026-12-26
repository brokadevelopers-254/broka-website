import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { pageMetadata } from "@/lib/seo";
import { ACCESS_COOKIE } from "@/lib/auth/session";
import { readSessionUserFromAccessToken } from "@/lib/auth/page-user";
import { MyStoreHub } from "@/components/store-setup/MyStoreHub";

export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({
  title: "My Store · BROKA",
  description: "Manage your BROKA online store — share your link, add products and edit your store details.",
  path: "/store-manage",
  noIndex: true,
});

export default async function StoreManagePage() {
  const store = await cookies();
  const initialUser = await readSessionUserFromAccessToken(store.get(ACCESS_COOKIE)?.value);
  if (!initialUser) redirect("/account?next=/store-manage");

  return (
    <main className="ss-page" aria-label="My Store">
      <MyStoreHub user={initialUser} />
    </main>
  );
}
