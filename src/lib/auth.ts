import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

const DEMO_PROFILE: Profile = {
  id: "demo-user",
  nome: "Equipe (Demonstração)",
  email: "demo@kittysalgadinhos.local",
  role: "operador",
  ativo: true,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

export async function requireStaffProfile(): Promise<{
  profile: Profile | null;
  blocked: boolean;
  configured: boolean;
  demoMode: boolean;
}> {
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  if (!configured) {
    const cookieStore = await cookies();
    const isDemo = cookieStore.get("kitty_demo")?.value === "1";
    if (!isDemo) {
      redirect("/login");
    }
    return {
      profile: DEMO_PROFILE,
      blocked: false,
      configured: false,
      demoMode: true,
    };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.ativo !== true) {
    return {
      profile: profile as Profile | null,
      blocked: true,
      configured: true,
      demoMode: false,
    };
  }

  return {
    profile: profile as Profile,
    blocked: false,
    configured: true,
    demoMode: false,
  };
}
