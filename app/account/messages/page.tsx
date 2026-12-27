import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ACCESS_COOKIE } from "@/lib/auth/session";
import { readSessionUserFromAccessToken } from "@/lib/auth/page-user";
import { InboxView } from "@/components/messaging/InboxView";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your messages — BROKA",
  description: "Your conversations with sellers and stores on BROKA.",
  robots: { index: false, follow: false },
};

export default async function AccountMessagesPage() {
  const store = await cookies();
  const initialUser = await readSessionUserFromAccessToken(store.get(ACCESS_COOKIE)?.value);

  return (
    <section className="account-auth-section signed-in mh-page" data-testid="messages-page">
      <div className="wrap account-auth-wrap">
        <InboxView initialUser={initialUser} />
      </div>
    </section>
  );
}
