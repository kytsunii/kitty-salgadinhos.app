"use client";

import { getTodaySaoPaulo, toSaoPauloDateKey } from "@/lib/datetime";
import type {
  FormaPagamento,
  Order,
  OrderItem,
  OrderStatusHistory,
  Payment,
  Product,
  StatusMesa,
  StatusPreparacao,
  StoreTable,
  TipoAtendimento,
} from "@/lib/types";

const STORAGE_KEY = "kitty_salgadinhos_demo_v1";

interface DemoState {
  seq: number;
  products: Product[];
  tables: StoreTable[];
  orders: Order[];
  history: Record<string, OrderStatusHistory[]>;
}

const DEFAULT_TABLES: StoreTable[] = [
  { id: 1, numero: 1, nome: "Mesa 1", status: "livre", updated_by: null, updated_at: new Date().toISOString() },
  { id: 2, numero: 2, nome: "Mesa 2", status: "livre", updated_by: null, updated_at: new Date().toISOString() },
  { id: 3, numero: 3, nome: "Mesa 3", status: "livre", updated_by: null, updated_at: new Date().toISOString() },
];

function loadState(): DemoState {
  if (typeof window === "undefined") {
    return { seq: 0, products: [], tables: DEFAULT_TABLES, orders: [], history: {} };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { seq: 0, products: [], tables: DEFAULT_TABLES, orders: [], history: {} };
    }
    const parsed = JSON.parse(raw) as DemoState;
    return {
      seq: parsed.seq ?? 0,
      products: parsed.products ?? [],
      tables: parsed.tables?.length ? parsed.tables : DEFAULT_TABLES,
      orders: parsed.orders ?? [],
      history: parsed.history ?? {},
    };
  } catch {
    return { seq: 0, products: [], tables: DEFAULT_TABLES, orders: [], history: {} };
  }
}

