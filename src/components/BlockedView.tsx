"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert, LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function BlockedView() {
  const router = useRouter();
  const handleExit = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#FAF8F5]">
      <div className="max-w-md w-full bg-white border border-[#F0A3B2] rounded-2xl p-6 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-[#FCE8EC] text-[#9E2A43] flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-bold text-[#1F242D]">
          KITTY SALGADINHOS — Acesso Desativado
        </h1>
        <p className="text-sm text-[#5A6577]">
          Seu perfil não está ativo para operar o sistema no momento. Solicite
          liberação ao responsável.
        </p>
        <button
          type="button"
          onClick={handleExit}
          className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-xl bg-[#FCE8EC] border border-[#F0A3B2] text-[#9E2A43] font-semibold text-sm"
        >
          <LogOut className="w-4 h-4" />
          Sair
        </button>
      </div>
    </div>
  );
}
