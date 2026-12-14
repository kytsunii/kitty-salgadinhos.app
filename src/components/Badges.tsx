"use client";

import React from "react";
import type {
  FormaPagamento,
  StatusMesa,
  StatusPagamento,
  StatusPreparacao,
  TipoAtendimento,
} from "@/lib/types";

export const TIPO_LABELS: Record<TipoAtendimento, string> = {
  consumo_local: "Consumo no local",
  retirada: "Retirada",
  encomenda: "Encomenda",
};

export const STATUS_PREP_LABELS: Record<StatusPreparacao, string> = {
  recebida: "Recebida",
  confirmada: "Confirmada",
  aguardando_preparo: "Aguardando preparo",
  em_preparo: "Em preparo",
  pronto: "Pronto",
  entregue: "Entregue",
  cancelado: "Cancelado",
};

export const STATUS_PAG_LABELS: Record<StatusPagamento, string> = {
  pendente: "Pendente",
  parcial: "Parcial",
  pago: "Pago",
};

export const FORMA_PAG_LABELS: Record<FormaPagamento, string> = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  cartao: "Cartão",
};

export function TipoBadge({ tipo }: { tipo: TipoAtendimento }) {
  const styles: Record<TipoAtendimento, string> = {
    consumo_local: "bg-[#FFF0E5] border-[#F7B78E] text-[#9A4112]",
    retirada: "bg-[#E6F2FF] border-[#9BC8F5] text-[#1D5A96]",
    encomenda: "bg-[#FFF8DB] border-[#F2D272] text-[#855D0B]",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styles[tipo]}`}
    >
      {TIPO_LABELS[tipo]}
    </span>
  );
}

export function PrepBadge({ status }: { status: StatusPreparacao }) {
  const styles: Record<StatusPreparacao, string> = {
    recebida: "bg-[#FFF8DB] border-[#F2D272] text-[#855D0B]",
    confirmada: "bg-[#FFF0E5] border-[#F7B78E] text-[#9A4112]",
    aguardando_preparo: "bg-[#FFF8DB] border-[#F2D272] text-[#855D0B]",
    em_preparo: "bg-[#E6F2FF] border-[#9BC8F5] text-[#1D5A96]",
    pronto: "bg-[#E4F7EC] border-[#8FD4AE] text-[#196B42]",
    entregue: "bg-[#E4F7EC] border-[#8FD4AE] text-[#196B42]",
    cancelado: "bg-[#FCE8EC] border-[#F0A3B2] text-[#9E2A43]",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styles[status]}`}
    >
      {STATUS_PREP_LABELS[status]}
    </span>
  );
}

export function PayBadge({ status }: { status: StatusPagamento }) {
  const styles: Record<StatusPagamento, string> = {
    pago: "bg-[#E4F7EC] border-[#8FD4AE] text-[#196B42]",
    parcial: "bg-[#FFF8DB] border-[#F2D272] text-[#855D0B]",
    pendente: "bg-[#FCE8EC] border-[#F0A3B2] text-[#9E2A43]",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styles[status]}`}
    >
      {STATUS_PAG_LABELS[status]}
    </span>
  );
}

export function TableBadge({ status }: { status: StatusMesa }) {
  const cls =
    status === "livre"
      ? "bg-[#E4F7EC] border-[#8FD4AE] text-[#196B42]"
      : "bg-[#FCE8EC] border-[#F0A3B2] text-[#9E2A43]";
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${cls}`}
    >
      {status === "livre" ? "Livre" : "Ocupada"}
    </span>
  );
}
