"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  PlusCircle,
  RefreshCw,
  UtensilsCrossed,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { demoStore } from "@/lib/demoStore";
import { useConnection } from "@/components/ConnectionContext";
import {
  formatCurrencyBRL,
  formatDateBR,
  formatTimeBR,
  getLongDateSaoPaulo,
  getNowTimeSaoPaulo,
  getTodaySaoPaulo,
  getWeekdaySaoPaulo,
  toSaoPauloDateKey,
} from "@/lib/datetime";
import type { Order, StatusPreparacao, StoreTable } from "@/lib/types";
import { PayBadge, PrepBadge, TableBadge, TipoBadge } from "@/components/Badges";

interface HomeClientProps {
  initialQueueOrders: Order[];
  initialEncomendas: Order[];
  initialTables: StoreTable[];
  userId: string;
  demoMode?: boolean;
}

const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS_PT = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

export function HomeClient({
  initialQueueOrders,
  initialEncomendas,
  initialTables,
  userId,
  demoMode = false,
}: HomeClientProps) {
  const { isOnline, setRealtimeConnected } = useConnection();
  const [queueOrders, setQueueOrders] = useState<Order[]>(initialQueueOrders);
  const [encomendas, setEncomendas] = useState<Order[]>(initialEncomendas);
  const [tables, setTables] = useState<StoreTable[]>(initialTables);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Relogio em tempo real no fuso America/Sao_Paulo
  const [nowClock, setNowClock] = useState(() => getNowTimeSaoPaulo());
  const [todayKey, setTodayKey] = useState(() => getTodaySaoPaulo());
  const [weekdayStr, setWeekdayStr] = useState(() => getWeekdaySaoPaulo());
  const [longDateStr, setLongDateStr] = useState(() => getLongDateSaoPaulo());

  // Calendario mensal
  const [calYear, setCalYear] = useState(() => Number(getTodaySaoPaulo().slice(0, 4)));
  const [calMonth, setCalMonth] = useState(() => Number(getTodaySaoPaulo().slice(5, 7)) - 1);
  const [selectedDay, setSelectedDay] = useState<string>(() => getTodaySaoPaulo());

  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setNowClock(getNowTimeSaoPaulo(d));
      const tk = toSaoPauloDateKey(d);
      if (tk !== todayKey) {
        setTodayKey(tk);
        setWeekdayStr(getWeekdaySaoPaulo(d));
        setLongDateStr(getLongDateSaoPaulo(d));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [todayKey]);

  const refreshData = useCallback(async () => {
    if (demoMode) {
      const allOrders = demoStore.getOrders();
      const activeSet = new Set(["aguardando_preparo", "em_preparo", "pronto"]);
      setQueueOrders(
        allOrders
          .filter((o) => activeSet.has(o.status_preparacao))
          .sort((a, b) => a.queue_order - b.queue_order)
      );
      setEncomendas(
        allOrders
          .filter(
            (o) =>
              o.tipo_atendimento === "encomenda" &&
              o.status_preparacao !== "cancelado" &&
              o.scheduled_at
          )
          .sort((a, b) => (a.scheduled_at ?? "").localeCompare(b.scheduled_at ?? ""))
      );
      setTables(demoStore.getTables());
      return;
    }

    const supabase = createClient();
    const [qRes, eRes, tRes] = await Promise.all([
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
        .select(
          "*, order_items(*), creator:profiles!orders_created_by_fkey(nome)"
        )
        .eq("tipo_atendimento", "encomenda")
        .neq("status_preparacao", "cancelado")
        .not("scheduled_at", "is", null)
        .order("scheduled_at", { ascending: true }),
      supabase.from("tables").select("*").order("numero", { ascending: true }),
    ]);

    if (qRes.data) setQueueOrders(qRes.data as Order[]);
    if (eRes.data) setEncomendas(eRes.data as Order[]);
    if (tRes.data) setTables(tRes.data as StoreTable[]);
  }, [demoMode]);

  // 1 canal Supabase Realtime unificado (economico para Free Tier)
  useEffect(() => {
    if (demoMode) {
      void refreshData();
      setRealtimeConnected(true);
      return;
    }
    const supabase = createClient();
    const channel = supabase
      .channel("kitty-home-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => {
          void refreshData();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tables" },
        () => {
          void refreshData();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payments" },
        () => {
          void refreshData();
        }
      )
      .subscribe((status) => {
        setRealtimeConnected(status === "SUBSCRIBED");
      });

    return () => {
      setRealtimeConnected(true);
      void supabase.removeChannel(channel);
    };
  }, [demoMode, refreshData, setRealtimeConnected]);

  const handleToggleTable = async (tbl: StoreTable) => {
    if (!demoMode && !isOnline) return;
    setBusyId(`table-${tbl.id}`);
    setFeedback(null);
    const nextStatus = tbl.status === "livre" ? "ocupada" : "livre";
    try {
      if (demoMode) {
        demoStore.toggleTable(tbl.id);
        await refreshData();
        return;
      }
      const supabase = createClient();
      const { error } = await supabase
        .from("tables")
        .update({ status: nextStatus, updated_by: userId })
        .eq("id", tbl.id);
      if (error) throw error;
      await refreshData();
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Erro ao atualizar mesa."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceStatus = async (
    order: Order,
    nextStatus: StatusPreparacao
  ) => {
    if (!demoMode && !isOnline) return;
    setBusyId(order.id);
    setFeedback(null);
    try {
      if (demoMode) {
        demoStore.updateStatus(order.id, nextStatus, null);
        await refreshData();
        return;
      }
      const supabase = createClient();
      const { error } = await supabase.rpc("update_order_status_atomic", {
        p_order_id: order.id,
        p_novo_status: nextStatus,
        p_motivo: null,
      });
      if (error) throw error;
      await refreshData();
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Erro ao atualizar preparação."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSwapPriority = async (index: number, direction: -1 | 1) => {
    if (!demoMode && !isOnline) return;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= queueOrders.length) return;
    const a = queueOrders[index];
    const b = queueOrders[targetIdx];
    setBusyId(a.id);
    setFeedback(null);
    try {
      if (demoMode) {
        demoStore.swapQueue(a.id, b.id);
        await refreshData();
        return;
      }
      const supabase = createClient();
      const { error } = await supabase.rpc("swap_queue_order_atomic", {
        p_order_id_a: a.id,
        p_order_id_b: b.id,
      });
      if (error) throw error;
      await refreshData();
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Erro ao reordenar fila."
      );
    } finally {
      setBusyId(null);
    }
  };

  // Mapeamento de encomendas por dia YYYY-MM-DD (America/Sao_Paulo)
  const encomendasByDay = useMemo(() => {
    const map = new Map<string, Order[]>();
    for (const enc of encomendas) {
      if (!enc.scheduled_at) continue;
      const key = toSaoPauloDateKey(enc.scheduled_at);
      if (!key) continue;
      const arr = map.get(key) ?? [];
      arr.push(enc);
      map.set(key, arr);
    }
    return map;
  }, [encomendas]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(calYear, calMonth, 1).getDay();
    const totalDays = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; dateKey: string | null }> = [];
    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ day: null, dateKey: null });
    }
    for (let d = 1; d <= totalDays; d++) {
      const mm = String(calMonth + 1).padStart(2, "0");
      const dd = String(d).padStart(2, "0");
      cells.push({ day: d, dateKey: `${calYear}-${mm}-${dd}` });
    }
    return cells;
  }, [calYear, calMonth]);

  const selectedDayEncomendas = useMemo(() => {
    return encomendasByDay.get(selectedDay) ?? [];
  }, [encomendasByDay, selectedDay]);

  const prevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  return (
    <div className="space-y-4">
      {feedback && (
        <div className="bg-[#FCE8EC] border border-[#F0A3B2] text-[#9E2A43] rounded-xl px-4 py-2.5 text-sm font-medium">
          {feedback}
        </div>
      )}

      {/* Relogio, Data e Atalho Nova Venda */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="md:col-span-2 bg-white border border-[#E8E4DF] rounded-2xl p-4 flex items-center justify-between gap-4 shadow-sm">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9A4112]">
              <Clock className="w-4 h-4 text-[#EB6F6F]" />
              <span>Horário da Loja (Brasília)</span>
            </div>
            <div className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1F242D] tabular-nums mt-1">
              {nowClock}
            </div>
            <p className="text-sm text-[#5A6577] mt-0.5">
              <strong className="text-[#1F242D]">{weekdayStr}</strong> •{" "}
              {longDateStr}
            </p>
          </div>

          <Link
            href="/nova-venda"
            className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 min-h-[48px] rounded-xl font-bold text-sm kitty-primary-gradient shadow-sm shrink-0"
          >
            <PlusCircle className="w-5 h-5" />
            <span>Nova venda</span>
          </Link>
        </div>

        {/* Mesas (Mesa 1, Mesa 2, Mesa 3) */}
        <div className="bg-white border border-[#E8E4DF] rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="text-sm font-bold text-[#1F242D] flex items-center gap-1.5">
              <UtensilsCrossed className="w-4 h-4 text-[#9A4112]" />
              Mesas (toque para alternar)
            </h2>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {tables.map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={!isOnline || busyId === `table-${t.id}`}
                onClick={() => handleToggleTable(t)}
                className={`min-h-[60px] rounded-xl border p-2 flex flex-col items-center justify-center gap-1 transition-all ${
                  t.status === "livre"
                    ? "bg-[#E4F7EC]/60 border-[#8FD4AE] hover:bg-[#E4F7EC]"
                    : "bg-[#FCE8EC]/70 border-[#F0A3B2] hover:bg-[#FCE8EC]"
                }`}
              >
                <span className="text-xs font-bold text-[#1F242D]">
                  {t.nome}
                </span>
                <TableBadge status={t.status} />
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Calendario Mensal + Fila de Preparo */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Fila de Preparacao */}
        <section className="lg:col-span-7 bg-white border border-[#E8E4DF] rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-base font-extrabold text-[#1F242D]">
                Fila de Preparação e Entrega
              </h2>
              <p className="text-xs text-[#5A6577]">
                {queueOrders.length === 0
                  ? "Nenhum pedido em preparo no momento"
                  : `${queueOrders.length} pedido(s) ativo(s) em ordem de chegada`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshData()}
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] hover:bg-[#FFF0E5] text-xs font-semibold text-[#1F242D]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Atualizar
            </button>
          </div>

          {queueOrders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E8E4DF] bg-[#FAF8F5] p-8 text-center space-y-3">
              <p className="text-sm text-[#5A6577]">
                A fila está livre! Toque em <strong>Nova venda</strong> para
                registrar um atendimento.
              </p>
              <Link
                href="/nova-venda"
                className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl font-bold text-sm kitty-primary-gradient"
              >
                <PlusCircle className="w-4 h-4" />
                Registrar Pedido
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {queueOrders.map((order, idx) => {
                const items = order.order_items ?? [];
                const isBusy = busyId === order.id;

                return (
                  <div
                    key={order.id}
                    className="rounded-xl border border-[#E8E4DF] bg-[#FAF8F5]/60 p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-extrabold text-[#1F242D]">
                          {order.codigo_exibicao}
                        </span>
                        <TipoBadge tipo={order.tipo_atendimento} />
                        {order.table && (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white border border-[#E8E4DF] text-[#1F242D]">
                            {order.table.nome}
                          </span>
                        )}
                        <PrepBadge status={order.status_preparacao} />
                        <PayBadge status={order.status_pagamento} />
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="Subir prioridade na fila"
                          disabled={!isOnline || isBusy || idx === 0}
                          onClick={() => void handleSwapPriority(idx, -1)}
                          className="min-w-[38px] min-h-[38px] rounded-lg border border-[#E8E4DF] bg-white hover:bg-[#FFF0E5] disabled:opacity-35 flex items-center justify-center"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Descer prioridade na fila"
                          disabled={
                            !isOnline ||
                            isBusy ||
                            idx === queueOrders.length - 1
                          }
                          onClick={() => void handleSwapPriority(idx, 1)}
                          className="min-w-[38px] min-h-[38px] rounded-lg border border-[#E8E4DF] bg-white hover:bg-[#FFF0E5] disabled:opacity-35 flex items-center justify-center"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Itens do pedido */}
                    <div className="text-sm text-[#1F242D] bg-white rounded-lg border border-[#E8E4DF] px-3 py-2 space-y-0.5">
                      {items.map((it) => (
                        <div
                          key={it.id}
                          className="flex justify-between gap-2 text-xs sm:text-sm"
                        >
                          <span>
                            <strong>{it.quantidade}x</strong>{" "}
                            {it.nome_produto_snapshot}
                          </span>
                          <span className="text-[#5A6577] tabular-nums">
                            {formatCurrencyBRL(it.total_item)}
                          </span>
                        </div>
                      ))}
                      {order.observacoes && (
                        <p className="text-xs text-[#9A4112] pt-1 border-t border-[#E8E4DF] mt-1">
                          Obs: {order.observacoes}
                        </p>
                      )}
                    </div>

                    {/* Meta + Acoes */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <div className="text-xs text-[#5A6577]">
                        <span>
                          Total:{" "}
                          <strong className="text-[#1F242D]">
                            {formatCurrencyBRL(order.total_final)}
                          </strong>
                        </span>
                        {Number(order.valor_restante) > 0 && (
                          <span className="ml-2 text-[#9E2A43] font-semibold">
                            (Resta {formatCurrencyBRL(order.valor_restante)})
                          </span>
                        )}
                        <span className="block sm:inline sm:ml-2">
                          • {formatTimeBR(order.created_at)} •{" "}
                          {order.creator?.nome ?? "Equipe"}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {order.status_preparacao === "aguardando_preparo" && (
                          <button
                            type="button"
                            disabled={!isOnline || isBusy}
                            onClick={() =>
                              void handleAdvanceStatus(order, "em_preparo")
                            }
                            className="px-3 min-h-[44px] rounded-xl text-xs font-bold bg-[#E6F2FF] border border-[#9BC8F5] text-[#1D5A96] hover:brightness-95"
                          >
                            Iniciar preparo
                          </button>
                        )}
                        {order.status_preparacao === "em_preparo" && (
                          <button
                            type="button"
                            disabled={!isOnline || isBusy}
                            onClick={() =>
                              void handleAdvanceStatus(order, "pronto")
                            }
                            className="px-3 min-h-[44px] rounded-xl text-xs font-bold bg-[#E4F7EC] border border-[#8FD4AE] text-[#196B42] hover:brightness-95"
                          >
                            Marcar pronto
                          </button>
                        )}
                        {order.status_preparacao === "pronto" && (
                          <button
                            type="button"
                            disabled={!isOnline || isBusy}
                            onClick={() =>
                              void handleAdvanceStatus(order, "entregue")
                            }
                            className="px-3 min-h-[44px] rounded-xl text-xs font-bold kitty-primary-gradient"
                          >
                            Entregar
                          </button>
                        )}
                        <Link
                          href={`/pedidos/${order.id}`}
                          className="inline-flex items-center gap-1 px-3 min-h-[44px] rounded-xl text-xs font-bold bg-white border border-[#E8E4DF] text-[#1F242D] hover:bg-[#FFF0E5]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Abrir / Pagar
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Calendario Mensal de Encomendas */}
        <section className="lg:col-span-5 bg-white border border-[#E8E4DF] rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-[#1F242D] flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-[#9A4112]" />
              Calendário de Encomendas
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Mês anterior"
                onClick={prevMonth}
                className="min-w-[38px] min-h-[38px] rounded-lg border border-[#E8E4DF] hover:bg-[#FFF0E5] flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs sm:text-sm font-bold px-2 min-w-[125px] text-center">
                {MONTHS_PT[calMonth]} {calYear}
              </span>
              <button
                type="button"
                aria-label="Próximo mês"
                onClick={nextMonth}
                className="min-w-[38px] min-h-[38px] rounded-lg border border-[#E8E4DF] hover:bg-[#FFF0E5] flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[#5A6577]">
            {WEEKDAYS_SHORT.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell, i) => {
              if (!cell.day || !cell.dateKey) {
                return <div key={`empty-${i}`} className="h-10" />;
              }
              const list = encomendasByDay.get(cell.dateKey) ?? [];
              const isToday = cell.dateKey === todayKey;
              const isSelected = cell.dateKey === selectedDay;

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedDay(cell.dateKey!)}
                  className={`relative h-10 rounded-xl text-xs font-bold flex flex-col items-center justify-center border transition-all ${
                    isSelected
                      ? "bg-[#FFF0E5] border-[#EB6F6F] text-[#9A4112] ring-1 ring-[#EB6F6F]"
                      : isToday
                      ? "bg-[#FFF8DB] border-[#F2D272] text-[#855D0B]"
                      : "bg-[#FAF8F5] border-transparent hover:border-[#E8E4DF] text-[#1F242D]"
                  }`}
                >
                  <span>{cell.day}</span>
                  {list.length > 0 && (
                    <span className="w-1.5 h-1.5 rounded-full bg-[#EB6F6F] mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Lista das encomendas do dia selecionado */}
          <div className="pt-2 border-t border-[#E8E4DF] space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#5A6577]">
                Encomendas em {formatDateBR(selectedDay)}
              </h3>
              <Link
                href="/encomendas"
                className="text-xs font-semibold text-[#9A4112] hover:underline"
              >
                Ver todas
              </Link>
            </div>

            {selectedDayEncomendas.length === 0 ? (
              <p className="text-xs text-[#5A6577] py-2">
                Nenhuma encomenda marcada para esta data.
              </p>
            ) : (
              <div className="space-y-2">
                {selectedDayEncomendas.map((enc) => (
                  <Link
                    key={enc.id}
                    href={`/pedidos/${enc.id}`}
                    className="block rounded-xl border border-[#E8E4DF] bg-[#FFF8DB]/45 hover:bg-[#FFF8DB] p-2.5 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#1F242D]">
                        {enc.codigo_exibicao} •{" "}
                        {formatTimeBR(enc.scheduled_at)}
                      </span>
                      <PrepBadge status={enc.status_preparacao} />
                    </div>
                    <p className="text-xs font-semibold text-[#1F242D] mt-1">
                      {enc.cliente_nome_snapshot || "Cliente não informado"}
                      {enc.cliente_telefone_snapshot
                        ? ` (${enc.cliente_telefone_snapshot})`
                        : ""}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-[#5A6577] mt-1">
                      <span>
                        {(enc.order_items ?? [])
                          .map(
                            (i) => `${i.quantidade}x ${i.nome_produto_snapshot}`
                          )
                          .join(", ")}
                      </span>
                      <PayBadge status={enc.status_pagamento} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
