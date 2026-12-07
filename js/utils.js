/* Utilidades: moeda, datas, ids e escape de HTML. Valores monetários são sempre inteiros em centavos. */

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const BRL_SHORT = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1 });

export const fmt = (cents) => BRL.format((cents || 0) / 100);
/** Formato curto para rótulos de gráfico: "R$ 200", "R$ 1,2 mil". */
export const fmtShort = (cents) => {
  const reais = (cents || 0) / 100;
  if (Math.abs(reais) < 1000) return `R$ ${Math.round(reais)}`;
  return BRL_SHORT.format(reais);
};

export function uid() {
  if (globalThis.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function escapeHTML(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/* ---------- Datas (strings locais AAAA-MM-DD) ---------- */
const pad = (n) => String(n).padStart(2, '0');

export function toISO(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const todayISO = () => toISO(new Date());

export function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Soma meses mantendo o dia âncora (ex.: dia 31 vira 28/29/30 quando o mês é mais curto). */
export function addMonths(iso, n, anchorDay) {
  const [y, m, d] = iso.split('-').map(Number);
  const day = anchorDay || d;
  const target = new Date(y, m - 1 + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, last));
  return toISO(target);
}

export function daysBetween(fromISO, toISOStr) {
  const [y1, m1, d1] = fromISO.split('-').map(Number);
  const [y2, m2, d2] = toISOStr.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export const monthKey = (iso) => iso.slice(0, 7);
export const currentMonthKey = () => monthKey(todayISO());

export function shiftMonthKey(key, n) {
  return addMonths(`${key}-01`, n).slice(0, 7);
}

const MONTH_FMT = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const MONTH_SHORT = new Intl.DateTimeFormat('pt-BR', { month: 'short' });
const DAY_FMT = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' });
const DATE_FMT = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const monthLabel = (key) => cap(MONTH_FMT.format(parseISO(`${key}-01`)));
export const monthShort = (key) => MONTH_SHORT.format(parseISO(`${key}-01`)).replace('.', '');
export const dayLabel = (iso) => cap(DAY_FMT.format(parseISO(iso)).replace(/\./g, ''));
export const dateBR = (iso) => DATE_FMT.format(parseISO(iso));

export function relativeDue(days) {
  if (days < -1) return `Venceu há ${-days} dias`;
  if (days === -1) return 'Venceu ontem';
  if (days === 0) return 'Hoje';
  if (days === 1) return 'Amanhã';
  return `Em ${days} dias`;
}

/* ---------- Conversões para CSV/importação ---------- */

/** Aceita "1.234,56", "1234.56", "R$ 10,00", "-5". Retorna centavos (inteiro, sempre positivo). */
export function parseMoney(text) {
  let s = String(text ?? '').replace(/[R$\s ]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(Math.abs(n) * 100) : 0;
}

export const centsToPlain = (cents) => (cents / 100).toFixed(2).replace('.', ',');

/** Aceita AAAA-MM-DD ou DD/MM/AAAA. Retorna AAAA-MM-DD ou null. */
export function parseDateFlexible(text) {
  const s = String(text ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  return null;
}

export const normalize = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
