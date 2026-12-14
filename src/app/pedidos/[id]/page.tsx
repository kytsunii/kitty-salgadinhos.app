import React from "react";
import { notFound } from "next/navigation";
import { requireStaffProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";
import { BlockedView } from "@/components/BlockedView";
import { OrderDetailClient } from "@/components/OrderDetailClient";
import type {
  Order,
  OrderItem,
  OrderStatusHistory,
  Payment,
  Product,
  StoreTable,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { profile, blocked, demoMode } = await requireStaffProfile();
  if (blocked || !profile) return <BlockedView />;

  if (demoMode) {
    return (
      <AppShell userName={profile.nome} demoMode>
        <OrderDetailClient
          orderId={id}
          initialOrder={null}
          initialItems={[]}
          initialPayments={[]}
          initialHistory={[]}
          activeProducts={[]}
          tables={[]}
          demoMode
        />
      </AppShell>
    );
  }

  const supabase = await createClient();
  const [oRes, iRes, pRes, hRes, prodRes, tblRes] = await Promise.all([
    supabase
      .from("orders")
      .select(
        "*, creator:profiles!orders_created_by_fkey(nome), table:tables(id, nome, numero)"
      )
      .eq("id", id)
      .maybeSingle(),
    supabase
      .from("order_items")
      .select("*")
      .eq("order_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("payments")
      .select("*, creator:profiles!payments_created_by_fkey(nome)")
      .eq("order_id", id)
      .order("created_at", { ascending: true }),
    supabase
      .from("order_status_history")
      .select("*, usuario:profiles!order_status_history_usuario_id_fkey(nome)")
      .eq("order_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("products")
      .select("*")
      .eq("ativo", true)
      .order("nome", { ascending: true }),
    supabase.from("tables").select("*").order("numero", { ascending: true }),
  ]);

  if (!oRes.data) {
    notFound();
  }

  return (
    <AppShell userName={profile.nome}>
      <OrderDetailClient
        orderId={id}
        initialOrder={oRes.data as Order}
        initialItems={(iRes.data ?? []) as OrderItem[]}
        initialPayments={(pRes.data ?? []) as Payment[]}
        initialHistory={(hRes.data ?? []) as OrderStatusHistory[]}
        activeProducts={(prodRes.data ?? []) as Product[]}
        tables={(tblRes.data ?? []) as StoreTable[]}
      />
    </AppShell>
  );
}
