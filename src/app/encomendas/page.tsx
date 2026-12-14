import React from "react";
import { requireStaffProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { BlockedView } from "@/components/BlockedView";
import { EncomendasClient } from "@/components/EncomendasClient";
import type { Order } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function EncomendasPage() {
  const { profile, blocked, demoMode } = await requireStaffProfile();
  if (blocked || !profile) return <BlockedView />;

  if (demoMode) {
    return (
      <AppShell userName={profile.nome} demoMode>
        <EncomendasClient initialEncomendas={[]} demoMode />
      </AppShell>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("orders")
    .select("*, order_items(*), creator:profiles!orders_created_by_fkey(nome)")
    .eq("tipo_atendimento", "encomenda")
    .order("scheduled_at", { ascending: true });

  return (
    <AppShell userName={profile.nome}>
      <EncomendasClient initialEncomendas={(data ?? []) as Order[]} />
    </AppShell>
  );
}
