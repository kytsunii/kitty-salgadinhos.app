import React from "react";
import { requireStaffProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { BlockedView } from "@/components/BlockedView";
import { HistoryClient } from "@/components/HistoryClient";
import type { Order } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HistoricoPage() {
  const { profile, blocked, demoMode } = await requireStaffProfile();
  if (blocked || !profile) return <BlockedView />;

  if (demoMode) {
    return (
      <AppShell userName={profile.nome} demoMode>
        <HistoryClient initialOrders={[]} initialTotal={0} demoMode />
      </AppShell>
    );
  }

  const supabase = await createClient();
  const { data, count } = await supabase
    .from("orders")
    .select(
      "*, order_items(*), creator:profiles!orders_created_by_fkey(nome), table:tables(id, nome, numero)",
      { count: "exact" }
    )
    .in("status_preparacao", ["entregue", "cancelado"])
    .order("created_at", { ascending: false })
    .range(0, 24);

  return (
    <AppShell userName={profile.nome}>
      <HistoryClient
        initialOrders={(data ?? []) as Order[]}
        initialTotal={count ?? 0}
      />
    </AppShell>
  );
}
