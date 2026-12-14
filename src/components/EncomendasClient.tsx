"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  ChefHat,
  Eye,
  PlusCircle,
  Search,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { demoStore } from "@/lib/demoStore";
import { useConnection } from "@/components/ConnectionContext";
import {
  formatCurrencyBRL,
  formatDateBR,
  formatTimeBR,
  getTodaySaoPaulo,
  toSaoPauloDateKey,
} from "@/lib/datetime";
import type { Order } from "@/lib/types";
import { PayBadge, PrepBadge } from "@/components/Badges";

interface EncomendasClientProps {
  initialEncomendas: Order[];
  demoMode?: boolean;
}

type EncFilter = "proximas" | "hoje" | "data" | "todas" | "canceladas";

export function EncomendasClient({
  initialEncomendas,
  demoMode = false,
}: EncomendasClientProps) {
  const router = useRouter();
  const { isOnline } = useConnection();
  const [orders, setOrders] = useState<Order[]>(initialEncomendas);

  useEffect(() => {
    if (demoMode) {
      setOrders(
        demoStore
          .getOrders()
          .filter((o) => o.tipo_atendimento === "encomenda")
          .sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""))
      );
    }
  }, [demoMode]);
  const [filter, setFilter] = useState<EncFilter>("proximas");
  const [specificDate, setSpecificDate] = useState(() => getTodaySaoPaulo());
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const todayKey = getTodaySaoPaulo();

  const reload = async () => {
    if (demoMode) {
      setOrders(
        demoStore
          .getOrders()
          .filter((o) => o.tipo_atendimento === "encomenda")
          .sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""))
      );
      return;
    }
    const supabase = createClient();
    const { data } = await supabase
      .from("orders")
      .select("*, order_items(*), creator:profiles!orders_created_by_fkey(nome)")
      .eq("tipo_atendimento", "encomenda")
      .order("scheduled_at", { ascending: true });
    if (data) setOrders(data as Order[]);
    router.refresh();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const dateKey = o.scheduled_at ? toSaoPauloDateKey(o.scheduled_at) : "";
      if (filter === "proximas") {
        if (
          o.status_preparacao === "cancelado" ||
          o.status_preparacao === "entregue"
        )
          return false;
        if (dateKey && dateKey < todayKey) return false;
      } else if (filter === "hoje") {
        if (dateKey !== todayKey || o.status_preparacao === "cancelado")
          return false;
      } else if (filter === "data") {
        if (dateKey !== specificDate) return false;
      } else if (filter === "canceladas") {
        if (o.status_preparacao !== "cancelado") return false;
      }

      if (q) {
        const matchCode = o.codigo_exibicao.toLowerCase().includes(q);
        const matchClient = (o.cliente_nome_snapshot ?? "")
          .toLowerCase()
          .includes(q);
        const matchTel = (o.cliente_telefone_snapshot ?? "")
          .toLowerCase()
          .includes(q);
        return matchCode || matchClient || matchTel;
      }
      return true;
    });
  }, [orders, filter, specificDate, search, todayKey]);

  const handleSendToPrep = async (orderId: string) => {
    if (!demoMode && !isOnline) return;
    setBusyId(orderId);
    setFeedback(null);
    try {
      if (demoMode) {
        demoStore.updateStatus(orderId, "aguardando_preparo", "Enviada para fila de preparo");
        await reload();
        return;
      }
      const supabase = createClient();
      const { error } = await supabase.rpc("update_order_status_atomic", {
        p_order_id: orderId,
        p_novo_status: "aguardando_preparo",
        p_motivo: "Enviada para fila de preparo",
      });
      if (error) throw error;
      await reload();
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Erro ao enviar encomenda."
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-[#1F242D] flex items-center gap-2">
            <CalendarClock className="w-5 h-5 text-[#9A4112]" />
            Encomendas
          </h1>
          <p className="text-xs text-[#5A6577]">
            Consulte datas agendadas, pagamentos parciais e envie para a fila
            no momento certo.
          </p>
        </div>

        <Link
          href="/nova-venda"
          className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-xl font-bold text-xs sm:text-sm kitty-primary-gradient"
        >
          <PlusCircle className="w-4 h-4" />
          Nova encomenda
        </Link>
      </div>

      {feedback && (
        <div className="bg-[#FCE8EC] border border-[#F0A3B2] text-[#9E2A43] rounded-xl px-4 py-2.5 text-sm">
          {feedback}
        </div>
      )}

      {/* Filtros */}
      <section className="bg-white border border-[#E8E4DF] rounded-2xl p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "proximas", label: "Próximas" },
              { id: "hoje", label: "Hoje" },
              { id: "data", label: "Por data" },
              { id: "todas", label: "Todas" },
              { id: "canceladas", label: "Canceladas" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 min-h-[42px] rounded-xl text-xs font-bold border transition-all ${
                filter === tab.id
                  ? "bg-[#FFF8DB] border-[#F2D272] text-[#855D0B]"
                  : "bg-[#FAF8F5] border-[#E8E4DF] text-[#5A6577]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[#5A6577] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por cliente, telefone ou código KS-..."
              className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
            />
          </div>

          {filter === "data" && (
            <input
              type="date"
              value={specificDate}
              onChange={(e) => setSpecificDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
            />
          )}
        </div>
      </section>

      {/* Lista de encomendas */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E8E4DF] rounded-2xl p-8 text-center text-sm text-[#5A6577]">
          Nenhuma encomenda encontrada para este filtro.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((enc) => (
            <div
              key={enc.id}
              className="bg-white border border-[#E8E4DF] rounded-2xl p-4 space-y-3 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-base font-extrabold text-[#1F242D]">
                    {enc.codigo_exibicao}
                  </span>
                  <span className="ml-2 text-xs font-bold text-[#855D0B] bg-[#FFF8DB] border border-[#F2D272] px-2 py-0.5 rounded-full">
                    {formatDateBR(
                      enc.scheduled_at ? toSaoPauloDateKey(enc.scheduled_at) : ""
                    )}{" "}
                    às {formatTimeBR(enc.scheduled_at)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <PrepBadge status={enc.status_preparacao} />
                  <PayBadge status={enc.status_pagamento} />
                </div>
              </div>

              <div className="text-xs sm:text-sm">
                <p className="font-bold text-[#1F242D]">
                  {enc.cliente_nome_snapshot || "Cliente não informado"}
                  {enc.cliente_telefone_snapshot
                    ? ` • ${enc.cliente_telefone_snapshot}`
                    : ""}
                </p>
                <p className="text-xs text-[#5A6577] mt-1">
                  {(enc.order_items ?? [])
                    .map((i) => `${i.quantidade}x ${i.nome_produto_snapshot}`)
                    .join(", ")}
                </p>
                {enc.observacoes && (
                  <p className="text-xs text-[#9A4112] mt-1">
                    Obs: {enc.observacoes}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E8E4DF] text-xs">
                <div>
                  <span>
                    Total:{" "}
                    <strong>{formatCurrencyBRL(enc.total_final)}</strong>
                  </span>
                  <span className="ml-2 text-[#196B42]">
                    Pago: {formatCurrencyBRL(enc.valor_recebido)}
                  </span>
                  {Number(enc.valor_restante) > 0 && (
                    <span className="ml-2 text-[#9E2A43] font-bold">
                      Resta: {formatCurrencyBRL(enc.valor_restante)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {(enc.status_preparacao === "recebida" ||
                    enc.status_preparacao === "confirmada") && (
                    <button
                      type="button"
                      disabled={!isOnline || busyId === enc.id}
                      onClick={() => void handleSendToPrep(enc.id)}
                      className="inline-flex items-center gap-1 px-3 min-h-[40px] rounded-xl text-xs font-bold bg-[#E6F2FF] border border-[#9BC8F5] text-[#1D5A96]"
                    >
                      <ChefHat className="w-3.5 h-3.5" />
                      Enviar p/ preparo
                    </button>
                  )}
                  <Link
                    href={`/pedidos/${enc.id}`}
                    className="inline-flex items-center gap-1 px-3 min-h-[40px] rounded-xl text-xs font-bold bg-[#FAF8F5] border border-[#E8E4DF] hover:bg-[#FFF0E5]"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Abrir / Pagar
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
