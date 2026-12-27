"use client";

// The buyer's conversations with every store on BROKA: the account's
// Messages page (/account/messages). Signing in is the same SMS code as
// everywhere on the website. Each conversation opens on /negotiate - the
// website's chat page - with the list of conversations beside it on a wide
// screen. Ported from the web storefront's InboxView (broka/web).
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { useSessionUser } from "@/lib/auth/use-session-user";
import type { SessionUser } from "@/lib/auth/shared";
import { accountMessagesPath } from "@/lib/notifications";

import { AppPromo } from "@/components/app-promo/AppPromo";
import { AccountTabs } from "./AccountTabs";
import { ConversationList } from "./ConversationList";

export function InboxView({ initialUser }: { initialUser: SessionUser | null }) {
  const { ready, user } = useSessionUser(initialUser);

  if (!ready) {
    return (
      <p className="mh-muted" role="status">
        Loading…
      </p>
    );
  }

  if (!user) {
    return (
      <section className="mh-gate" data-testid="messages-signin-gate">
        <MessageCircle size={30} aria-hidden="true" />
        <h1>Sign in to see your messages</h1>
        <p>Use the phone number you message sellers with. Your conversations are the same ones as in the BROKA app.</p>
        <Link href={`/account?next=${encodeURIComponent(accountMessagesPath)}`} className="mh-btn-primary">
          Sign in
        </Link>
      </section>
    );
  }

  return (
    <div className="mh-center" data-testid="inbox-view">
      <AccountTabs active="messages" userId={user.id} />
      <header className="mh-page-head">
        <div>
          <p className="mh-kicker">YOUR ACCOUNT</p>
          <h1>Messages</h1>
          <p>Your conversations with sellers and stores on BROKA.</p>
        </div>
      </header>
      <AppPromo feature="calls" />
      <ConversationList userId={user.id} />
      <p className="mh-app-note">
        Chats about listings outside stores, and Zeno&apos;s messages, are in the BROKA app.
      </p>
    </div>
  );
}
