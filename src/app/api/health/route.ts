import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return NextResponse.json(
      { ok: false, configured: false, service: "KITTY SALGADINHOS" },
      { status: 200 }
    );
  }

  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false },
    });
    // Consulta minima apenas para manter o Supabase Free Tier acordado
    const { error } = await supabase
      .from("tables")
      .select("id", { count: "exact", head: true });

    return NextResponse.json({
      ok: !error,
      service: "KITTY SALGADINHOS",
      timestamp: new Date().toISOString(),
      error: error ? error.message : null,
    });
  } catch {
    return NextResponse.json(
      { ok: false, service: "KITTY SALGADINHOS" },
      { status: 500 }
    );
  }
}