function saveState(state: DemoState) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function uid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export const demoStore = {
  getProducts(): Product[] {
    return loadState().products.slice().sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  },

  upsertProduct(input: { id?: string; nome: string; codigo: string | null; preco: number }): Product {
    const st = loadState();
    const now = new Date().toISOString();
    if (input.id) {
      const idx = st.products.findIndex((p) => p.id === input.id);
      if (idx >= 0) {
        st.products[idx] = { ...st.products[idx], ...input, updated_at: now };
        saveState(st);
        return st.products[idx];
      }
    }
    const prod: Product = {
      id: uid(),
      nome: input.nome,
      codigo: input.codigo,
      preco: input.preco,
      ativo: true,
      created_by: "demo-user",
      created_at: now,
      updated_at: now,
    };
    st.products.push(prod);
    saveState(st);
    return prod;
  },

  toggleProduct(id: string) {
    const st = loadState();
    const p = st.products.find((x) => x.id === id);
    if (p) {
      p.ativo = !p.ativo;
      p.updated_at = new Date().toISOString();
      saveState(st);
    }
  },

  deleteProduct(id: string) {
    const st = loadState();
    st.products = st.products.filter((x) => x.id !== id);
    saveState(st);
  },

  getTables(): StoreTable[] {
    return loadState().tables.slice().sort((a, b) => a.numero - b.numero);
  },

  toggleTable(id: number): StoreTable[] {
    const st = loadState();
    const t = st.tables.find((x) => x.id === id);
    if (t) {
      t.status = (t.status === "livre" ? "ocupada" : "livre") as StatusMesa;
      t.updated_at = new Date().toISOString();
      saveState(st);
    }
    return st.tables;
  },

  getOrders(): Order[] {
    return loadState().orders;
  },

  getOrderById(id: string): { order: Order | null; history: OrderStatusHistory[] } {
    const st = loadState();
    const order = st.orders.find((o) => o.id === id) ?? null;
    const hist = st.history[id] ?? [];
    return { order, history: hist };
  },

  createOrder(params: {
    client_request_id: string;
    tipo_atendimento: TipoAtendimento;
    mesa_id: number | null;
    cliente_nome: string | null;
    cliente_telefone: string | null;
    desconto: number;
    observacoes: string | null;
    scheduled_at: string | null;
    items: Array<{ product_id: string; quantidade: number }>;
    pagamento_inicial_valor: number;
    pagamento_inicial_forma: FormaPagamento | null;
    encomenda_confirmada: boolean;
  }): Order {
    const st = loadState();
    const existing = st.orders.find((o) => o.client_request_id === params.client_request_id);
    if (existing) return existing;

    const now = new Date().toISOString();
    const orderId = uid();
    const orderItems: OrderItem[] = params.items.map((it) => {
      const prod = st.products.find((p) => p.id === it.product_id);
      if (!prod || !prod.ativo) throw new Error("Produto inativo ou não encontrado.");
      const totalItem = Number((Number(prod.preco) * it.quantidade).toFixed(2));
      return {
        id: uid(),
        order_id: orderId,
        product_id: prod.id,
        codigo_produto_snapshot: prod.codigo,
        nome_produto_snapshot: prod.nome,
        preco_unitario_snapshot: Number(prod.preco),
        quantidade: it.quantidade,
        total_item: totalItem,
        created_at: now,
      };
    });

    const totalBruto = Number(orderItems.reduce((a, b) => a + b.total_item, 0).toFixed(2));
    const totalFinal = Number(Math.max(0, totalBruto - params.desconto).toFixed(2));
    const pago = Number(params.pagamento_inicial_valor.toFixed(2));
    const restante = Number(Math.max(0, totalFinal - pago).toFixed(2));

    st.seq += 1;
    const num = st.seq;
    const code = `KS-${String(num).padStart(4, "0")}`;
    const tbl = params.mesa_id ? st.tables.find((t) => t.id === params.mesa_id) : null;
    if (tbl) {
      tbl.status = "ocupada";
      tbl.updated_at = now;
    }

    const statusPrep: StatusPreparacao =
      params.tipo_atendimento === "encomenda"
        ? params.encomenda_confirmada
          ? "confirmada"
          : "recebida"
        : "aguardando_preparo";

    const payments: Payment[] =
      pago > 0 && params.pagamento_inicial_forma
        ? [
            {
              id: uid(),
              order_id: orderId,
              valor: pago,
              forma_pagamento: params.pagamento_inicial_forma,
              observacao: null,
              created_by: "demo-user",
              created_at: now,
              creator: { nome: "Demonstração" },
            },
          ]
        : [];

    const order: Order = {
      id: orderId,
      numero: num,
      codigo_exibicao: code,
      client_request_id: params.client_request_id,
      tipo_atendimento: params.tipo_atendimento,
      mesa_id: params.mesa_id,
      customer_id: null,
      cliente_nome_snapshot: params.cliente_nome,
      cliente_telefone_snapshot: params.cliente_telefone,
      status_preparacao: statusPrep,
      status_pagamento: restante === 0 ? "pago" : pago > 0 ? "parcial" : "pendente",
      total_bruto: totalBruto,
      desconto: params.desconto,
      total_final: totalFinal,
      valor_recebido: pago,
      valor_restante: restante,
      observacoes: params.observacoes,
      scheduled_at: params.scheduled_at,
      delivered_at: null,
      motivo_cancelamento: null,
      queue_order: num,
      created_by: "demo-user",
      updated_by: "demo-user",
      created_at: now,
      updated_at: now,
      order_items: orderItems,
      payments,
      creator: { nome: "Demonstração" },
      table: tbl ? { id: tbl.id, nome: tbl.nome, numero: tbl.numero } : null,
    };

    st.orders.push(order);
    st.history[orderId] = [
      {
        id: uid(),
        order_id: orderId,
        campo_alterado: "criacao",
        status_anterior: null,
        status_novo: statusPrep,
        motivo: null,
        usuario_id: "demo-user",
        created_at: now,
        usuario: { nome: "Demonstração" },
      },
    ];
    saveState(st);
    return order;
  },

  updateStatus(orderId: string, novo: StatusPreparacao, motivo: string | null) {
    const st = loadState();
    const o = st.orders.find((x) => x.id === orderId);
    if (!o) throw new Error("Pedido não encontrado.");
    if (novo === "cancelado" && (!motivo || motivo.trim().length < 3)) {
      throw new Error("Informe um motivo válido para cancelar.");
    }
    const prev = o.status_preparacao;
    const now = new Date().toISOString();
    o.status_preparacao = novo;
    if (novo === "cancelado") o.motivo_cancelamento = motivo;
    if (novo === "entregue") o.delivered_at = now;
    o.updated_at = now;

    st.history[orderId] = [
      {
        id: uid(),
        order_id: orderId,
        campo_alterado: "status_preparacao",
        status_anterior: prev,
        status_novo: novo,
        motivo,
        usuario_id: "demo-user",
        created_at: now,
        usuario: { nome: "Demonstração" },
      },
      ...(st.history[orderId] ?? []),
    ];
    saveState(st);
  },

  addPayment(orderId: string, valor: number, forma: FormaPagamento, obs: string | null) {
    const st = loadState();
    const o = st.orders.find((x) => x.id === orderId);
    if (!o) throw new Error("Pedido não encontrado.");
    if (valor <= 0 || valor > o.valor_restante) throw new Error("Valor inválido.");
    const now = new Date().toISOString();
    const prevStatus = o.status_pagamento;
    const payment: Payment = {
      id: uid(),
      order_id: orderId,
      valor: Number(valor.toFixed(2)),
      forma_pagamento: forma,
      observacao: obs,
      created_by: "demo-user",
      created_at: now,
      creator: { nome: "Demonstração" },
    };
    o.payments = [...(o.payments ?? []), payment];
    o.valor_recebido = Number((o.valor_recebido + valor).toFixed(2));
    o.valor_restante = Number(Math.max(0, o.total_final - o.valor_recebido).toFixed(2));
    o.status_pagamento = o.valor_restante === 0 ? "pago" : "parcial";
    o.updated_at = now;

    st.history[orderId] = [
      {
        id: uid(),
        order_id: orderId,
        campo_alterado: "pagamento",
        status_anterior: prevStatus,
        status_novo: o.status_pagamento,
        motivo: `Recebimento de R$ ${valor.toFixed(2)} (${forma})`,
        usuario_id: "demo-user",
        created_at: now,
        usuario: { nome: "Demonstração" },
      },
      ...(st.history[orderId] ?? []),
    ];
    saveState(st);
  },

  updateActiveOrder(
    orderId: string,
    itemsInput: Array<{ id?: string; product_id: string; quantidade: number }>,
    desconto: number,
    observacoes: string | null,
    mesaId: number | null
  ) {
    const st = loadState();
    const o = st.orders.find((x) => x.id === orderId);
    if (!o) throw new Error("Pedido não encontrado.");
    const now = new Date().toISOString();
    const oldItems = o.order_items ?? [];
    const newItems: OrderItem[] = itemsInput.map((it) => {
      if (it.id) {
        const found = oldItems.find((x) => x.id === it.id);
        if (found) {
          return {
            ...found,
            quantidade: it.quantidade,
            total_item: Number((found.preco_unitario_snapshot * it.quantidade).toFixed(2)),
          };
        }
      }
      const prod = st.products.find((p) => p.id === it.product_id);
      if (!prod) throw new Error("Produto não encontrado.");
      return {
        id: uid(),
        order_id: orderId,
        product_id: prod.id,
        codigo_produto_snapshot: prod.codigo,
        nome_produto_snapshot: prod.nome,
        preco_unitario_snapshot: Number(prod.preco),
        quantidade: it.quantidade,
        total_item: Number((Number(prod.preco) * it.quantidade).toFixed(2)),
        created_at: now,
      };
    });

    const totalBruto = Number(newItems.reduce((a, b) => a + b.total_item, 0).toFixed(2));
    const totalFinal = Number(Math.max(0, totalBruto - desconto).toFixed(2));
    if (o.valor_recebido > totalFinal) {
      throw new Error("O novo total é menor que o valor já recebido.");
    }
    o.order_items = newItems;
    o.total_bruto = totalBruto;
    o.desconto = desconto;
    o.total_final = totalFinal;
    o.valor_restante = Number((totalFinal - o.valor_recebido).toFixed(2));
    o.status_pagamento =
      o.valor_restante === 0 ? "pago" : o.valor_recebido > 0 ? "parcial" : "pendente";
    o.observacoes = observacoes;
    o.mesa_id = mesaId;
    const tbl = mesaId ? st.tables.find((t) => t.id === mesaId) : null;
    o.table = tbl ? { id: tbl.id, nome: tbl.nome, numero: tbl.numero } : null;
    o.updated_at = now;

    st.history[orderId] = [
      {
        id: uid(),
        order_id: orderId,
        campo_alterado: "edicao_pedido",
        status_anterior: null,
        status_novo: `Total R$ ${totalFinal.toFixed(2)}`,
        motivo: "Alteração de itens/desconto/observação",
        usuario_id: "demo-user",
        created_at: now,
        usuario: { nome: "Demonstração" },
      },
      ...(st.history[orderId] ?? []),
    ];
    saveState(st);
  },

  swapQueue(idA: string, idB: string) {
    const st = loadState();
    const a = st.orders.find((x) => x.id === idA);
    const b = st.orders.find((x) => x.id === idB);
    if (!a || !b) return;
    const tmp = a.queue_order;
    a.queue_order = b.queue_order;
    b.queue_order = tmp;
    saveState(st);
  },

  getFinancialSummary() {
    const orders = loadState().orders.filter((o) => o.status_preparacao !== "cancelado");
    const todayKey = getTodaySaoPaulo();
    const monthPrefix = todayKey.slice(0, 7);
    const weekAgo = new Date(Date.now() - 6 * 24 * 60 * 60 * 1000);
    const weekKey = toSaoPauloDateKey(weekAgo);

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

    const daily = summarize(orders.filter((o) => toSaoPauloDateKey(o.created_at) === todayKey));
    const weekly = summarize(orders.filter((o) => toSaoPauloDateKey(o.created_at) >= weekKey));
    const monthly = summarize(orders.filter((o) => toSaoPauloDateKey(o.created_at).startsWith(monthPrefix)));
    return { daily, weekly, monthly };
  },
};
