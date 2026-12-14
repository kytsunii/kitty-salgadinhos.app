"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { demoStore } from "@/lib/demoStore";
import { useConnection } from "@/components/ConnectionContext";
import {
  formatCurrencyBRL,
  getTodaySaoPaulo,
  saoPauloLocalToIso,
} from "@/lib/datetime";
import type {
  FormaPagamento,
  Order,
  Product,
  StoreTable,
  TipoAtendimento,
} from "@/lib/types";

interface NewSaleClientProps {
  activeProducts: Product[];
  tables: StoreTable[];
  demoMode?: boolean;
}

interface CartLine {
  product: Product;
  quantidade: number;
}

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function NewSaleClient({
  activeProducts: initialProducts,
  tables: initialTables,
  demoMode = false,
}: NewSaleClientProps) {
  const router = useRouter();
  const { isOnline } = useConnection();

  const [activeProducts, setActiveProducts] = useState<Product[]>(initialProducts);
  const [tables, setTables] = useState<StoreTable[]>(initialTables);

  useEffect(() => {
    if (demoMode) {
      setActiveProducts(demoStore.getProducts().filter((p) => p.ativo));
      setTables(demoStore.getTables());
    }
  }, [demoMode]);

  const [requestId, setRequestId] = useState<string>(() => makeUuid());
  const [tipo, setTipo] = useState<TipoAtendimento>("consumo_local");
  const [mesaId, setMesaId] = useState<number | null>(null);
  const [clienteNome, setClienteNome] = useState("");
  const [clienteTelefone, setClienteTelefone] = useState("");
  const [scheduledDate, setScheduledDate] = useState(() => getTodaySaoPaulo());
  const [scheduledTime, setScheduledTime] = useState("14:00");
  const [encomendaConfirmada, setEncomendaConfirmada] = useState(true);
  const [observacoes, setObservacoes] = useState("");

  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [descontoInput, setDescontoInput] = useState("");
  const [recebidoInput, setRecebidoInput] = useState("");
  const [formaPagamento, setFormaPagamento] =
    useState<FormaPagamento>("dinheiro");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = activeProducts.filter((p) => p.ativo);
    if (!q) return list;
    return list.filter(
      (p) =>
        p.nome.toLowerCase().includes(q) ||
        (p.codigo && p.codigo.toLowerCase().includes(q))
    );
  }, [activeProducts, search]);

  const totalBruto = useMemo(
    () =>
      cart.reduce(
        (acc, line) => acc + Number(line.product.preco) * line.quantidade,
        0
      ),
    [cart]
  );

  const desconto = useMemo(() => {
    const val = Number(descontoInput.replace(",", "."));
    if (!Number.isFinite(val) || val < 0) return 0;
    return Math.min(val, totalBruto);
  }, [descontoInput, totalBruto]);

  const totalFinal = Math.max(0, Number((totalBruto - desconto).toFixed(2)));

  const valorRecebido = useMemo(() => {
    const val = Number(recebidoInput.replace(",", "."));
    if (!Number.isFinite(val) || val < 0) return 0;
    return val;
  }, [recebidoInput]);

  const valorRestante = Math.max(
    0,
    Number((totalFinal - valorRecebido).toFixed(2))
  );

  const paymentPreview =
    totalFinal === 0 || (valorRecebido >= totalFinal && cart.length > 0)
      ? "Pago"
      : valorRecebido > 0
      ? "Parcial"
      : "Pendente";

  const addProduct = (product: Product) => {
    setErrorMsg(null);
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantidade: next[idx].quantidade + 1 };
        return next;
      }
      return [...prev, { product, quantidade: 1 }];
    });
  };

  const changeQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) =>
          line.product.id === productId
            ? { ...line, quantidade: line.quantidade + delta }
            : line
        )
        .filter((line) => line.quantidade > 0)
    );
  };

  const resetForm = () => {
    setRequestId(makeUuid());
    setTipo("consumo_local");
    setMesaId(null);
    setClienteNome("");
    setClienteTelefone("");
    setScheduledDate(getTodaySaoPaulo());
    setScheduledTime("14:00");
    setEncomendaConfirmada(true);
    setObservacoes("");
    setCart([]);
    setDescontoInput("");
    setRecebidoInput("");
    setFormaPagamento("dinheiro");
    setErrorMsg(null);
    setCreatedOrder(null);
  };

  const handleConfirm = async () => {
    setErrorMsg(null);
    if (!demoMode && !isOnline) {
      setErrorMsg(
        "Sem conexão com a internet. O pedido não foi enviado — seus itens permanecem salvos nesta tela."
      );
      return;
    }
    if (cart.length === 0) {
      setErrorMsg("Adicione pelo menos um produto ao pedido.");
      return;
    }

    const rawDesc = Number(descontoInput.replace(",", ".") || "0");
    if (!Number.isFinite(rawDesc) || rawDesc < 0 || rawDesc > totalBruto) {
      setErrorMsg("Desconto inválido (não pode ultrapassar o total dos itens).");
      return;
    }

    if (valorRecebido > totalFinal) {
      setErrorMsg(
        `O valor recebido (${formatCurrencyBRL(valorRecebido)}) não pode ser maior que o total final (${formatCurrencyBRL(totalFinal)}).`
      );
      return;
    }

    if (tipo === "encomenda" && (!scheduledDate || !scheduledTime)) {
      setErrorMsg("Informe a data e o horário previstos para a encomenda.");
      return;
    }

    setSubmitting(true);
    try {
      const scheduledIso =
        tipo === "encomenda"
          ? saoPauloLocalToIso(scheduledDate, scheduledTime)
          : null;

      if (demoMode) {
        const order = demoStore.createOrder({
          client_request_id: requestId,
          tipo_atendimento: tipo,
          mesa_id: tipo === "consumo_local" ? mesaId : null,
          cliente_nome: clienteNome.trim() || null,
          cliente_telefone: clienteTelefone.trim() || null,
          desconto: rawDesc,
          observacoes: observacoes.trim() || null,
          scheduled_at: scheduledIso,
          items: cart.map((c) => ({
            product_id: c.product.id,
            quantidade: c.quantidade,
          })),
          pagamento_inicial_valor: valorRecebido,
          pagamento_inicial_forma: valorRecebido > 0 ? formaPagamento : null,
          encomenda_confirmada: encomendaConfirmada,
        });
        setCreatedOrder(order);
        return;
      }

      const supabase = createClient();

      const { data, error } = await supabase.rpc("create_order_atomic", {
        p_client_request_id: requestId,
        p_tipo_atendimento: tipo,
        p_mesa_id: tipo === "consumo_local" ? mesaId : null,
        p_cliente_nome: clienteNome.trim() || null,
        p_cliente_telefone: clienteTelefone.trim() || null,
        p_desconto: rawDesc,
        p_observacoes: observacoes.trim() || null,
        p_scheduled_at: scheduledIso,
        p_items: cart.map((c) => ({
          product_id: c.product.id,
          quantidade: c.quantidade,
        })),
        p_pagamento_inicial_valor: valorRecebido,
        p_pagamento_inicial_forma: valorRecebido > 0 ? formaPagamento : null,
        p_encomenda_confirmada: encomendaConfirmada,
      });

      if (error) throw error;
      setCreatedOrder(data as Order);
      router.refresh();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Não foi possível salvar o pedido no banco. Tente novamente."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (createdOrder) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-[#8FD4AE] rounded-2xl p-6 text-center space-y-4 shadow-sm">
        <div className="w-14 h-14 rounded-full bg-[#E4F7EC] text-[#196B42] flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#196B42]">
            Pedido confirmado no banco
          </p>
          <h1 className="text-3xl font-extrabold text-[#1F242D] mt-1">
            {createdOrder.codigo_exibicao}
          </h1>
          <p className="text-sm text-[#5A6577] mt-1">
            Total final:{" "}
            <strong className="text-[#1F242D]">
              {formatCurrencyBRL(createdOrder.total_final)}
            </strong>{" "}
            • Restante:{" "}
            <strong className="text-[#1F242D]">
              {formatCurrencyBRL(createdOrder.valor_restante)}
            </strong>
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
          <Link
            href="/"
            className="inline-flex items-center justify-center min-h-[46px] rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] hover:bg-[#FFF0E5] font-bold text-sm"
          >
            Ir para Início
          </Link>
          <button
            type="button"
            onClick={resetForm}
            className="inline-flex items-center justify-center min-h-[46px] rounded-xl font-bold text-sm kitty-primary-gradient"
          >
            Criar outro pedido
          </button>
        </div>
        <Link
          href={`/pedidos/${createdOrder.id}`}
          className="inline-block text-xs font-semibold text-[#1D5A96] hover:underline"
        >
          Ver detalhes deste pedido
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-[#1F242D]">Nova Venda</h1>
          <p className="text-xs text-[#5A6577]">
            Selecione o atendimento, adicione os produtos e confirme.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-[#FCE8EC] border border-[#F0A3B2] text-[#9E2A43] rounded-xl px-4 py-3 text-sm font-medium">
          {errorMsg}
        </div>
      )}

      {/* 1. Tipo de Atendimento e Mesa / Encomenda */}
      <section className="bg-white border border-[#E8E4DF] rounded-2xl p-4 space-y-4 shadow-sm">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#5A6577] mb-2">
            1. Tipo de Atendimento
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                {
                  id: "consumo_local",
                  label: "Consumo no local",
                  activeCls: "bg-[#FFF0E5] border-[#F7B78E] text-[#9A4112]",
                },
                {
                  id: "retirada",
                  label: "Retirada",
                  activeCls: "bg-[#E6F2FF] border-[#9BC8F5] text-[#1D5A96]",
                },
                {
                  id: "encomenda",
                  label: "Encomenda",
                  activeCls: "bg-[#FFF8DB] border-[#F2D272] text-[#855D0B]",
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setTipo(opt.id);
                  if (opt.id !== "consumo_local") setMesaId(null);
                }}
                className={`min-h-[48px] px-2 rounded-xl border text-xs sm:text-sm font-bold transition-all ${
                  tipo === opt.id
                    ? opt.activeCls
                    : "bg-[#FAF8F5] border-[#E8E4DF] text-[#5A6577]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Mesa opcional apenas para consumo no local */}
        {tipo === "consumo_local" && (
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-[#5A6577] mb-2">
              2. Mesa (Opcional)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setMesaId(null)}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold ${
                  mesaId === null
                    ? "bg-[#FFF0E5] border-[#F7B78E] text-[#9A4112]"
                    : "bg-[#FAF8F5] border-[#E8E4DF] text-[#5A6577]"
                }`}
              >
                Sem mesa
              </button>
              {tables.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMesaId(t.id)}
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center justify-between ${
                    mesaId === t.id
                      ? "bg-[#FFF0E5] border-[#F7B78E] text-[#9A4112]"
                      : "bg-[#FAF8F5] border-[#E8E4DF] text-[#1F242D]"
                  }`}
                >
                  <span>{t.nome}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                      t.status === "livre"
                        ? "bg-[#E4F7EC] text-[#196B42]"
                        : "bg-[#FCE8EC] text-[#9E2A43]"
                    }`}
                  >
                    {t.status === "livre" ? "Livre" : "Ocupada"}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Campos de Encomenda */}
        {tipo === "encomenda" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#E8E4DF]">
            <div>
              <label className="block text-xs font-bold text-[#1F242D] mb-1">
                Data prevista *
              </label>
              <input
                type="date"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1F242D] mb-1">
                Horário previsto *
              </label>
              <input
                type="time"
                value={scheduledTime}
                onChange={(e) => setScheduledTime(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1F242D] mb-1">
                Nome do cliente
              </label>
              <input
                type="text"
                value={clienteNome}
                onChange={(e) => setClienteNome(e.target.value)}
                placeholder="Ex: Ana Paula"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1F242D] mb-1">
                Telefone de contato
              </label>
              <input
                type="tel"
                value={clienteTelefone}
                onChange={(e) => setClienteTelefone(e.target.value)}
                placeholder="(00) 00000-0000"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
              />
            </div>
            <div className="sm:col-span-2 flex items-center gap-2">
              <input
                id="enc-conf"
                type="checkbox"
                checked={encomendaConfirmada}
                onChange={(e) => setEncomendaConfirmada(e.target.checked)}
                className="w-4 h-4 accent-[#EB6F6F]"
              />
              <label htmlFor="enc-conf" className="text-xs font-semibold text-[#1F242D]">
                Marcar encomenda já como Confirmada (desmarque para deixar apenas Recebida)
              </label>
            </div>
          </div>
        )}
      </section>

      {/* 2. Produtos + Carrinho */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Lista de Produtos Ativos */}
        <section className="lg:col-span-7 bg-white border border-[#E8E4DF] rounded-2xl p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#1F242D]">
              3. Adicionar Produtos
            </h2>
            <span className="text-xs text-[#5A6577]">
              {activeProducts.length} ativo(s)
            </span>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#5A6577] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome ou código curto..."
              className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F7B78E] text-sm"
            />
          </div>

          {activeProducts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#E8E4DF] bg-[#FAF8F5] p-6 text-center space-y-2">
              <p className="text-sm text-[#5A6577]">
                Nenhum produto ativo cadastrado ainda.
              </p>
              <Link
                href="/produtos"
                className="inline-flex items-center px-4 min-h-[44px] rounded-xl text-xs font-bold bg-[#FFF0E5] border border-[#F7B78E] text-[#9A4112]"
              >
                Cadastrar Produtos
              </Link>
            </div>
          ) : filteredProducts.length === 0 ? (
            <p className="text-sm text-[#5A6577] py-4 text-center">
              Nenhum produto encontrado para &ldquo;{search}&rdquo;.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[420px] overflow-y-auto pr-1">
              {filteredProducts.map((prod) => {
                const inCart = cart.find((c) => c.product.id === prod.id);
                return (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => addProduct(prod)}
                    className={`min-h-[58px] text-left rounded-xl border p-3 flex items-center justify-between gap-2 transition-all ${
                      inCart
                        ? "bg-[#FFF0E5]/70 border-[#F7B78E]"
                        : "bg-[#FAF8F5] border-[#E8E4DF] hover:bg-[#FFF0E5]/40"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {prod.codigo && (
                          <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-white border border-[#E8E4DF] text-[#9A4112]">
                            {prod.codigo}
                          </span>
                        )}
                        <span className="text-sm font-bold text-[#1F242D] truncate">
                          {prod.nome}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[#5A6577] mt-0.5">
                        {formatCurrencyBRL(prod.preco)}
                      </p>
                    </div>
                    <span className="shrink-0 w-9 h-9 rounded-xl bg-white border border-[#E8E4DF] flex items-center justify-center font-extrabold text-sm text-[#9A4112]">
                      {inCart ? inCart.quantidade : "+"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Carrinho e Resumo Financeiro */}
        <section className="lg:col-span-5 bg-white border border-[#E8E4DF] rounded-2xl p-4 space-y-4 shadow-sm">
          <h2 className="text-sm font-extrabold text-[#1F242D] flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-[#EB6F6F]" />
            4. Itens e Pagamento
          </h2>

          {cart.length === 0 ? (
            <p className="text-xs text-[#5A6577] py-4 text-center bg-[#FAF8F5] rounded-xl border border-dashed border-[#E8E4DF]">
              Toque nos produtos ao lado para montar o pedido.
            </p>
          ) : (
            <div className="space-y-2">
              {cart.map((line) => (
                <div
                  key={line.product.id}
                  className="rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#1F242D] truncate">
                      {line.product.nome}
                    </p>
                    <p className="text-xs text-[#5A6577]">
                      {formatCurrencyBRL(line.product.preco)} un •{" "}
                      <strong className="text-[#1F242D]">
                        {formatCurrencyBRL(
                          Number(line.product.preco) * line.quantidade
                        )}
                      </strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label="Diminuir quantidade"
                      onClick={() => changeQty(line.product.id, -1)}
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-white border border-[#E8E4DF] flex items-center justify-center"
                    >
                      {line.quantidade === 1 ? (
                        <Trash2 className="w-4 h-4 text-[#9E2A43]" />
                      ) : (
                        <Minus className="w-4 h-4" />
                      )}
                    </button>
                    <span className="w-7 text-center font-extrabold text-sm tabular-nums">
                      {line.quantidade}
                    </span>
                    <button
                      type="button"
                      aria-label="Aumentar quantidade"
                      onClick={() => changeQty(line.product.id, 1)}
                      className="min-w-[44px] min-h-[44px] rounded-xl bg-white border border-[#E8E4DF] flex items-center justify-center"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Totais */}
          <div className="rounded-xl bg-[#FAF8F5] border border-[#E8E4DF] p-3 space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-[#5A6577]">Total dos itens</span>
              <span className="font-bold tabular-nums">
                {formatCurrencyBRL(totalBruto)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <label className="text-[#5A6577]">Desconto (R$)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={descontoInput}
                onChange={(e) => setDescontoInput(e.target.value)}
                placeholder="0,00"
                className="w-28 min-h-[40px] px-2.5 rounded-lg border border-[#E8E4DF] bg-white text-right font-semibold tabular-nums"
              />
            </div>

            <div className="flex justify-between pt-2 border-t border-[#E8E4DF] text-base font-extrabold">
              <span>Total final</span>
              <span className="tabular-nums text-[#9A4112]">
                {formatCurrencyBRL(totalFinal)}
              </span>
            </div>
          </div>

          {/* Pagamento Inicial */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-[#1F242D]">
                Valor recebido agora (R$)
              </label>
              <button
                type="button"
                onClick={() => setRecebidoInput(totalFinal.toFixed(2))}
                disabled={cart.length === 0}
                className="text-xs font-bold px-2.5 py-1 rounded-lg bg-[#E4F7EC] border border-[#8FD4AE] text-[#196B42] disabled:opacity-40"
              >
                Valor total ({formatCurrencyBRL(totalFinal)})
              </button>
            </div>

            <input
              type="number"
              min="0"
              step="0.01"
              value={recebidoInput}
              onChange={(e) => setRecebidoInput(e.target.value)}
              placeholder="0,00 (deixe vazio para Pendente)"
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm font-semibold tabular-nums"
            />

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "dinheiro", label: "Dinheiro" },
                  { id: "pix", label: "Pix" },
                  { id: "cartao", label: "Cartão" },
                ] as const
              ).map((fp) => (
                <button
                  key={fp.id}
                  type="button"
                  onClick={() => setFormaPagamento(fp.id)}
                  className={`min-h-[44px] rounded-xl border text-xs font-bold ${
                    formaPagamento === fp.id
                      ? "bg-[#E6F2FF] border-[#9BC8F5] text-[#1D5A96]"
                      : "bg-[#FAF8F5] border-[#E8E4DF] text-[#5A6577]"
                  }`}
                >
                  {fp.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-[#5A6577]">
                Restante:{" "}
                <strong className="text-[#1F242D]">
                  {formatCurrencyBRL(valorRestante)}
                </strong>
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full font-bold border ${
                  paymentPreview === "Pago"
                    ? "bg-[#E4F7EC] border-[#8FD4AE] text-[#196B42]"
                    : paymentPreview === "Parcial"
                    ? "bg-[#FFF8DB] border-[#F2D272] text-[#855D0B]"
                    : "bg-[#FCE8EC] border-[#F0A3B2] text-[#9E2A43]"
                }`}
              >
                Situação: {paymentPreview}
              </span>
            </div>
          </div>

          {/* Observacoes */}
          <div>
            <label className="block text-xs font-bold text-[#1F242D] mb-1">
              Observações (opcional)
            </label>
            <textarea
              rows={2}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Ex: sem cebola, entregar embalado separado..."
              className="w-full px-3 py-2 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
            />
          </div>

          <button
            type="button"
            disabled={!isOnline || submitting || cart.length === 0}
            onClick={() => void handleConfirm()}
            className="w-full min-h-[50px] rounded-xl font-extrabold text-sm kitty-primary-gradient shadow-sm"
          >
            {submitting ? "Salvando no banco..." : "Confirmar Pedido"}
          </button>
        </section>
      </div>
    </div>
  );
}
