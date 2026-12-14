-- ============================================================================
-- KITTY SALGADINHOS — SCHEMA DO BANCO DE DADOS (SUPABASE / POSTGRESQL)
-- Versão: 1.1 (MVP Melhorado, Atômico, Seguro e 100% Compatível com Free Tier)
-- Fuso horário operacional: America/Sao_Paulo
-- ============================================================================
-- INSTRUÇÕES:
-- 1. Acesse seu projeto no Supabase -> SQL Editor -> New Query.
-- 2. Cole todo este conteúdo e clique em RUN.
-- 3. Depois, em Authentication -> Providers -> Email, desative "Enable Sign Ups"
--    se quiser impedir cadastros públicos externos (recomendado).
-- 4. Crie os usuários da equipe em Authentication -> Users -> Add user.
-- ============================================================================

BEGIN;

-- 1. EXTENSÕES
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. TIPOS ENUMERADOS (DOMÍNIOS CONTROLADOS)
DO $$ BEGIN
  CREATE TYPE public.tipo_atendimento_enum AS ENUM ('consumo_local', 'retirada', 'encomenda');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.status_preparacao_enum AS ENUM (
    'recebida',           -- exclusivo/inicial para encomendas futuras
    'confirmada',         -- encomenda confirmada
    'aguardando_preparo', -- fila imediata de preparo
    'em_preparo',         -- em produção na cozinha/balcão
    'pronto',             -- pronto para servir/retirar/entregar
    'entregue',           -- finalizado e entregue
    'cancelado'           -- cancelado com motivo obrigatório
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.status_pagamento_enum AS ENUM ('pendente', 'parcial', 'pago');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.forma_pagamento_enum AS ENUM ('dinheiro', 'pix', 'cartao');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.status_mesa_enum AS ENUM ('livre', 'ocupada');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 3. SEQUÊNCIA ATÔMICA PARA NUMERAÇÃO ÚNICA DE PEDIDOS
CREATE SEQUENCE IF NOT EXISTS public.order_number_seq
  AS BIGINT
  START WITH 1
  INCREMENT BY 1
  NO MAXVALUE
  CACHE 1;

-- 4. TABELAS PRINCIPAIS

-- 4.1 Perfis de Usuários (sincronizado com auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL DEFAULT 'Equipe KITTY',
  email TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'operador' CHECK (role IN ('admin', 'operador')),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4.2 Produtos
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL CHECK (char_length(trim(nome)) >= 2),
  codigo TEXT NULL,
  preco NUMERIC(10, 2) NOT NULL CHECK (preco >= 0),
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS products_codigo_unique_idx
  ON public.products (upper(trim(codigo)))
  WHERE codigo IS NOT NULL AND trim(codigo) <> '';

CREATE INDEX IF NOT EXISTS products_ativo_nome_idx
  ON public.products (ativo, nome);

-- 4.3 Mesas (3 mesas fixas iniciais: Mesa 1, Mesa 2, Mesa 3)
CREATE TABLE IF NOT EXISTS public.tables (
  id SMALLINT PRIMARY KEY CHECK (id BETWEEN 1 AND 20),
  numero SMALLINT NOT NULL UNIQUE,
  nome TEXT NOT NULL,
  status public.status_mesa_enum NOT NULL DEFAULT 'livre',
  updated_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4.4 Clientes (opcional, utilizado principalmente em encomendas)
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL CHECK (char_length(trim(nome)) >= 2),
  telefone TEXT NULL,
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS customers_nome_idx ON public.customers (nome);

-- 4.5 Pedidos
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  numero BIGINT NOT NULL UNIQUE DEFAULT nextval('public.order_number_seq'),
  codigo_exibicao TEXT GENERATED ALWAYS AS ('KS-' || lpad(numero::TEXT, 4, '0')) STORED,
  client_request_id UUID NULL UNIQUE, -- proteção contra duplicidade / clique duplo
  tipo_atendimento public.tipo_atendimento_enum NOT NULL,
  mesa_id SMALLINT NULL REFERENCES public.tables(id) ON DELETE SET NULL,
  customer_id UUID NULL REFERENCES public.customers(id) ON DELETE SET NULL,
  cliente_nome_snapshot TEXT NULL,
  cliente_telefone_snapshot TEXT NULL,
  status_preparacao public.status_preparacao_enum NOT NULL DEFAULT 'aguardando_preparo',
  status_pagamento public.status_pagamento_enum NOT NULL DEFAULT 'pendente',
  total_bruto NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (total_bruto >= 0),
  desconto NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (desconto >= 0),
  total_final NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (total_final >= 0),
  valor_recebido NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (valor_recebido >= 0),
  valor_restante NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (valor_restante >= 0),
  observacoes TEXT NULL,
  scheduled_at TIMESTAMPTZ NULL, -- data/hora prevista para encomenda
  delivered_at TIMESTAMPTZ NULL,
  motivo_cancelamento TEXT NULL,
  queue_order BIGINT NOT NULL DEFAULT 0, -- preserva ordem original de chegada
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  updated_by UUID NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT orders_desconto_valido CHECK (desconto <= total_bruto),
  CONSTRAINT orders_mesa_apenas_local CHECK (
    mesa_id IS NULL OR tipo_atendimento = 'consumo_local'
  ),
  CONSTRAINT orders_encomenda_tem_data CHECK (
    tipo_atendimento <> 'encomenda' OR scheduled_at IS NOT NULL
  ),
  CONSTRAINT orders_cancelado_tem_motivo CHECK (
    status_preparacao <> 'cancelado' OR (motivo_cancelamento IS NOT NULL AND char_length(trim(motivo_cancelamento)) >= 3)
  )
);

CREATE INDEX IF NOT EXISTS orders_status_prep_idx ON public.orders (status_preparacao, queue_order, created_at);
CREATE INDEX IF NOT EXISTS orders_scheduled_at_idx ON public.orders (scheduled_at) WHERE scheduled_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_created_at_idx ON public.orders (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_tipo_idx ON public.orders (tipo_atendimento);

-- 4.6 Itens do Pedido (com snapshot imutável de nome, código e preço)
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID NULL REFERENCES public.products(id) ON DELETE SET NULL,
  codigo_produto_snapshot TEXT NULL,
  nome_produto_snapshot TEXT NOT NULL,
  preco_unitario_snapshot NUMERIC(10, 2) NOT NULL CHECK (preco_unitario_snapshot >= 0),
  quantidade INTEGER NOT NULL CHECK (quantidade > 0),
  total_item NUMERIC(10, 2) NOT NULL CHECK (total_item >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS order_items_order_id_idx ON public.order_items (order_id);

-- 4.7 Pagamentos (suporta 1 ou mais pagamentos parciais por pedido)
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  valor NUMERIC(10, 2) NOT NULL CHECK (valor > 0),
  forma_pagamento public.forma_pagamento_enum NOT NULL,
  observacao TEXT NULL,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS payments_order_id_idx ON public.payments (order_id, created_at);

-- 4.8 Histórico de Alterações Importantes (Auditoria)
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  campo_alterado TEXT NOT NULL DEFAULT 'status_preparacao',
  status_anterior TEXT NULL,
  status_novo TEXT NOT NULL,
  motivo TEXT NULL,
  usuario_id UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS order_status_history_order_idx ON public.order_status_history (order_id, created_at DESC);

-- 5. FUNÇÕES AUXILIARES E TRIGGERS

-- 5.1 Atualiza updated_at automaticamente
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at BEFORE UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_products_updated_at ON public.products;
CREATE TRIGGER trg_products_updated_at BEFORE UPDATE ON public.products
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_tables_updated_at ON public.tables;
CREATE TRIGGER trg_tables_updated_at BEFORE UPDATE ON public.tables
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_customers_updated_at ON public.customers;
CREATE TRIGGER trg_customers_updated_at BEFORE UPDATE ON public.customers
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON public.orders;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5.2 Cria perfil automaticamente quando um usuário é criado no Supabase Auth
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, nome, email, role, ativo)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'nome'), ''), split_part(NEW.email, '@', 1)),
    NEW.email,
    'operador',
    TRUE
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- 5.3 Helper para verificar se usuário atual está autorizado e ativo
CREATE OR REPLACE FUNCTION public.is_authorized_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.ativo = TRUE
  );
