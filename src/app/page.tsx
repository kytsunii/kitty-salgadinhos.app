import React from "react";
import { requireStaffProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { BlockedView } from "@/components/BlockedView";
import { HomeClient } from "@/components/HomeClient";
import type { Order, StoreTable } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { profile, blocked, demoMode } = await requireStaffProfile();
  if (blocked || !profile) {
    return <BlockedView />;
  }

  if (demoMode) {
    return (
      <AppShell userName={profile.nome} demoMode>
        <HomeClient
          initialQueueOrders={[]}
          initialEncomendas={[]}
          initialTables={[]}
          userId={profile.id}
          demoMode
        />
      </AppShell>
    );
  }

  const supabase = await createClient();
  const [queueRes, encRes, tablesRes] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "*, order_items(*), creator:profiles!orders_created_by_fkey(nome), table:tables(id, nome, numero)"
      )
      .in("status_preparacao", ["aguardando_preparo", "em_preparo", "pronto"])
      .order("queue_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("orders")
      .select("*, order_items(*), creator:profiles!orders_created_by_fkey(nome)")
      .eq("tipo_atendimento", "encomenda")
      .neq("status_preparacao", "cancelado")
      .not("scheduled_at", "is", null)
      .order("scheduled_at", { ascending: true }),
    supabase.from("tables").select("*").order("numero", { ascending: true }),
  ]);

  return (
    <AppShell userName={profile.nome}>
      <HomeClient
        initialQueueOrders={(queueRes.data ?? []) as Order[]}
        initialEncomendas={(encRes.data ?? []) as Order[]}
        initialTables={(tablesRes.data ?? []) as StoreTable[]}
        userId={profile.id}
      />
    </AppShell>
  );
}
