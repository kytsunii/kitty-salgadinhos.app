"use client";

import React, { useState } from "react";
import { TrendingUp } from "lucide-react";
import { formatCurrencyBRL } from "@/lib/datetime";

export interface PeriodSummary {
  count: number;
  vendido: number;
  recebido: number;
  aReceber: number;
  dinheiro: number;
  pix: number;
  cartao: number;
}

export interface FinancialSummaryData {
  daily: PeriodSummary;
  weekly: PeriodSummary;
  monthly: PeriodSummary;
}

export function FinancialSummaryCard({ data }: { data: FinancialSummaryData }) {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("daily");
  const current = data[period];

  return (
    <section className="bg-white border border-[#E8E4DF] rounded-2xl p-4 space-y-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-extrabold text-[#1F242D] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#196B42]" />
            Resumo Financeiro (Diário • Semanal • Mensal)
          </h2>
          <p className="text-xs text-[#5A6577]">
            Totais calculados automaticamente no fuso de Brasília (exclui pedidos
            cancelados).
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { id: "daily", label: "Hoje (Diário)" },
              { id: "weekly", label: "7 Dias (Semanal)" },
              { id: "monthly", label: "Mês Atual" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setPeriod(t.id)}
              className={`px-3 min-h-[38px] rounded-xl text-xs font-bold border transition-all ${
                period === t.id
                  ? "bg-[#E4F7EC] border-[#8FD4AE] text-[#196B42]"
                  : "bg-[#FAF8F5] border-[#E8E4DF] text-[#5A6577]"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
        <div className="rounded-xl bg-[#FFF0E5] border border-[#F7B78E] p-2.5">
          <span className="text-[#9A4112] block">Vendido ({current.count})</span>
          <strong className="text-sm text-[#9A4112]">
            {formatCurrencyBRL(current.vendido)}
          </strong>
        </div>
        <div className="rounded-xl bg-[#E4F7EC] border border-[#8FD4AE] p-2.5">
          <span className="text-[#196B42] block">Recebido</span>
          <strong className="text-sm text-[#196B42]">
            {formatCurrencyBRL(current.recebido)}
          </strong>
        </div>
        <div className="rounded-xl bg-[#FCE8EC] border border-[#F0A3B2] p-2.5">
          <span className="text-[#9E2A43] block">Falta Receber</span>
          <strong className="text-sm text-[#9E2A43]">
            {formatCurrencyBRL(current.aReceber)}
          </strong>
        </div>
        <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DF] p-2.5">
          <span className="text-[#5A6577] block">Dinheiro</span>
          <strong className="text-sm text-[#1F242D]">
            {formatCurrencyBRL(current.dinheiro)}
          </strong>
        </div>
        <div className="rounded-xl bg-[#E6F2FF] border border-[#9BC8F5] p-2.5">
          <span className="text-[#1D5A96] block">Pix</span>
          <strong className="text-sm text-[#1D5A96]">
            {formatCurrencyBRL(current.pix)}
          </strong>
        </div>
        <div className="rounded-xl bg-[#FFF8DB] border border-[#F2D272] p-2.5">
          <span className="text-[#855D0B] block">Cartão</span>
          <strong className="text-sm text-[#855D0B]">
            {formatCurrencyBRL(current.cartao)}
          </strong>
        </div>
      </div>
    </section>
  );
}
