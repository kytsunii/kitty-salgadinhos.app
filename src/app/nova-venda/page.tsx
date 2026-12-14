import React from "react";
import { requireStaffProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { BlockedView } from "@/components/BlockedView";
import { NewSaleClient } from "@/components/NewSaleClient";
import type { Product, StoreTable } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function NovaVendaPage() {
  const { profile, blocked, demoMode } = await requireStaffProfile();
  if (blocked || !profile) return <BlockedView />;

  if (demoMode) {
    return (
      <AppShell userName={profile.nome} demoMode>
        <NewSaleClient activeProducts={[]} tables={[]} demoMode />
      </AppShell>
    );
  }

  const supabase = await createClient();
  const [prodRes, tablesRes] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .eq("ativo", true)
      .order("nome", { ascending: true }),
    supabase.from("tables").select("*").order("numero", { ascending: true }),
  ]);

  return (
    <AppShell userName={profile.nome}>
      <NewSaleClient
        activeProducts={(prodRes.data ?? []) as Product[]}
        tables={(tablesRes.data ?? []) as StoreTable[]}
      />
    </AppShell>
  );
}
