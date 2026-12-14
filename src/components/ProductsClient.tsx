"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Edit3,
  Package,
  Plus,
  Power,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { demoStore } from "@/lib/demoStore";
import { useConnection } from "@/components/ConnectionContext";
import { formatCurrencyBRL } from "@/lib/datetime";
import type { Product } from "@/lib/types";

interface ProductsClientProps {
  initialProducts: Product[];
  userId: string;
  demoMode?: boolean;
}

export function ProductsClient({
  initialProducts,
  userId,
  demoMode = false,
}: ProductsClientProps) {
  const router = useRouter();
  const { isOnline } = useConnection();
  const [products, setProducts] = useState<Product[]>(initialProducts);

  useEffect(() => {
    if (demoMode) {
      setProducts(demoStore.getProducts());
    }
  }, [demoMode]);
  const [statusFilter, setStatusFilter] = useState<
    "ativos" | "inativos" | "todos"
  >("ativos");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingProd, setEditingProd] = useState<Product | null>(null);
  const [nome, setNome] = useState("");
  const [codigo, setCodigo] = useState("");
  const [preco, setPreco] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const reload = async () => {
    if (demoMode) {
      setProducts(demoStore.getProducts());
      return;
    }
    const supabase = createClient();
    const { data } = await supabase
      .from("products")
      .select("*")
      .order("nome", { ascending: true });
    if (data) setProducts(data as Product[]);
    router.refresh();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter === "ativos" && !p.ativo) return false;
      if (statusFilter === "inativos" && p.ativo) return false;
      if (q) {
        return (
          p.nome.toLowerCase().includes(q) ||
          (p.codigo && p.codigo.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [products, statusFilter, search]);

  const openCreate = () => {
    setEditingProd(null);
    setNome("");
    setCodigo("");
    setPreco("");
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditingProd(p);
    setNome(p.nome);
    setCodigo(p.codigo ?? "");
    setPreco(String(p.preco));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!demoMode && !isOnline) return;
    setMsg(null);
    const priceNum = Number(preco.replace(",", "."));
    if (!nome.trim() || nome.trim().length < 2) {
      setMsg({ type: "err", text: "Informe um nome válido para o produto." });
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setMsg({ type: "err", text: "Informe um preço válido (>= 0)." });
      return;
    }

    setBusy(true);
    try {
      const payload = {
        nome: nome.trim(),
        codigo: codigo.trim() ? codigo.trim().toUpperCase() : null,
        preco: Number(priceNum.toFixed(2)),
      };

      if (demoMode) {
        demoStore.upsertProduct({ id: editingProd?.id, ...payload });
        setMsg({
          type: "ok",
          text: editingProd
            ? "Produto atualizado. Vendas antigas mantêm os valores originais."
            : "Produto cadastrado com sucesso.",
        });
        setModalOpen(false);
        await reload();
        return;
      }

      const supabase = createClient();

      if (editingProd) {
        const { error } = await supabase
          .from("products")
          .update(payload)
          .eq("id", editingProd.id);
        if (error) throw error;
        setMsg({
          type: "ok",
          text: "Produto atualizado. Vendas antigas mantêm os valores originais.",
        });
      } else {
        const { error } = await supabase
          .from("products")
          .insert({ ...payload, ativo: true, created_by: userId });
        if (error) throw error;
        setMsg({ type: "ok", text: "Produto cadastrado com sucesso." });
      }

      setModalOpen(false);
      await reload();
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Erro ao salvar produto.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (p: Product) => {
    if (!demoMode && !isOnline) return;
    setBusy(true);
    setMsg(null);
    try {
      if (demoMode) {
        demoStore.toggleProduct(p.id);
        await reload();
        return;
      }
      const supabase = createClient();
      const { error } = await supabase
        .from("products")
        .update({ ativo: !p.ativo })
        .eq("id", p.id);
      if (error) throw error;
      await reload();
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Erro ao alterar status.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (p: Product) => {
    if (!demoMode && !isOnline) return;
    const confirmed = window.confirm(
      `Excluir "${p.nome}" do catálogo?\n\nVendas antigas continuarão intactas com o nome e o preço praticados na época.`
    );
    if (!confirmed) return;
    setBusy(true);
    setMsg(null);
    try {
      if (demoMode) {
        demoStore.deleteProduct(p.id);
        setMsg({ type: "ok", text: "Produto excluído do catálogo." });
        await reload();
        return;
      }
      const supabase = createClient();
      const { error } = await supabase.from("products").delete().eq("id", p.id);
      if (error) throw error;
      setMsg({ type: "ok", text: "Produto excluído do catálogo." });
      await reload();
    } catch (err) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "Erro ao excluir produto.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-extrabold text-[#1F242D] flex items-center gap-2">
            <Package className="w-5 h-5 text-[#9A4112]" />
            Produtos
          </h1>
          <p className="text-xs text-[#5A6577]">
            Alterações de preço ou nome não modificam vendas antigas.
          </p>
        </div>

        <button
          type="button"
          disabled={!isOnline}
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-xl font-bold text-sm kitty-primary-gradient"
        >
          <Plus className="w-4 h-4" />
          Novo produto
        </button>
      </div>

      {msg && (
        <div
          className={`rounded-xl px-4 py-2.5 text-sm font-medium border ${
            msg.type === "ok"
              ? "bg-[#E4F7EC] border-[#8FD4AE] text-[#196B42]"
              : "bg-[#FCE8EC] border-[#F0A3B2] text-[#9E2A43]"
          }`}
        >
          {msg.text}
        </div>
      )}

      <section className="bg-white border border-[#E8E4DF] rounded-2xl p-4 space-y-3 shadow-sm">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "ativos", label: "Ativos" },
              { id: "inativos", label: "Inativos" },
              { id: "todos", label: "Todos" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`px-3.5 min-h-[40px] rounded-xl text-xs font-bold border ${
                statusFilter === f.id
                  ? "bg-[#FFF0E5] border-[#F7B78E] text-[#9A4112]"
                  : "bg-[#FAF8F5] border-[#E8E4DF] text-[#5A6577]"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#5A6577] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar produto por nome ou código..."
            className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
          />
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E8E4DF] rounded-2xl p-8 text-center text-sm text-[#5A6577]">
          Nenhum produto cadastrado neste filtro.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="bg-white border border-[#E8E4DF] rounded-2xl p-4 flex flex-col justify-between gap-3 shadow-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    {p.codigo && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E8E4DF] text-[#9A4112]">
                        {p.codigo}
                      </span>
                    )}
                    <h3 className="font-extrabold text-[#1F242D]">{p.nome}</h3>
                  </div>
                  <p className="text-base font-extrabold text-[#9A4112] mt-1">
                    {formatCurrencyBRL(p.preco)}
                  </p>
                </div>

                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                    p.ativo
                      ? "bg-[#E4F7EC] border-[#8FD4AE] text-[#196B42]"
                      : "bg-[#FCE8EC] border-[#F0A3B2] text-[#9E2A43]"
                  }`}
                >
                  {p.ativo ? "Ativo" : "Inativo"}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E8E4DF]">
                <button
                  type="button"
                  disabled={!isOnline || busy}
                  onClick={() => openEdit(p)}
                  className="inline-flex items-center gap-1 px-3 min-h-[40px] rounded-xl text-xs font-bold bg-[#E6F2FF] border border-[#9BC8F5] text-[#1D5A96]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Editar
                </button>
                <button
                  type="button"
                  disabled={!isOnline || busy}
                  onClick={() => void handleToggleActive(p)}
                  className="inline-flex items-center gap-1 px-3 min-h-[40px] rounded-xl text-xs font-bold bg-[#FFF8DB] border border-[#F2D272] text-[#855D0B]"
                >
                  <Power className="w-3.5 h-3.5" />
                  {p.ativo ? "Desativar" : "Reativar"}
                </button>
                <button
                  type="button"
                  disabled={!isOnline || busy}
                  onClick={() => void handleDelete(p)}
                  className="inline-flex items-center gap-1 px-3 min-h-[40px] rounded-xl text-xs font-bold bg-[#FCE8EC] border border-[#F0A3B2] text-[#9E2A43]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Excluir
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Criar / Editar Produto */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-[#E8E4DF] rounded-2xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#1F242D]">
                {editingProd ? "Editar Produto" : "Novo Produto"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">
                Nome do produto *
              </label>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Digite o nome oficial do produto"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">
                  Código curto (opcional)
                </label>
                <input
                  type="text"
                  value={codigo}
                  onChange={(e) => setCodigo(e.target.value)}
                  placeholder="Ex: C01"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Preço atual (R$) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={preco}
                  onChange={(e) => setPreco(e.target.value)}
                  placeholder="0,00"
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 min-h-[44px] rounded-xl border border-[#E8E4DF] text-sm font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 min-h-[44px] rounded-xl font-bold text-sm kitty-primary-gradient"
              >
                {busy ? "Salvando..." : "Salvar produto"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
