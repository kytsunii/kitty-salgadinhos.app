"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarClock,
  History,
  Home,
  LogOut,
  Package,
  PlusCircle,
  WifiOff,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useConnection } from "@/components/ConnectionContext";

interface AppShellProps {
  userName: string;
  demoMode?: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/", label: "Início", icon: Home },
  { href: "/nova-venda", label: "Nova venda", icon: PlusCircle },
  { href: "/encomendas", label: "Encomendas", icon: CalendarClock },
  { href: "/produtos", label: "Produtos", icon: Package },
  { href: "/historico", label: "Histórico", icon: History },
];

export function AppShell({ userName, demoMode = false, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { isOnline, realtimeConnected } = useConnection();
  const [signingOut, setSigningOut] = useState(false);

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      if (demoMode) {
        document.cookie = "kitty_demo=; path=/; max-age=0";
      } else {
        const supabase = createClient();
        await supabase.auth.signOut();
      }
      router.push("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1F242D]">
      {demoMode && (
        <div
          role="status"
          className="no-print sticky top-0 z-50 w-full bg-[#FFF8DB] border-b border-[#F2D272] text-[#855D0B] px-4 py-2 text-xs font-semibold text-center"
        >
          MODO DEMONSTRAÇÃO LOCAL — Dados salvos apenas neste navegador para
          testes. Configure o Supabase gratuito (.env.local) para compartilhar
          entre celulares.
        </div>
      )}

      {/* Banner fixo de alerta de conexao */}
      {(!isOnline || (!demoMode && !realtimeConnected)) && (
        <div
          role="alert"
          className="no-print sticky top-0 z-50 w-full bg-[#FCE8EC] border-b border-[#F0A3B2] text-[#9E2A43] px-4 py-2.5 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 text-center"
        >
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>
            {!isOnline
              ? "Sem conexão com a internet — nenhuma alteração será salva até reconectar."
              : "Reconectando ao banco em tempo real... Confira sua internet antes de confirmar alterações."}
          </span>
        </div>
      )}

      {/* Cabecalho Superior */}
      <header className="no-print kitty-banner-gradient border-b border-[#E8E4DF]">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <Link href="/" className="block">
              <span className="text-base sm:text-lg font-extrabold tracking-tight text-[#1F242D]">
                KITTY SALGADINHOS
              </span>
            </Link>
            <p className="text-xs text-[#5A6577] truncate">
              Operador(a): <strong className="text-[#1F242D]">{userName}</strong>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/nova-venda"
              className="hidden sm:inline-flex items-center gap-1.5 px-4 min-h-[44px] rounded-xl text-sm font-bold kitty-primary-gradient shadow-sm"
            >
              <PlusCircle className="w-4 h-4" />
              Nova venda
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              disabled={signingOut}
              className="inline-flex items-center gap-1.5 px-3 min-h-[44px] rounded-xl bg-white/80 hover:bg-white border border-[#E8E4DF] text-xs sm:text-sm font-semibold text-[#1F242D]"
              title="Sair da conta"
            >
              <LogOut className="w-4 h-4 text-[#5A6577]" />
              <span>Sair</span>
            </button>
          </div>
        </div>

        {/* Navegacao Desktop */}
        <nav
          aria-label="Menu principal"
          className="hidden md:block bg-white/85 border-t border-[#E8E4DF]"
        >
          <div className="max-w-5xl mx-auto px-4 flex items-center gap-1">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 transition-colors ${
                    active
                      ? "border-[#EB6F6F] text-[#9A4112] bg-[#FFF0E5]/50"
                      : "border-transparent text-[#5A6577] hover:text-[#1F242D]"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      {/* Conteudo */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-4 pt-4 pb-24 md:pb-10">
        {children}
      </main>

      {/* Bottom Navigation Mobile (5 itens solicitados) */}
      <nav
        aria-label="Navegação inferior"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#E8E4DF] shadow-[0_-2px_10px_rgba(0,0,0,0.04)]"
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center py-2 min-h-[58px] text-[11px] font-semibold transition-colors ${
                  active
                    ? "text-[#9A4112] bg-[#FFF0E5]/70"
                    : "text-[#5A6577]"
                }`}
              >
                <Icon
                  className={`w-5 h-5 mb-0.5 ${
                    active ? "text-[#EB6F6F]" : "text-[#5A6577]"
                  }`}
                />
                <span className="truncate max-w-full px-0.5">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
