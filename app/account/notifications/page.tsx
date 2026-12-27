import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ACCESS_COOKIE } from "@/lib/auth/session";
import { readSessionUserFromAccessToken } from "@/lib/auth/page-user";
import { NotificationCenter } from "@/components/messaging/NotificationCenter";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your updates — BROKA",
  description: "Order updates, and how BROKA tells you about them.",
  robots: { index: false, follow: false },
};

export default async function AccountNotificationsPage() {
  const store = await cookies();
  const initialUser = await readSessionUserFromAccessToken(store.get(ACCESS_COOKIE)?.value);

  return (
    <section className="account-auth-section signed-in mh-page" data-testid="updates-page">
      <div className="wrap account-auth-wrap">
        <NotificationCenter initialUser={initialUser} />
      </div>
    </section>
  );
}
