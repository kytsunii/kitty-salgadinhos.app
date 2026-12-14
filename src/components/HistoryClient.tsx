"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  History as HistoryIcon,
  Search,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { demoStore } from "@/lib/demoStore";
import {
  formatCurrencyBRL,
  formatDateTimeBR,
  getSaoPauloDayRangeIso,
  getTodaySaoPaulo,
  toSaoPauloDateKey,
} from "@/lib/datetime";
import type { Order, StatusPreparacao, TipoAtendimento } from "@/lib/types";
import {
  PayBadge,
  PrepBadge,
  STATUS_PAG_LABELS,
  STATUS_PREP_LABELS,
  TIPO_LABELS,
  TipoBadge,
} from "@/components/Badges";
import {
  FinancialSummaryCard,
  type FinancialSummaryData,
} from "@/components/FinancialSummaryCard";

interface HistoryClientProps {
  initialOrders: Order[];
  initialTotal: number;
  demoMode?: boolean;
}

const PAGE_SIZE = 25;

const EMPTY_SUMMARY: FinancialSummaryData = {
  daily: { count: 0, vendido: 0, recebido: 0, aReceber: 0, dinheiro: 0, pix: 0, cartao: 0 },
  weekly: { count: 0, vendido: 0, recebido: 0, aReceber: 0, dinheiro: 0, pix: 0, cartao: 0 },
  monthly: { count: 0, vendido: 0, recebido: 0, aReceber: 0, dinheiro: 0, pix: 0, cartao: 0 },
};

function computeSummaryFromOrders(all: Order[]): FinancialSummaryData {
  const valid = all.filter((o) => o.status_preparacao !== "cancelado");
  const todayKey = getTodaySaoPaulo();
  const monthPrefix = todayKey.slice(0, 7);
  const weekKey = toSaoPauloDateKey(new Date(Date.now() - 6 * 24 * 60 * 60 * 1000));

  const summarize = (list: Order[]) => {
    let vendido = 0;
    let recebido = 0;
    let aReceber = 0;
    let dinheiro = 0;
    let pix = 0;
    let cartao = 0;
    for (const o of list) {
      vendido += Number(o.total_final);
      recebido += Number(o.valor_recebido);
      aReceber += Number(o.valor_restante);
      for (const p of o.payments ?? []) {
        if (p.forma_pagamento === "dinheiro") dinheiro += Number(p.valor);
        if (p.forma_pagamento === "pix") pix += Number(p.valor);
        if (p.forma_pagamento === "cartao") cartao += Number(p.valor);
      }
    }
    return { count: list.length, vendido, recebido, aReceber, dinheiro, pix, cartao };
  };

  return {
    daily: summarize(valid.filter((o) => toSaoPauloDateKey(o.created_at) === todayKey)),
    weekly: summarize(valid.filter((o) => toSaoPauloDateKey(o.created_at) >= weekKey)),
    monthly: summarize(valid.filter((o) => toSaoPauloDateKey(o.created_at).startsWith(monthPrefix))),
  };
}

