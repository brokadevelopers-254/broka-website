import type { Metadata } from "next";
import { cookies } from "next/headers";
import { ACCESS_COOKIE } from "@/lib/auth/session";
import { readSessionUserFromAccessToken } from "@/lib/auth/page-user";
import { SellerMessages } from "@/components/messaging/SellerMessages";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your customers — BROKA",
  description: "Answer customers who wrote to your BROKA store.",
  robots: { index: false, follow: false },
};

const ID = /^[A-Za-z0-9-]{1,64}$/;

function id(value: string | string[] | undefined): string | undefined {
  const v = Array.isArray(value) ? value[0] : value;
  return v && ID.test(v) ? v : undefined;
}

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function SellerMessagesPage({ searchParams }: Props) {
  const q = await searchParams;
  const store = id(q.store);
  const buyer = store ? id(q.buyer) : undefined;
  const product = buyer ? id(q.product) : undefined;

  const cookieStore = await cookies();
  const initialUser = await readSessionUserFromAccessToken(cookieStore.get(ACCESS_COOKIE)?.value);

  return (
    <section className="account-auth-section signed-in mh-page" data-testid="seller-messages-page">
      <div className="wrap account-auth-wrap">
        <SellerMessages initialUser={initialUser} store={store} buyer={buyer} product={product} />
      </div>
    </section>
  );
}
