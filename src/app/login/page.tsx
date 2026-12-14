"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Mail, AlertCircle, PlayCircle } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!configured) {
      setErrorMsg(
        "Variáveis NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY não configuradas."
      );
      return;
    }

    if (!navigator.onLine) {
      setErrorMsg(
        "Sem conexão com a internet. Conecte o aparelho antes de entrar."
      );
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error || !data.user) {
        setErrorMsg("E-mail ou senha inválidos. Verifique com o responsável.");
        return;
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("ativo")
        .eq("id", data.user.id)
        .maybeSingle();

      if (!profile || profile.ativo !== true) {
        await supabase.auth.signOut();
        setErrorMsg(
          "Este usuário está desativado ou sem permissão. Fale com a administração."
        );
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setErrorMsg("Erro ao conectar ao servidor. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  const handleStartDemo = () => {
    document.cookie = "kitty_demo=1; path=/; max-age=86400";
    router.push("/");
    router.refresh();
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#FAF8F5]">
      <div className="w-full max-w-md bg-white border border-[#E8E4DF] rounded-2xl shadow-sm overflow-hidden">
        <div className="kitty-banner-gradient px-6 py-6 border-b border-[#E8E4DF] text-center">
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1F242D]">
            KITTY SALGADINHOS
          </h1>
          <p className="text-sm text-[#5A6577] mt-1">
            Acesso da equipe — vendas, preparo e encomendas
          </p>
        </div>

        <form onSubmit={handleLogin} className="p-6 space-y-4">
          {!configured && (
            <div className="bg-[#FFF8DB] border border-[#F2D272] text-[#855D0B] rounded-xl p-3.5 text-xs space-y-2.5">
              <p className="font-semibold">
                Banco Supabase ainda não conectado neste ambiente.
              </p>
              <p>
                Você pode testar todas as telas agora no{" "}
                <strong>Modo Demonstração Local</strong> ou configurar{" "}
                <code>.env.local</code> com sua URL e chave pública do Supabase
                gratuito.
              </p>
              <button
                type="button"
                onClick={handleStartDemo}
                className="w-full min-h-[44px] rounded-xl font-bold text-xs sm:text-sm bg-white border border-[#F2D272] text-[#855D0B] hover:bg-[#FFF3CC] inline-flex items-center justify-center gap-2"
              >
                <PlayCircle className="w-4 h-4" />
                Testar Sistema Completo Agora (Modo Demonstração)
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="bg-[#FCE8EC] border border-[#F0A3B2] text-[#9E2A43] rounded-xl p-3 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-[#1F242D] mb-1.5">
              E-mail de acesso
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#5A6577] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="equipe@kittysalgadinhos.com"
                className="w-full min-h-[46px] pl-10 pr-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F7B78E] text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-[#1F242D] mb-1.5">
              Senha
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#5A6577] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha"
                className="w-full min-h-[46px] pl-10 pr-3 rounded-xl border border-[#E8E4DF] bg-[#FAF8F5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#F7B78E] text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[48px] rounded-xl font-bold text-sm kitty-primary-gradient shadow-sm transition-all"
          >
            {loading ? "Entrando..." : "Entrar no Sistema"}
          </button>

          <p className="text-xs text-center text-[#5A6577] pt-1">
            Acesso restrito a dispositivos e colaboradores autorizados.
          </p>
        </form>
      </div>
    </div>
  );
}
