"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { openStoreEntry } from "@/lib/store-setup/entry";

export default function StoreEntryPage() {
  const router = useRouter();

  useEffect(() => {
    void openStoreEntry((url) => router.replace(url));
  }, [router]);

  return (
    <main className="ss-page" aria-label="Opening My Store">
      <div className="ss-center-state" style={{ minHeight: "50vh" }}>
        <span className="ss-spinner ss-spinner-violet" style={{ width: 32, height: 32 }} role="status" aria-label="Opening My Store" />
      </div>
    </main>
  );
}