export function HistoryClient({
  initialOrders,
  initialTotal,
  demoMode = false,
}: HistoryClientProps) {
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [totalCount, setTotalCount] = useState(initialTotal);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<FinancialSummaryData>(EMPTY_SUMMARY);

  const [codeQuery, setCodeQuery] = useState("");
  const [dateStart, setDateStart] = useState("");
  const [dateEnd, setDateEnd] = useState("");
  const [tipoFilter, setTipoFilter] = useState<"todos" | TipoAtendimento>(
    "todos"
  );
  const [statusFilter, setStatusFilter] = useState<
    "concluidos_cancelados" | "todos" | StatusPreparacao
  >("concluidos_cancelados");
  const [exporting, setExporting] = useState(false);

  const loadSummary = useCallback(async () => {
    if (demoMode) {
      setSummary(demoStore.getFinancialSummary());
      return;
    }
    const supabase = createClient();
    const monthStart = `${getTodaySaoPaulo().slice(0, 7)}-01`;
    const { startIso } = getSaoPauloDayRangeIso(monthStart);
    const { data } = await supabase
      .from("orders")
      .select("id, created_at, status_preparacao, total_final, valor_recebido, valor_restante, payments(valor, forma_pagamento)")
      .gte("created_at", startIso)
      .neq("status_preparacao", "cancelado");
    if (data) {
      setSummary(computeSummaryFromOrders(data as unknown as Order[]));
    }
  }, [demoMode]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const fetchOrders = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      try {
        if (demoMode) {
          let list = demoStore
            .getOrders()
            .slice()
            .sort((a, b) => b.created_at.localeCompare(a.created_at));

          if (statusFilter === "concluidos_cancelados") {
            list = list.filter(
              (o) =>
                o.status_preparacao === "entregue" ||
                o.status_preparacao === "cancelado"
            );
          } else if (statusFilter !== "todos") {
            list = list.filter((o) => o.status_preparacao === statusFilter);
          }

          if (tipoFilter !== "todos") {
            list = list.filter((o) => o.tipo_atendimento === tipoFilter);
          }

          const cleanCode = codeQuery.trim().toUpperCase();
          if (cleanCode) {
            const digits = cleanCode.replace(/\D/g, "");
            list = list.filter((o) =>
              digits
                ? o.numero === Number(digits)
                : o.codigo_exibicao.includes(cleanCode)
            );
          }

          if (dateStart) {
            list = list.filter(
              (o) => toSaoPauloDateKey(o.created_at) >= dateStart
            );
          }
          if (dateEnd) {
            list = list.filter(
              (o) => toSaoPauloDateKey(o.created_at) <= dateEnd
            );
          }

          setTotalCount(list.length);
          const from = targetPage * PAGE_SIZE;
          setOrders(list.slice(from, from + PAGE_SIZE));
          setPage(targetPage);
          return;
        }

        const supabase = createClient();
        let query = supabase
          .from("orders")
          .select(
            "*, order_items(*), creator:profiles!orders_created_by_fkey(nome), table:tables(id, nome, numero)",
            { count: "exact" }
          )
          .order("created_at", { ascending: false });

        if (statusFilter === "concluidos_cancelados") {
          query = query.in("status_preparacao", ["entregue", "cancelado"]);
        } else if (statusFilter !== "todos") {
          query = query.eq("status_preparacao", statusFilter);
        }

        if (tipoFilter !== "todos") {
          query = query.eq("tipo_atendimento", tipoFilter);
        }

        const cleanCode = codeQuery.trim().toUpperCase();
        if (cleanCode) {
          const digits = cleanCode.replace(/\D/g, "");
          if (digits) {
            query = query.eq("numero", Number(digits));
          } else {
            query = query.ilike("codigo_exibicao", `%${cleanCode}%`);
          }
        }

        if (dateStart) {
          const { startIso } = getSaoPauloDayRangeIso(dateStart);
          query = query.gte("created_at", startIso);
        }
        if (dateEnd) {
          const { endIso } = getSaoPauloDayRangeIso(dateEnd);
          query = query.lte("created_at", endIso);
        }

        const from = targetPage * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;
        const { data, count } = await query.range(from, to);

        setOrders((data ?? []) as Order[]);
        setTotalCount(count ?? 0);
        setPage(targetPage);
      } finally {
        setLoading(false);
      }
    },
    [codeQuery, dateEnd, dateStart, demoMode, statusFilter, tipoFilter]
  );

  useEffect(() => {
    void fetchOrders(0);
  }, [fetchOrders]);

  const handleExport = async (format: "csv" | "json") => {
    setExporting(true);
    try {
      let list: Order[] = [];
      if (demoMode) {
        list = demoStore.getOrders();
      } else {
        const supabase = createClient();
        const { data: allOrders } = await supabase
          .from("orders")
          .select(
            "*, order_items(*), payments(*), order_status_history(*), creator:profiles!orders_created_by_fkey(nome)"
          )
          .order("created_at", { ascending: false })
          .limit(2000);
        list = (allOrders ?? []) as Order[];
      }

      const today = getTodaySaoPaulo();

      if (format === "json") {
        const blob = new Blob([JSON.stringify(list, null, 2)], {
          type: "application/json;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `kitty-salgadinhos-backup-${today}.json`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        const header = [
          "Numero",
          "Data",
          "Tipo",
          "Cliente",
          "Status Preparacao",
          "Status Pagamento",
          "Total Bruto",
          "Desconto",
          "Total Final",
          "Recebido",
          "Restante",
          "Itens",
          "Motivo Cancelamento",
          "Responsavel",
        ];
        const rows = list.map((o) => [
          o.codigo_exibicao,
          formatDateTimeBR(o.created_at),
          TIPO_LABELS[o.tipo_atendimento],
          o.cliente_nome_snapshot ?? "",
          STATUS_PREP_LABELS[o.status_preparacao],
          STATUS_PAG_LABELS[o.status_pagamento],
          String(o.total_bruto),
          String(o.desconto),
          String(o.total_final),
          String(o.valor_recebido),
          String(o.valor_restante),
          (o.order_items ?? [])
            .map((i) => `${i.quantidade}x ${i.nome_produto_snapshot}`)
            .join(" | "),
          o.motivo_cancelamento ?? "",
          o.creator?.nome ?? "",
        ]);
        const csvContent = [header, ...rows]
          .map((r) =>
            r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(";")
          )
          .join("\n");
        const blob = new Blob(["\uFEFF" + csvContent], {
          type: "text/csv;charset=utf-8",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `kitty-salgadinhos-historico-${today}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-[#1F242D] flex items-center gap-2">
            <HistoryIcon className="w-5 h-5 text-[#9A4112]" />
            Histórico e Resumo Financeiro
          </h1>
          <p className="text-xs text-[#5A6577]">
            {totalCount} pedido(s) encontrado(s) • Backup local gratuito em 1
            clique.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport("csv")}
            className="inline-flex items-center gap-1.5 px-3 min-h-[42px] rounded-xl text-xs font-bold bg-[#E4F7EC] border border-[#8FD4AE] text-[#196B42]"
          >
            <Download className="w-4 h-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport("json")}
            className="inline-flex items-center gap-1.5 px-3 min-h-[42px] rounded-xl text-xs font-bold bg-[#E6F2FF] border border-[#9BC8F5] text-[#1D5A96]"
          >
            <Download className="w-4 h-4" />
            Backup JSON
          </button>
        </div>
      </div>

      {/* Resumo Financeiro Diario / Semanal / Mensal */}
      <FinancialSummaryCard data={summary} />

      {/* Filtros */}
      <section className="bg-white border border-[#E8E4DF] rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 shadow-sm">
        <div className="relative">
          <Search className="w-4 h-4 text-[#5A6577] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={codeQuery}
            onChange={(e) => setCodeQuery(e.target.value)}
            placeholder="N.º pedido (ex: 12 ou KS-0012)"
            className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-xs sm:text-sm"
          />
        </div>

        <input
          type="date"
          aria-label="Data inicial"
          value={dateStart}
          onChange={(e) => setDateStart(e.target.value)}
          className="min-h-[42px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-xs sm:text-sm"
        />

        <input
          type="date"
          aria-label="Data final"
          value={dateEnd}
          onChange={(e) => setDateEnd(e.target.value)}
          className="min-h-[42px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-xs sm:text-sm"
        />

        <select
          value={tipoFilter}
          onChange={(e) =>
            setTipoFilter(e.target.value as "todos" | TipoAtendimento)
          }
          className="min-h-[42px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-xs sm:text-sm font-semibold"
        >
          <option value="todos">Todos os tipos</option>
          <option value="consumo_local">Consumo no local</option>
          <option value="retirada">Retirada</option>
          <option value="encomenda">Encomenda</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(
              e.target.value as
                | "concluidos_cancelados"
                | "todos"
                | StatusPreparacao
            )
          }
          className="min-h-[42px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-xs sm:text-sm font-semibold"
        >
          <option value="concluidos_cancelados">Entregues e Cancelados</option>
          <option value="todos">Todas as situações</option>
          <option value="entregue">Somente Entregues</option>
          <option value="cancelado">Somente Cancelados</option>
          <option value="aguardando_preparo">Aguardando preparo</option>
          <option value="em_preparo">Em preparo</option>
          <option value="pronto">Pronto</option>
        </select>
      </section>

      {/* Lista Paginada */}
      {loading ? (
        <div className="bg-white border border-[#E8E4DF] rounded-2xl p-8 text-center text-sm text-[#5A6577]">
          Carregando histórico...
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-white border border-[#E8E4DF] rounded-2xl p-8 text-center text-sm text-[#5A6577]">
          Nenhum registro encontrado com os filtros selecionados.
        </div>
      ) : (
        <div className="space-y-2.5">
          {orders.map((o) => (
            <div
              key={o.id}
              className="bg-white border border-[#E8E4DF] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-extrabold text-[#1F242D]">
                    {o.codigo_exibicao}
                  </span>
                  <TipoBadge tipo={o.tipo_atendimento} />
                  <PrepBadge status={o.status_preparacao} />
                  <PayBadge status={o.status_pagamento} />
                </div>
                <p className="text-xs text-[#5A6577]">
                  {formatDateTimeBR(o.created_at)} •{" "}
                  {o.creator?.nome ?? "Equipe"}
                  {o.cliente_nome_snapshot
                    ? ` • Cliente: ${o.cliente_nome_snapshot}`
                    : ""}
                </p>
                {o.motivo_cancelamento && (
                  <p className="text-xs text-[#9E2A43]">
                    Cancelamento: {o.motivo_cancelamento}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3">
                <div className="text-right">
                  <p className="text-sm font-extrabold text-[#1F242D]">
                    {formatCurrencyBRL(o.total_final)}
                  </p>
                  {Number(o.valor_restante) > 0 && (
                    <p className="text-[11px] font-bold text-[#9E2A43]">
                      Resta {formatCurrencyBRL(o.valor_restante)}
                    </p>
                  )}
                </div>

                <Link
                  href={`/pedidos/${o.id}`}
                  className="inline-flex items-center gap-1 px-3 min-h-[42px] rounded-xl text-xs font-bold bg-[#FAF8F5] border border-[#E8E4DF] hover:bg-[#FFF0E5]"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Detalhes
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Paginacao */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={page === 0 || loading}
            onClick={() => void fetchOrders(page - 1)}
            className="inline-flex items-center gap-1 px-3.5 min-h-[42px] rounded-xl bg-white border border-[#E8E4DF] text-xs font-bold disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
            Anterior
          </button>
          <span className="text-xs font-semibold text-[#5A6577]">
            Página {page + 1} de {totalPages}
          </span>
          <button
            type="button"
            disabled={page + 1 >= totalPages || loading}
            onClick={() => void fetchOrders(page + 1)}
            className="inline-flex items-center gap-1 px-3.5 min-h-[42px] rounded-xl bg-white border border-[#E8E4DF] text-xs font-bold disabled:opacity-40"
          >
            Próxima
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
