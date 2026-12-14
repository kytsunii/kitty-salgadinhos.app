export type TipoAtendimento = "consumo_local" | "retirada" | "encomenda";

export type StatusPreparacao =
  | "recebida"
  | "confirmada"
  | "aguardando_preparo"
  | "em_preparo"
  | "pronto"
  | "entregue"
  | "cancelado";

export type StatusPagamento = "pendente" | "parcial" | "pago";
export type FormaPagamento = "dinheiro" | "pix" | "cartao";
export type StatusMesa = "livre" | "ocupada";

export interface Profile {
  id: string;
  nome: string;
  email: string;
  role: "admin" | "operador";
  ativo: boolean;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  nome: string;
  codigo: string | null;
  preco: number;
  ativo: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface StoreTable {
  id: number;
  numero: number;
  nome: string;
  status: StatusMesa;
  updated_by: string | null;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  codigo_produto_snapshot: string | null;
  nome_produto_snapshot: string;
  preco_unitario_snapshot: number;
  quantidade: number;
  total_item: number;
  created_at: string;
}

export interface Payment {
  id: string;
  order_id: string;
  valor: number;
  forma_pagamento: FormaPagamento;
  observacao: string | null;
  created_by: string;
  created_at: string;
  creator?: { nome: string } | null;
}

export interface OrderStatusHistory {
  id: string;
  order_id: string;
  campo_alterado: string;
  status_anterior: string | null;
  status_novo: string;
  motivo: string | null;
  usuario_id: string;
  created_at: string;
  usuario?: { nome: string } | null;
}

export interface Order {
  id: string;
  numero: number;
  codigo_exibicao: string;
  client_request_id: string | null;
  tipo_atendimento: TipoAtendimento;
  mesa_id: number | null;
  customer_id: string | null;
  cliente_nome_snapshot: string | null;
  cliente_telefone_snapshot: string | null;
  status_preparacao: StatusPreparacao;
  status_pagamento: StatusPagamento;
  total_bruto: number;
  desconto: number;
  total_final: number;
  valor_recebido: number;
  valor_restante: number;
  observacoes: string | null;
  scheduled_at: string | null;
  delivered_at: string | null;
  motivo_cancelamento: string | null;
  queue_order: number;
  created_by: string;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  order_items?: OrderItem[];
  payments?: Payment[];
  creator?: { nome: string } | null;
  table?: { id: number; nome: string; numero: number } | null;
}
