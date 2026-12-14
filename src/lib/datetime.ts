export const SAO_PAULO_TZ = "America/Sao_Paulo";

/**
 * Retorna a data no fuso America/Sao_Paulo no formato YYYY-MM-DD.
 * Nunca usa toISOString().slice(0,10) para evitar erro apos as 21h no Brasil.
 */
export function toSaoPauloDateKey(date: Date | string = new Date()): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: SAO_PAULO_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function getTodaySaoPaulo(): string {
  return toSaoPauloDateKey(new Date());
}

export function getNowTimeSaoPaulo(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: SAO_PAULO_TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(date);
}

export function getWeekdaySaoPaulo(date: Date = new Date()): string {
  const raw = new Intl.DateTimeFormat("pt-BR", {
    timeZone: SAO_PAULO_TZ,
    weekday: "long",
  }).format(date);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function getLongDateSaoPaulo(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: SAO_PAULO_TZ,
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

export function formatDateBR(isoOrDateKey: string | null | undefined): string {
  if (!isoOrDateKey) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDateKey)) {
    const [y, m, d] = isoOrDateKey.split("-");
    return `${d}/${m}/${y}`;
  }
  const d = new Date(isoOrDateKey);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: SAO_PAULO_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);
}

export function formatTimeBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: SAO_PAULO_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function formatDateTimeBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: SAO_PAULO_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/**
 * Converte data (YYYY-MM-DD) e hora (HH:MM) no fuso America/Sao_Paulo (-03:00) para ISO UTC.
 */
export function saoPauloLocalToIso(dateStr: string, timeStr: string): string {
  const safeTime = timeStr && /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : "12:00";
  return new Date(`${dateStr}T${safeTime}:00-03:00`).toISOString();
}

/**
 * Retorna limites UTC (startIso, endIso) para filtrar um dia YYYY-MM-DD em America/Sao_Paulo.
 */
export function getSaoPauloDayRangeIso(dateStr: string): { startIso: string; endIso: string } {
  const start = new Date(`${dateStr}T00:00:00-03:00`).toISOString();
  const end = new Date(`${dateStr}T23:59:59.999-03:00`).toISOString();
  return { startIso: start, endIso: end };
}

export function formatCurrencyBRL(value: number | string | null | undefined): string {
  const num = typeof value === "string" ? Number(value) : (value ?? 0);
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number.isFinite(num) ? num : 0);
}
