import React from "react";
import { requireStaffProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { BlockedView } from "@/components/BlockedView";
import { ProductsClient } from "@/components/ProductsClient";
import type { Product } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ProdutosPage() {
  const { profile, blocked, demoMode } = await requireStaffProfile();
  if (blocked || !profile) return <BlockedView />;

  if (demoMode) {
    return (
      <AppShell userName={profile.nome} demoMode>
        <ProductsClient initialProducts={[]} userId={profile.id} demoMode />
      </AppShell>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("products")
    .select("*")
    .order("nome", { ascending: true });

  return (
    <AppShell userName={profile.nome}>
      <ProductsClient
        initialProducts={(data ?? []) as Product[]}
        userId={profile.id}
      />
    </AppShell>
  );
}
