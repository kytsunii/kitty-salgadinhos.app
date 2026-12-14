"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Ban,
  Edit3,
  Minus,
  Plus,
  Printer,
  Save,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { demoStore } from "@/lib/demoStore";
import { useConnection } from "@/components/ConnectionContext";
import {
  formatCurrencyBRL,
  formatDateTimeBR,
} from "@/lib/datetime";
import type {
  FormaPagamento,
  Order,
  OrderItem,
  OrderStatusHistory,
  Payment,
  Product,
  StatusPreparacao,
  StoreTable,
} from "@/lib/types";
import {
  FORMA_PAG_LABELS,
  PayBadge,
  PrepBadge,
  STATUS_PREP_LABELS,
  TIPO_LABELS,
  TipoBadge,
} from "@/components/Badges";

interface OrderDetailClientProps {
  orderId: string;
  initialOrder: Order | null;
  initialItems: OrderItem[];
  initialPayments: Payment[];
  initialHistory: OrderStatusHistory[];
  activeProducts: Product[];
  tables: StoreTable[];
  demoMode?: boolean;
}

interface EditableLine {
  id?: string;
  product_id: string;
  nome: string;
  preco: number;
  quantidade: number;
}

export function OrderDetailClient({
  orderId,
  initialOrder,
  initialItems,
  initialPayments,
  initialHistory,
  activeProducts: initProducts,
  tables: initTables,
  demoMode = false,
}: OrderDetailClientProps) {
  const router = useRouter();
  const { isOnline } = useConnection();

  const [order, setOrder] = useState<Order | null>(initialOrder);
  const [items, setItems] = useState<OrderItem[]>(initialItems);
  const [payments, setPayments] = useState<Payment[]>(initialPayments);
  const [history, setHistory] = useState<OrderStatusHistory[]>(initialHistory);
  const [activeProducts, setActiveProducts] = useState<Product[]>(initProducts);
  const [tables, setTables] = useState<StoreTable[]>(initTables);

  useEffect(() => {
    if (demoMode) {
      const { order: o, history: h } = demoStore.getOrderById(orderId);
      setOrder(o);
      setItems(o?.order_items ?? []);
      setPayments(o?.payments ?? []);
      setHistory(h);
      setActiveProducts(demoStore.getProducts().filter((p) => p.ativo));
      setTables(demoStore.getTables());
    }
  }, [demoMode, orderId]);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Pagamento adicional
  const [payAmount, setPayAmount] = useState("");
  const [payForma, setPayForma] = useState<FormaPagamento>("pix");
  const [payObs, setPayObs] = useState("");

  // Cancelamento
  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  // Edicao de pedido ativo
  const [editing, setEditing] = useState(false);
  const [editLines, setEditLines] = useState<EditableLine[]>([]);
  const [editDesconto, setEditDesconto] = useState("");
  const [editObs, setEditObs] = useState("");
  const [editMesaId, setEditMesaId] = useState<number | null>(
    initialOrder?.mesa_id ?? null
  );
  const [addProdId, setAddProdId] = useState("");

  // Impressao futura
  const [showPrint, setShowPrint] = useState(false);

  if (!order) {
    return (
      <div className="bg-white border border-[#E8E4DF] rounded-2xl p-6 text-center space-y-3">
        <p className="text-sm text-[#5A6577]">Pedido não encontrado.</p>
        <Link
          href="/"
          className="inline-flex items-center px-4 min-h-[44px] rounded-xl bg-[#FAF8F5] border border-[#E8E4DF] text-sm font-bold"
        >
          Voltar ao Início
        </Link>
      </div>
    );
  }

  const isEditable =
    order.status_preparacao !== "entregue" &&
    order.status_preparacao !== "cancelado";

  const reloadOrder = async () => {
    if (demoMode) {
      const { order: o, history: h } = demoStore.getOrderById(order.id);
      if (o) {
        setOrder({ ...o });
        setItems([...(o.order_items ?? [])]);
        setPayments([...(o.payments ?? [])]);
      }
      setHistory([...h]);
      return;
    }
    const supabase = createClient();
    const [oRes, iRes, pRes, hRes] = await Promise.all([
      supabase
        .from("orders")
        .select(
          "*, creator:profiles!orders_created_by_fkey(nome), table:tables(id, nome, numero)"
        )
        .eq("id", order.id)
        .single(),
      supabase
        .from("order_items")
        .select("*")
        .eq("order_id", order.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("payments")
        .select("*, creator:profiles!payments_created_by_fkey(nome)")
        .eq("order_id", order.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("order_status_history")
        .select("*, usuario:profiles!order_status_history_usuario_id_fkey(nome)")
        .eq("order_id", order.id)
        .order("created_at", { ascending: false }),
    ]);

    if (oRes.data) setOrder(oRes.data as Order);
    if (iRes.data) setItems(iRes.data as OrderItem[]);
    if (pRes.data) setPayments(pRes.data as Payment[]);
    if (hRes.data) setHistory(hRes.data as OrderStatusHistory[]);
    router.refresh();
  };

  const handleStatusChange = async (
    nextStatus: StatusPreparacao,
    motivo?: string
  ) => {
    if (!demoMode && !isOnline) return;
    setBusy(true);
    setMsg(null);
    try {
      if (demoMode) {
        demoStore.updateStatus(order.id, nextStatus, motivo ?? null);
        setShowCancel(false);
        setCancelReason("");
        await reloadOrder();
        setMsg({ type: "ok", text: "Situação do pedido atualizada." });
        return;
      }
      const supabase = createClient();
      const { error } = await supabase.rpc("update_order_status_atomic", {
        p_order_id: order.id,
        p_novo_status: nextStatus,
        p_motivo: motivo ?? null,
      });
      if (error) throw error;
      setShowCancel(false);
      setCancelReason("");
      await reloadOrder();
      setMsg({ type: "ok", text: "Situação do pedido atualizada." });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Erro ao atualizar status.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demoMode && !isOnline) return;
    setMsg(null);
    const val = Number(payAmount.replace(",", "."));
    if (!Number.isFinite(val) || val <= 0) {
      setMsg({ type: "err", text: "Informe um valor maior que zero." });
      return;
    }
    if (val > Number(order.valor_restante)) {
      setMsg({
        type: "err",
        text: "O valor não pode ultrapassar o saldo restante.",
      });
      return;
    }

    setBusy(true);
    try {
      if (demoMode) {
        demoStore.addPayment(order.id, val, payForma, payObs.trim() || null);
        setPayAmount("");
        setPayObs("");
        await reloadOrder();
        setMsg({ type: "ok", text: "Recebimento registrado com sucesso!" });
        return;
      }
      const supabase = createClient();
      const { error } = await supabase.rpc("add_payment_atomic", {
        p_order_id: order.id,
        p_valor: val,
        p_forma_pagamento: payForma,
        p_observacao: payObs.trim() || null,
      });
      if (error) throw error;
      setPayAmount("");
      setPayObs("");
      await reloadOrder();
      setMsg({ type: "ok", text: "Recebimento registrado com sucesso!" });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Erro ao registrar pagamento.",
      });
    } finally {
      setBusy(false);
    }
  };

  const openEditor = () => {
    setEditLines(
      items.map((it) => ({
        id: it.id,
        product_id: it.product_id ?? "",
        nome: it.nome_produto_snapshot,
        preco: Number(it.preco_unitario_snapshot),
        quantidade: it.quantidade,
      }))
    );
    setEditDesconto(String(order.desconto ?? 0));
    setEditObs(order.observacoes ?? "");
    setEditMesaId(order.mesa_id);
    setAddProdId("");
    setEditing(true);
  };

  const handleSaveEdit = async () => {
    if (!demoMode && !isOnline) return;
    if (editLines.length === 0) {
      setMsg({ type: "err", text: "O pedido precisa ter pelo menos 1 item." });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const payloadItems = editLines.map((l) =>
        l.id
          ? { id: l.id, product_id: l.product_id, quantidade: l.quantidade }
          : { product_id: l.product_id, quantidade: l.quantidade }
      );
      if (demoMode) {
        demoStore.updateActiveOrder(
          order.id,
          payloadItems,
          Number(editDesconto.replace(",", ".") || "0"),
          editObs.trim() || null,
          order.tipo_atendimento === "consumo_local" ? editMesaId : null
        );
        setEditing(false);
        await reloadOrder();
        setMsg({ type: "ok", text: "Alterações salvas com sucesso." });
        return;
      }
      const supabase = createClient();
      const { error } = await supabase.rpc("update_active_order_atomic", {
        p_order_id: order.id,
        p_items: payloadItems,
        p_desconto: Number(editDesconto.replace(",", ".") || "0"),
        p_observacoes: editObs.trim() || null,
        p_mesa_id: order.tipo_atendimento === "consumo_local" ? editMesaId : null,
      });
      if (error) throw error;
      setEditing(false);
      await reloadOrder();
      setMsg({ type: "ok", text: "Alterações salvas com sucesso." });
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Erro ao salvar alterações.",
      });
    } finally {
      setBusy(false);
    }
  };

  const addProductToEdit = (prodId: string) => {
    const prod = activeProducts.find((p) => p.id === prodId);
    if (!prod) return;
    setEditLines((prev) => {
      const idx = prev.findIndex((l) => l.product_id === prod.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantidade: next[idx].quantidade + 1 };
        return next;
      }
      return [
        ...prev,
        {
          product_id: prod.id,
          nome: prod.nome,
          preco: Number(prod.preco),
          quantidade: 1,
        },
      ];
    });
    setAddProdId("");
  };

  return (
    <div className="space-y-4">
      {/* Navegacao topo */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-white border border-[#E8E4DF] text-sm font-semibold text-[#1F242D] hover:bg-[#FFF0E5]"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPrint(true)}
            className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-white border border-[#E8E4DF] text-xs sm:text-sm font-semibold text-[#1F242D] hover:bg-[#E6F2FF]"
          >
            <Printer className="w-4 h-4" />
            Resumo p/ impressão
          </button>

          {isEditable && (
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => setShowCancel(true)}
              className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-[#FCE8EC] border border-[#F0A3B2] text-xs sm:text-sm font-bold text-[#9E2A43]"
            >
              <Ban className="w-4 h-4" />
              Cancelar pedido
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div
          className={`no-print rounded-xl px-4 py-3 text-sm font-medium border ${
            msg.type === "ok"
              ? "bg-[#E4F7EC] border-[#8FD4AE] text-[#196B42]"
              : "bg-[#FCE8EC] border-[#F0A3B2] text-[#9E2A43]"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Cabecalho do Pedido */}
      <section className="no-print bg-white border border-[#E8E4DF] rounded-2xl p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold text-[#1F242D]">
              {order.codigo_exibicao}
            </h1>
            <TipoBadge tipo={order.tipo_atendimento} />
            {order.table && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FAF8F5] border border-[#E8E4DF]">
                {order.table.nome}
              </span>
            )}
            <PrepBadge status={order.status_preparacao} />
            <PayBadge status={order.status_pagamento} />
          </div>

          {isEditable && !editing && (
            <button
              type="button"
              disabled={!isOnline}
              onClick={openEditor}
              className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-[#FFF0E5] border border-[#F7B78E] text-xs font-bold text-[#9A4112]"
            >
              <Edit3 className="w-4 h-4" />
              Editar itens / desconto
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm text-[#5A6577]">
          <p>
            Registrado em:{" "}
            <strong className="text-[#1F242D]">
              {formatDateTimeBR(order.created_at)}
            </strong>{" "}
            por{" "}
            <strong className="text-[#1F242D]">
              {order.creator?.nome ?? "Equipe"}
            </strong>
          </p>
          {order.scheduled_at && (
            <p>
              Previsão da encomenda:{" "}
              <strong className="text-[#855D0B]">
                {formatDateTimeBR(order.scheduled_at)}
              </strong>
            </p>
          )}
          {order.cliente_nome_snapshot && (
            <p>
              Cliente:{" "}
              <strong className="text-[#1F242D]">
                {order.cliente_nome_snapshot}
              </strong>
              {order.cliente_telefone_snapshot
                ? ` • ${order.cliente_telefone_snapshot}`
                : ""}
            </p>
          )}
          {order.motivo_cancelamento && (
            <p className="text-[#9E2A43] sm:col-span-2">
              Motivo do cancelamento:{" "}
              <strong>{order.motivo_cancelamento}</strong>
            </p>
          )}
        </div>

        {/* Botoes de avanco de preparacao */}
        {isEditable && (
          <div className="pt-2 border-t border-[#E8E4DF] flex flex-wrap gap-2">
            {(order.status_preparacao === "recebida" ||
              order.status_preparacao === "confirmada") && (
              <>
                {order.status_preparacao === "recebida" && (
                  <button
                    type="button"
                    disabled={!isOnline || busy}
                    onClick={() => void handleStatusChange("confirmada")}
                    className="px-4 min-h-[44px] rounded-xl text-xs font-bold bg-[#FFF0E5] border border-[#F7B78E] text-[#9A4112]"
                  >
                    Confirmar encomenda
                  </button>
                )}
                <button
                  type="button"
                  disabled={!isOnline || busy}
                  onClick={() => void handleStatusChange("aguardando_preparo")}
                  className="px-4 min-h-[44px] rounded-xl text-xs font-bold bg-[#FFF8DB] border border-[#F2D272] text-[#855D0B]"
                >
                  Enviar para fila de preparo
                </button>
              </>
            )}

            {order.status_preparacao === "aguardando_preparo" && (
              <button
                type="button"
                disabled={!isOnline || busy}
                onClick={() => void handleStatusChange("em_preparo")}
                className="px-4 min-h-[44px] rounded-xl text-xs font-bold bg-[#E6F2FF] border border-[#9BC8F5] text-[#1D5A96]"
              >
                Iniciar preparo
              </button>
            )}

            {order.status_preparacao === "em_preparo" && (
              <button
                type="button"
                disabled={!isOnline || busy}
                onClick={() => void handleStatusChange("pronto")}
                className="px-4 min-h-[44px] rounded-xl text-xs font-bold bg-[#E4F7EC] border border-[#8FD4AE] text-[#196B42]"
              >
                Marcar pronto
              </button>
            )}

            {order.status_preparacao === "pronto" && (
              <button
                type="button"
                disabled={!isOnline || busy}
                onClick={() => void handleStatusChange("entregue")}
                className="px-4 min-h-[44px] rounded-xl text-xs font-bold kitty-primary-gradient"
              >
                Confirmar entrega
              </button>
            )}
          </div>
        )}
      </section>

      {/* Itens (Modo Visualizacao ou Edicao) */}
      <section className="no-print bg-white border border-[#E8E4DF] rounded-2xl p-4 space-y-3 shadow-sm">
        <h2 className="text-sm font-extrabold text-[#1F242D]">
          Produtos do Pedido
        </h2>

        {!editing ? (
          <>
            <div className="divide-y divide-[#E8E4DF] border border-[#E8E4DF] rounded-xl overflow-hidden">
              {items.map((it) => (
                <div
                  key={it.id}
                  className="px-3 py-2.5 flex items-center justify-between gap-2 text-sm bg-[#FAF8F5]/40"
                >
                  <div>
                    <p className="font-bold text-[#1F242D]">
                      {it.quantidade}x {it.nome_produto_snapshot}
                    </p>
                    <p className="text-xs text-[#5A6577]">
                      Unitário: {formatCurrencyBRL(it.preco_unitario_snapshot)}
                    </p>
                  </div>
                  <span className="font-extrabold tabular-nums">
                    {formatCurrencyBRL(it.total_item)}
                  </span>
                </div>
              ))}
            </div>

            {order.observacoes && (
              <div className="rounded-xl bg-[#FFF8DB]/60 border border-[#F2D272] px-3 py-2 text-xs text-[#855D0B]">
                <strong>Observações:</strong> {order.observacoes}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
              <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DF] p-2.5">
                <span className="text-[#5A6577] block">Bruto</span>
                <strong className="text-sm">
                  {formatCurrencyBRL(order.total_bruto)}
                </strong>
              </div>
              <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DF] p-2.5">
                <span className="text-[#5A6577] block">Desconto</span>
                <strong className="text-sm">
                  {formatCurrencyBRL(order.desconto)}
                </strong>
              </div>
              <div className="rounded-xl bg-[#FFF0E5] border border-[#F7B78E] p-2.5">
                <span className="text-[#9A4112] block">Total final</span>
                <strong className="text-sm text-[#9A4112]">
                  {formatCurrencyBRL(order.total_final)}
                </strong>
              </div>
              <div className="rounded-xl bg-[#E4F7EC] border border-[#8FD4AE] p-2.5">
                <span className="text-[#196B42] block">
                  Recebido / Restante
                </span>
                <strong className="text-sm text-[#196B42]">
                  {formatCurrencyBRL(order.valor_recebido)} /{" "}
                  {formatCurrencyBRL(order.valor_restante)}
                </strong>
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-3">
            {editLines.map((line, idx) => (
              <div
                key={`${line.product_id}-${idx}`}
                className="rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] p-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{line.nome}</p>
                  <p className="text-xs text-[#5A6577]">
                    {formatCurrencyBRL(line.preco)} un
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setEditLines((prev) =>
                        prev
                          .map((l, i) =>
                            i === idx
                              ? { ...l, quantidade: l.quantidade - 1 }
                              : l
                          )
                          .filter((l) => l.quantidade > 0)
                      )
                    }
                    className="min-w-[42px] min-h-[42px] rounded-xl bg-white border border-[#E8E4DF] flex items-center justify-center"
                  >
                    {line.quantidade === 1 ? (
                      <Trash2 className="w-4 h-4 text-[#9E2A43]" />
                    ) : (
                      <Minus className="w-4 h-4" />
                    )}
                  </button>
                  <span className="w-7 text-center font-bold text-sm">
                    {line.quantidade}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEditLines((prev) =>
                        prev.map((l, i) =>
                          i === idx ? { ...l, quantidade: l.quantidade + 1 } : l
                        )
                      )
                    }
                    className="min-w-[42px] min-h-[42px] rounded-xl bg-white border border-[#E8E4DF] flex items-center justify-center"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            <div className="flex gap-2">
              <select
                value={addProdId}
                onChange={(e) => {
                  setAddProdId(e.target.value);
                  if (e.target.value) addProductToEdit(e.target.value);
                }}
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
              >
                <option value="">+ Adicionar outro produto ativo...</option>
                {activeProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.codigo ? `[${p.codigo}] ` : ""}
                    {p.nome} ({formatCurrencyBRL(p.preco)})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">
                  Desconto (R$)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={editDesconto}
                  onChange={(e) => setEditDesconto(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
                />
              </div>

              {order.tipo_atendimento === "consumo_local" && (
                <div>
                  <label className="block text-xs font-bold mb-1">Mesa</label>
                  <select
                    value={editMesaId ?? ""}
                    onChange={(e) =>
                      setEditMesaId(
                        e.target.value ? Number(e.target.value) : null
                      )
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
                  >
                    <option value="">Sem mesa</option>
                    {tables.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Observações</label>
              <textarea
                rows={2}
                value={editObs}
                onChange={(e) => setEditObs(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveEdit()}
                className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-xl font-bold text-sm kitty-primary-gradient"
              >
                <Save className="w-4 h-4" />
                Salvar alterações
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="px-4 min-h-[44px] rounded-xl border border-[#E8E4DF] text-sm font-semibold"
              >
                Cancelar edição
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Pagamentos Parciais e Quitacao */}
      <section className="no-print bg-white border border-[#E8E4DF] rounded-2xl p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[#1F242D] flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#196B42]" />
            Pagamentos do Pedido
          </h2>
          <span className="text-xs font-bold text-[#9E2A43]">
            Restante: {formatCurrencyBRL(order.valor_restante)}
          </span>
        </div>

        {payments.length === 0 ? (
          <p className="text-xs text-[#5A6577]">
            Nenhum recebimento registrado ainda.
          </p>
        ) : (
          <div className="space-y-1.5">
            {payments.map((p) => (
              <div
                key={p.id}
                className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DF] px-3 py-2 flex items-center justify-between text-xs sm:text-sm"
              >
                <div>
                  <strong className="text-[#196B42]">
                    {formatCurrencyBRL(p.valor)}
                  </strong>{" "}
                  • {FORMA_PAG_LABELS[p.forma_pagamento]}
                  {p.observacao ? ` (${p.observacao})` : ""}
                </div>
                <span className="text-xs text-[#5A6577]">
                  {formatDateTimeBR(p.created_at)} •{" "}
                  {p.creator?.nome ?? "Equipe"}
                </span>
              </div>
            ))}
          </div>
        )}

        {Number(order.valor_restante) > 0 &&
          order.status_preparacao !== "cancelado" && (
            <form
              onSubmit={handleAddPayment}
              className="pt-3 border-t border-[#E8E4DF] space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#1F242D]">
                  Registrar recebimento
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setPayAmount(Number(order.valor_restante).toFixed(2))
                  }
                  className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#E4F7EC] border border-[#8FD4AE] text-[#196B42]"
                >
                  Quitar restante ({formatCurrencyBRL(order.valor_restante)})
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max={Number(order.valor_restante)}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Valor (R$)"
                  className="min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm font-semibold"
                />
                <select
                  value={payForma}
                  onChange={(e) =>
                    setPayForma(e.target.value as FormaPagamento)
                  }
                  className="min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm font-semibold"
                >
                  <option value="dinheiro">Dinheiro</option>
                  <option value="pix">Pix</option>
                  <option value="cartao">Cartão</option>
                </select>
                <button
                  type="submit"
                  disabled={!isOnline || busy}
                  className="min-h-[44px] rounded-xl font-bold text-sm kitty-primary-gradient"
                >
                  {busy ? "Salvando..." : "Receber valor"}
                </button>
              </div>
            </form>
          )}
      </section>

      {/* Historico de Alteracoes */}
      <section className="no-print bg-white border border-[#E8E4DF] rounded-2xl p-4 space-y-2.5 shadow-sm">
        <h2 className="text-sm font-extrabold text-[#1F242D]">
          Registro de Alterações Importantes
        </h2>
        {history.length === 0 ? (
          <p className="text-xs text-[#5A6577]">Sem alterações registradas.</p>
        ) : (
          <div className="space-y-1.5">
            {history.map((h) => (
              <div
                key={h.id}
                className="text-xs text-[#5A6577] bg-[#FAF8F5] rounded-lg px-3 py-2 flex flex-wrap justify-between gap-2"
              >
                <span>
                  <strong className="text-[#1F242D]">
                    {h.usuario?.nome ?? "Equipe"}
                  </strong>{" "}
                  • {h.campo_alterado}:{" "}
                  {h.status_anterior ? `${h.status_anterior} → ` : ""}
                  <strong className="text-[#1F242D]">{h.status_novo}</strong>
                  {h.motivo ? ` — ${h.motivo}` : ""}
                </span>
                <span>{formatDateTimeBR(h.created_at)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modal Cancelamento com Motivo Obrigatorio */}
      {showCancel && (
        <div className="no-print fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E8E4DF] rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#9E2A43]">
                Cancelar Pedido {order.codigo_exibicao}
              </h3>
              <button
                type="button"
                onClick={() => setShowCancel(false)}
                className="p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#5A6577]">
              O pedido permanecerá salvo no histórico como{" "}
              <strong>Cancelado</strong>. Informe o motivo obrigatório:
            </p>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Ex: Cliente desistiu / erro de lançamento..."
              className="w-full px-3 py-2 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCancel(false)}
                className="px-4 min-h-[44px] rounded-xl border border-[#E8E4DF] text-sm font-semibold"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={busy || cancelReason.trim().length < 3}
                onClick={() =>
                  void handleStatusChange("cancelado", cancelReason.trim())
                }
                className="px-4 min-h-[44px] rounded-xl bg-[#FCE8EC] border border-[#F0A3B2] text-[#9E2A43] font-bold text-sm disabled:opacity-40"
              >
                Confirmar Cancelamento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Preparado para Impressao Futura */}
      {showPrint && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 print:static print:bg-transparent print:p-0">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3 print:border-none print:shadow-none">
            <div className="no-print flex items-center justify-between border-b border-[#E8E4DF] pb-2">
              <span className="text-sm font-bold">Prévia para Impressão</span>
              <button type="button" onClick={() => setShowPrint(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="print-receipt border border-dashed border-[#5A6577] p-3 text-xs space-y-2 font-mono">
              <div className="text-center border-b border-dashed border-[#5A6577] pb-2">
                <p className="font-bold text-sm">KITTY SALGADINHOS</p>
                <p>Pedido: {order.codigo_exibicao}</p>
                <p>
                  {order.table
                    ? order.table.nome
                    : TIPO_LABELS[order.tipo_atendimento]}
                </p>
                <p>Situação: {STATUS_PREP_LABELS[order.status_preparacao]}</p>
              </div>
              <div className="space-y-1">
                {items.map((it) => (
                  <div key={it.id} className="flex justify-between">
                    <span>
                      {it.quantidade}x {it.nome_produto_snapshot}
                    </span>
                    <span>{formatCurrencyBRL(it.total_item)}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-dashed border-[#5A6577] pt-2 space-y-0.5">
                <div className="flex justify-between font-bold">
                  <span>TOTAL:</span>
                  <span>{formatCurrencyBRL(order.total_final)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Recebido:</span>
                  <span>{formatCurrencyBRL(order.valor_recebido)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Restante:</span>
                  <span>{formatCurrencyBRL(order.valor_restante)}</span>
                </div>
              </div>
            </div>

            <div className="no-print flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-xl font-bold text-sm kitty-primary-gradient"
              >
                <Printer className="w-4 h-4" />
                Imprimir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