$$;

-- 6. FUNÇÕES ATÔMICAS (RPCs) — PREVINE ERROS DE CÁLCULO E CONCORRÊNCIA ENTRE CELULARES

-- 6.1 Criar pedido completo atomicamente (itens + pagamento inicial opcional + histórico + mesa)
-- p_items formato JSONB: [{"product_id": "uuid", "quantidade": 2}, ...]
CREATE OR REPLACE FUNCTION public.create_order_atomic(
  p_client_request_id UUID,
  p_tipo_atendimento public.tipo_atendimento_enum,
  p_mesa_id SMALLINT DEFAULT NULL,
  p_cliente_nome TEXT DEFAULT NULL,
  p_cliente_telefone TEXT DEFAULT NULL,
  p_desconto NUMERIC DEFAULT 0,
  p_observacoes TEXT DEFAULT NULL,
  p_scheduled_at TIMESTAMPTZ DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::JSONB,
  p_pagamento_inicial_valor NUMERIC DEFAULT 0,
  p_pagamento_inicial_forma public.forma_pagamento_enum DEFAULT NULL,
  p_encomenda_confirmada BOOLEAN DEFAULT FALSE
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_existing public.orders;
  v_order public.orders;
  v_customer_id UUID := NULL;
  v_item JSONB;
  v_prod public.products;
  v_qtd INTEGER;
  v_line_total NUMERIC(10, 2);
  v_total_bruto NUMERIC(10, 2) := 0;
  v_desconto NUMERIC(10, 2) := COALESCE(p_desconto, 0);
  v_total_final NUMERIC(10, 2);
  v_pag_inicial NUMERIC(10, 2) := COALESCE(p_pagamento_inicial_valor, 0);
  v_valor_restante NUMERIC(10, 2);
  v_status_pag public.status_pagamento_enum;
  v_status_prep public.status_preparacao_enum;
  v_next_num BIGINT;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_authorized_staff() THEN
    RAISE EXCEPTION 'Usuário não autorizado.';
  END IF;

  -- Idempotência: se o mesmo client_request_id já existir, retorna sem duplicar
  IF p_client_request_id IS NOT NULL THEN
    SELECT * INTO v_existing FROM public.orders WHERE client_request_id = p_client_request_id;
    IF FOUND THEN
      RETURN v_existing;
    END IF;
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'O pedido deve conter pelo menos um produto.';
  END IF;

  IF p_tipo_atendimento <> 'consumo_local' AND p_mesa_id IS NOT NULL THEN
    RAISE EXCEPTION 'Mesa só pode ser selecionada para consumo no local.';
  END IF;

  IF p_tipo_atendimento = 'encomenda' AND p_scheduled_at IS NULL THEN
    RAISE EXCEPTION 'Encomendas exigem data e horário previstos.';
  END IF;

  IF v_desconto < 0 THEN
    RAISE EXCEPTION 'O desconto não pode ser negativo.';
  END IF;

  -- Valida todos os produtos e soma o bruto antes de inserir
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qtd := (v_item ->> 'quantidade')::INTEGER;
    IF v_qtd IS NULL OR v_qtd <= 0 THEN
      RAISE EXCEPTION 'Quantidade inválida para item do pedido.';
    END IF;

    SELECT * INTO v_prod
    FROM public.products
    WHERE id = (v_item ->> 'product_id')::UUID;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produto não encontrado.';
    END IF;

    IF v_prod.ativo IS NOT TRUE THEN
      RAISE EXCEPTION 'O produto "%" está inativo e não pode ser adicionado a novos pedidos.', v_prod.nome;
    END IF;

    v_line_total := round(v_prod.preco * v_qtd, 2);
    v_total_bruto := v_total_bruto + v_line_total;
  END LOOP;

  IF v_desconto > v_total_bruto THEN
    RAISE EXCEPTION 'O desconto (R$ %) não pode ultrapassar o total bruto (R$ %).', v_desconto, v_total_bruto;
  END IF;

  v_total_final := round(v_total_bruto - v_desconto, 2);

  IF v_pag_inicial < 0 OR v_pag_inicial > v_total_final THEN
    RAISE EXCEPTION 'O valor recebido inicial não pode ser negativo nem maior que o total final (R$ %).', v_total_final;
  END IF;

  IF v_pag_inicial > 0 AND p_pagamento_inicial_forma IS NULL THEN
    RAISE EXCEPTION 'Informe a forma de pagamento para o valor recebido.';
  END IF;

  v_valor_restante := round(v_total_final - v_pag_inicial, 2);

  IF v_total_final = 0 OR v_valor_restante = 0 THEN
    v_status_pag := 'pago';
  ELSIF v_pag_inicial > 0 THEN
    v_status_pag := 'parcial';
  ELSE
    v_status_pag := 'pendente';
  END IF;

  IF p_tipo_atendimento = 'encomenda' THEN
    v_status_prep := CASE WHEN p_encomenda_confirmada THEN 'confirmada' ELSE 'recebida' END;
  ELSE
    v_status_prep := 'aguardando_preparo';
  END IF;

  -- Salva cliente opcional quando informado
  IF p_cliente_nome IS NOT NULL AND char_length(trim(p_cliente_nome)) >= 2 THEN
    INSERT INTO public.customers (nome, telefone, created_by)
    VALUES (trim(p_cliente_nome), NULLIF(trim(COALESCE(p_cliente_telefone, '')), ''), v_user_id)
    RETURNING id INTO v_customer_id;
  END IF;

  v_next_num := nextval('public.order_number_seq');

  INSERT INTO public.orders (
    numero,
    client_request_id,
    tipo_atendimento,
    mesa_id,
    customer_id,
    cliente_nome_snapshot,
    cliente_telefone_snapshot,
    status_preparacao,
    status_pagamento,
    total_bruto,
    desconto,
    total_final,
    valor_recebido,
    valor_restante,
    observacoes,
    scheduled_at,
    queue_order,
    created_by,
    updated_by
  )
  VALUES (
    v_next_num,
    p_client_request_id,
    p_tipo_atendimento,
    p_mesa_id,
    v_customer_id,
    NULLIF(trim(COALESCE(p_cliente_nome, '')), ''),
    NULLIF(trim(COALESCE(p_cliente_telefone, '')), ''),
    v_status_prep,
    v_status_pag,
    v_total_bruto,
    v_desconto,
    v_total_final,
    v_pag_inicial,
    v_valor_restante,
    NULLIF(trim(COALESCE(p_observacoes, '')), ''),
    p_scheduled_at,
    v_next_num,
    v_user_id,
    v_user_id
  )
  RETURNING * INTO v_order;

  -- Insere itens com snapshot imutável
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qtd := (v_item ->> 'quantidade')::INTEGER;
    SELECT * INTO v_prod FROM public.products WHERE id = (v_item ->> 'product_id')::UUID;
    v_line_total := round(v_prod.preco * v_qtd, 2);

    INSERT INTO public.order_items (
      order_id, product_id, codigo_produto_snapshot, nome_produto_snapshot,
      preco_unitario_snapshot, quantidade, total_item
    )
    VALUES (
      v_order.id, v_prod.id, v_prod.codigo, v_prod.nome,
      v_prod.preco, v_qtd, v_line_total
    );
  END LOOP;

  -- Registra pagamento inicial se houver
  IF v_pag_inicial > 0 THEN
    INSERT INTO public.payments (order_id, valor, forma_pagamento, created_by)
    VALUES (v_order.id, v_pag_inicial, p_pagamento_inicial_forma, v_user_id);
  END IF;

  -- Se associou uma mesa, marca como ocupada
  IF p_mesa_id IS NOT NULL THEN
    UPDATE public.tables
    SET status = 'ocupada', updated_by = v_user_id
    WHERE id = p_mesa_id;
  END IF;

  -- Log inicial
  INSERT INTO public.order_status_history (order_id, campo_alterado, status_anterior, status_novo, usuario_id)
  VALUES (v_order.id, 'criacao', NULL, v_status_prep::TEXT, v_user_id);

  RETURN v_order;
END;
$$;

-- 6.2 Registrar pagamento adicional (parcial ou quitação) com trava contra concorrência
CREATE OR REPLACE FUNCTION public.add_payment_atomic(
  p_order_id UUID,
  p_valor NUMERIC,
  p_forma_pagamento public.forma_pagamento_enum,
  p_observacao TEXT DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_order public.orders;
  v_valor NUMERIC(10, 2) := round(p_valor, 2);
  v_novo_recebido NUMERIC(10, 2);
  v_novo_restante NUMERIC(10, 2);
  v_status_anterior public.status_pagamento_enum;
  v_novo_status public.status_pagamento_enum;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_authorized_staff() THEN
    RAISE EXCEPTION 'Usuário não autorizado.';
  END IF;

  IF v_valor IS NULL OR v_valor <= 0 THEN
    RAISE EXCEPTION 'O valor do pagamento deve ser maior que zero.';
  END IF;

  -- Lock na linha do pedido para evitar race condition entre 2 celulares
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido não encontrado.';
  END IF;

  IF v_order.status_preparacao = 'cancelado' THEN
    RAISE EXCEPTION 'Não é possível registrar pagamento em pedido cancelado.';
  END IF;

  IF v_valor > v_order.valor_restante THEN
    RAISE EXCEPTION 'O valor informado (R$ %) ultrapassa o saldo restante (R$ %).', v_valor, v_order.valor_restante;
  END IF;

  INSERT INTO public.payments (order_id, valor, forma_pagamento, observacao, created_by)
  VALUES (p_order_id, v_valor, p_forma_pagamento, NULLIF(trim(COALESCE(p_observacao, '')), ''), v_user_id);

  v_status_anterior := v_order.status_pagamento;
  v_novo_recebido := round(v_order.valor_recebido + v_valor, 2);
  v_novo_restante := round(v_order.total_final - v_novo_recebido, 2);

  IF v_novo_restante = 0 THEN
    v_novo_status := 'pago';
  ELSIF v_novo_recebido > 0 THEN
    v_novo_status := 'parcial';
  ELSE
    v_novo_status := 'pendente';
  END IF;

  UPDATE public.orders
  SET valor_recebido = v_novo_recebido,
      valor_restante = v_novo_restante,
      status_pagamento = v_novo_status,
      updated_by = v_user_id
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (order_id, campo_alterado, status_anterior, status_novo, motivo, usuario_id)
  VALUES (
    p_order_id,
    'pagamento',
    v_status_anterior::TEXT,
    v_novo_status::TEXT,
    format('Recebimento de R$ %s (%s)', v_valor, p_forma_pagamento),
    v_user_id
  );

  RETURN v_order;
END;
$$;

-- 6.3 Atualizar status de preparação / entrega / cancelamento com auditoria
CREATE OR REPLACE FUNCTION public.update_order_status_atomic(
  p_order_id UUID,
  p_novo_status public.status_preparacao_enum,
  p_motivo TEXT DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_order public.orders;
  v_status_anterior public.status_preparacao_enum;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_authorized_staff() THEN
    RAISE EXCEPTION 'Usuário não autorizado.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido não encontrado.';
  END IF;

  v_status_anterior := v_order.status_preparacao;

  IF v_status_anterior = 'cancelado' THEN
    RAISE EXCEPTION 'Pedidos cancelados não podem ter o status alterado.';
  END IF;

  IF p_novo_status = 'cancelado' AND (p_motivo IS NULL OR char_length(trim(p_motivo)) < 3) THEN
    RAISE EXCEPTION 'Informe um motivo válido para cancelar o pedido.';
  END IF;

  UPDATE public.orders
  SET status_preparacao = p_novo_status,
      motivo_cancelamento = CASE WHEN p_novo_status = 'cancelado' THEN trim(p_motivo) ELSE motivo_cancelamento END,
      delivered_at = CASE WHEN p_novo_status = 'entregue' THEN NOW() ELSE delivered_at END,
      updated_by = v_user_id
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (
    order_id, campo_alterado, status_anterior, status_novo, motivo, usuario_id
  )
  VALUES (
    p_order_id, 'status_preparacao', v_status_anterior::TEXT, p_novo_status::TEXT,
    NULLIF(trim(COALESCE(p_motivo, '')), ''), v_user_id
  );

  RETURN v_order;
END;
$$;

-- 6.4 Editar itens e desconto de um pedido ativo mantendo histórico de itens anteriores intacto ou recalculado
CREATE OR REPLACE FUNCTION public.update_active_order_atomic(
  p_order_id UUID,
  p_items JSONB, -- lista completa atual: [{"id": "optional-item-uuid", "product_id": "uuid", "quantidade": 2}]
  p_desconto NUMERIC DEFAULT 0,
  p_observacoes TEXT DEFAULT NULL,
  p_mesa_id SMALLINT DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_order public.orders;
  v_item JSONB;
  v_existing_item public.order_items;
  v_prod public.products;
  v_qtd INTEGER;
  v_total_bruto NUMERIC(10, 2) := 0;
  v_desconto NUMERIC(10, 2) := COALESCE(p_desconto, 0);
  v_total_final NUMERIC(10, 2);
  v_novo_restante NUMERIC(10, 2);
  v_novo_status_pag public.status_pagamento_enum;
  v_keep_ids UUID[] := ARRAY[]::UUID[];
  v_new_id UUID;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_authorized_staff() THEN
    RAISE EXCEPTION 'Usuário não autorizado.';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pedido não encontrado.';
  END IF;

  IF v_order.status_preparacao IN ('entregue', 'cancelado') THEN
    RAISE EXCEPTION 'Pedidos entregues ou cancelados não podem ser editados.';
  END IF;

  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'O pedido ativo precisa ter pelo menos 1 item.';
  END IF;

  IF v_order.tipo_atendimento <> 'consumo_local' AND p_mesa_id IS NOT NULL THEN
    RAISE EXCEPTION 'Mesa permitida apenas para consumo no local.';
  END IF;

  IF v_desconto < 0 THEN
    RAISE EXCEPTION 'Desconto inválido.';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_qtd := (v_item ->> 'quantidade')::INTEGER;
    IF v_qtd IS NULL OR v_qtd <= 0 THEN
      RAISE EXCEPTION 'Quantidade deve ser maior que zero.';
    END IF;

    IF (v_item ->> 'id') IS NOT NULL AND (v_item ->> 'id') <> '' THEN
      -- Preserva o preço snapshot original de itens que já estavam no pedido
      SELECT * INTO v_existing_item
      FROM public.order_items
      WHERE id = (v_item ->> 'id')::UUID AND order_id = p_order_id;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Item informado não pertence a este pedido.';
      END IF;

      UPDATE public.order_items
      SET quantidade = v_qtd,
          total_item = round(v_existing_item.preco_unitario_snapshot * v_qtd, 2)
      WHERE id = v_existing_item.id;

      v_keep_ids := array_append(v_keep_ids, v_existing_item.id);
      v_total_bruto := v_total_bruto + round(v_existing_item.preco_unitario_snapshot * v_qtd, 2);
    ELSE
      -- Item recém adicionado: valida se produto está ativo e tira snapshot do preço atual
      SELECT * INTO v_prod FROM public.products WHERE id = (v_item ->> 'product_id')::UUID;
      IF NOT FOUND OR v_prod.ativo IS NOT TRUE THEN
        RAISE EXCEPTION 'Produto indisponível ou inativo para adição.';
      END IF;

      INSERT INTO public.order_items (
        order_id, product_id, codigo_produto_snapshot, nome_produto_snapshot,
        preco_unitario_snapshot, quantidade, total_item
      )
      VALUES (
        p_order_id, v_prod.id, v_prod.codigo, v_prod.nome,
        v_prod.preco, v_qtd, round(v_prod.preco * v_qtd, 2)
      )
      RETURNING id INTO v_new_id;

      v_keep_ids := array_append(v_keep_ids, v_new_id);
      v_total_bruto := v_total_bruto + round(v_prod.preco * v_qtd, 2);
    END IF;
  END LOOP;

  -- Remove itens excluídos do pedido ativo
  DELETE FROM public.order_items
  WHERE order_id = p_order_id
    AND NOT (id = ANY(v_keep_ids));

  IF v_desconto > v_total_bruto THEN
    RAISE EXCEPTION 'O desconto não pode ser maior que o total dos itens.';
  END IF;

  v_total_final := round(v_total_bruto - v_desconto, 2);
  IF v_order.valor_recebido > v_total_final THEN
    RAISE EXCEPTION 'O novo total (R$ %) é menor que o valor já recebido (R$ %).', v_total_final, v_order.valor_recebido;
  END IF;

  v_novo_restante := round(v_total_final - v_order.valor_recebido, 2);
  IF v_novo_restante = 0 THEN
    v_novo_status_pag := 'pago';
  ELSIF v_order.valor_recebido > 0 THEN
    v_novo_status_pag := 'parcial';
  ELSE
    v_novo_status_pag := 'pendente';
  END IF;

  UPDATE public.orders
  SET total_bruto = v_total_bruto,
      desconto = v_desconto,
      total_final = v_total_final,
      valor_restante = v_novo_restante,
      status_pagamento = v_novo_status_pag,
      observacoes = NULLIF(trim(COALESCE(p_observacoes, '')), ''),
      mesa_id = p_mesa_id,
      updated_by = v_user_id
  WHERE id = p_order_id
  RETURNING * INTO v_order;

  INSERT INTO public.order_status_history (order_id, campo_alterado, status_anterior, status_novo, motivo, usuario_id)
  VALUES (p_order_id, 'edicao_pedido', NULL, format('Total R$ %s', v_total_final), 'Alteração de itens/desconto/observação', v_user_id);

  RETURN v_order;
END;
$$;

-- 6.5 Trocar ordem na fila preservando o numero original do pedido
CREATE OR REPLACE FUNCTION public.swap_queue_order_atomic(
  p_order_id_a UUID,
  p_order_id_b UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_order_a public.orders;
  v_order_b public.orders;
BEGIN
  IF v_user_id IS NULL OR NOT public.is_authorized_staff() THEN
    RAISE EXCEPTION 'Usuário não autorizado.';
  END IF;

  SELECT * INTO v_order_a FROM public.orders WHERE id = p_order_id_a FOR UPDATE;
  SELECT * INTO v_order_b FROM public.orders WHERE id = p_order_id_b FOR UPDATE;
  IF v_order_a.id IS NULL OR v_order_b.id IS NULL THEN
    RAISE EXCEPTION 'Pedido não encontrado para reordenação.';
  END IF;

  UPDATE public.orders SET queue_order = v_order_b.queue_order, updated_by = v_user_id WHERE id = v_order_a.id;
  UPDATE public.orders SET queue_order = v_order_a.queue_order, updated_by = v_user_id WHERE id = v_order_b.id;

  INSERT INTO public.order_status_history (order_id, campo_alterado, status_anterior, status_novo, motivo, usuario_id)
  VALUES (
    v_order_a.id, 'fila', v_order_a.queue_order::TEXT, v_order_b.queue_order::TEXT,
    format('Prioridade ajustada com %s', v_order_b.codigo_exibicao), v_user_id
  );
END;
$$;

-- 7. SEED DAS 3 MESAS OFICIAIS
INSERT INTO public.tables (id, numero, nome, status)
VALUES
  (1, 1, 'Mesa 1', 'livre'),
  (2, 2, 'Mesa 2', 'livre'),
  (3, 3, 'Mesa 3', 'livre')
ON CONFLICT (id) DO NOTHING;

-- 8. ROW LEVEL SECURITY (RLS) — SOMENTE EQUIPE AUTORIZADA E ATIVA
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;

-- Profiles
DROP POLICY IF EXISTS "profiles_select_staff" ON public.profiles;
CREATE POLICY "profiles_select_staff" ON public.profiles
  FOR SELECT TO authenticated USING (public.is_authorized_staff());

DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;
CREATE POLICY "profiles_update_self" ON public.profiles
  FOR UPDATE TO authenticated USING (id = auth.uid() AND public.is_authorized_staff())
  WITH CHECK (id = auth.uid());

-- Products (equipe compartilhada pode consultar, criar, editar, ativar/desativar, excluir)
DROP POLICY IF EXISTS "products_all_staff" ON public.products;
CREATE POLICY "products_all_staff" ON public.products
  FOR ALL TO authenticated
  USING (public.is_authorized_staff())
  WITH CHECK (public.is_authorized_staff());

-- Tables
DROP POLICY IF EXISTS "tables_select_staff" ON public.tables;
CREATE POLICY "tables_select_staff" ON public.tables
  FOR SELECT TO authenticated USING (public.is_authorized_staff());

DROP POLICY IF EXISTS "tables_update_staff" ON public.tables;
CREATE POLICY "tables_update_staff" ON public.tables
  FOR UPDATE TO authenticated
  USING (public.is_authorized_staff())
  WITH CHECK (public.is_authorized_staff());

-- Customers
DROP POLICY IF EXISTS "customers_all_staff" ON public.customers;
CREATE POLICY "customers_all_staff" ON public.customers
  FOR ALL TO authenticated
  USING (public.is_authorized_staff())
  WITH CHECK (public.is_authorized_staff());

-- Orders (leitura pelo staff; todas as alterações passam pelas RPCs atômicas com auditoria)
DROP POLICY IF EXISTS "orders_select_staff" ON public.orders;
CREATE POLICY "orders_select_staff" ON public.orders
  FOR SELECT TO authenticated USING (public.is_authorized_staff());

DROP POLICY IF EXISTS "orders_update_queue_staff" ON public.orders;

-- Order items
DROP POLICY IF EXISTS "order_items_select_staff" ON public.order_items;
CREATE POLICY "order_items_select_staff" ON public.order_items
  FOR SELECT TO authenticated USING (public.is_authorized_staff());

-- Payments
DROP POLICY IF EXISTS "payments_select_staff" ON public.payments;
CREATE POLICY "payments_select_staff" ON public.payments
  FOR SELECT TO authenticated USING (public.is_authorized_staff());

-- History
DROP POLICY IF EXISTS "history_select_staff" ON public.order_status_history;
CREATE POLICY "history_select_staff" ON public.order_status_history
  FOR SELECT TO authenticated USING (public.is_authorized_staff());

-- 9. HABILITAR SUPABASE REALTIME PARA SINCRONIZAÇÃO ENTRE CELULARES
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'orders'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'tables'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.tables;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'products'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.products;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'payments'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.payments;
  END IF;
END $$;

COMMIT;
