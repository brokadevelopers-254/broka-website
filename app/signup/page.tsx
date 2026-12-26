import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/auth/shared";

export const dynamic = "force-dynamic";

export default async function SignupAliasPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const sp = await searchParams;
  const next = safeNextPath(sp.next);
  const params = new URLSearchParams({ mode: "register" });
  if (next) params.set("next", next);
  redirect(`/account?${params.toString()}`);
}
