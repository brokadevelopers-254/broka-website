import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ID_RE } from "@/lib/messaging/messages";

export const metadata: Metadata = {
  title: "Seller profile — BROKA",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function firstParam(v: string | string[] | undefined): string | null {
  return Array.isArray(v) ? (v[0] ?? null) : typeof v === "string" ? v : null;
}

/** Compatibility alias for links using Flutter/web `/user-profile?user_id=...`. */
export default async function UserProfileAliasPage({ searchParams }: Props) {
  const query = await searchParams;
  const raw = firstParam(query.user_id) ?? firstParam(query.userId) ?? firstParam(query.id);
  const id = raw?.trim() ?? "";
  if (!ID_RE.test(id)) notFound();
  redirect(`/users/${encodeURIComponent(id)}`);
}
