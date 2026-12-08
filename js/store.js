/* Estado da aplicação em memória + persistência no IndexedDB + cálculos financeiros. */
import { db } from './db.js';
import { guessCategoryIcon } from './icons.js';
import { zoomDataUrl } from './ui.js';
import { uid, todayISO, addMonths, monthKey, shiftMonthKey, currentMonthKey, normalize } from './utils.js';

export const DEFAULT_METHODS = ['Pix', 'Cartão de crédito', 'Cartão de débito', 'Dinheiro', 'Boleto'];

export const PALETTE = ['#7C8CF0', '#4FBFA0', '#E8A35C', '#E57A86', '#A78BFA', '#5FB8C9', '#D9B44A', '#D98BC6', '#8FBF6A', '#8A8F98'];

export const DEFAULT_CATEGORIES = [
  { id: 'c-alimentacao', name: 'Alimentação', kind: 'expense', color: '#E8A35C', icon: 'cat-food' },
  { id: 'c-mercado', name: 'Mercado', kind: 'expense', color: '#8FBF6A', icon: 'cat-cart' },
  { id: 'c-transporte', name: 'Transporte', kind: 'expense', color: '#5FB8C9', icon: 'cat-car' },
  { id: 'c-moradia', name: 'Moradia', kind: 'expense', color: '#7C8CF0', icon: 'cat-home' },
  { id: 'c-contas', name: 'Contas', kind: 'expense', color: '#D9B44A', icon: 'cat-bolt' },
  { id: 'c-assinaturas', name: 'Assinaturas', kind: 'expense', color: '#A78BFA', icon: 'cat-tv' },
  { id: 'c-saude', name: 'Saúde', kind: 'expense', color: '#E57A86', icon: 'cat-health' },
  { id: 'c-educacao', name: 'Educação', kind: 'expense', color: '#4FBFA0', icon: 'cat-edu' },
  { id: 'c-lazer', name: 'Lazer', kind: 'expense', color: '#D98BC6', icon: 'cat-game' },
  { id: 'c-compras', name: 'Compras', kind: 'expense', color: '#6FA8DC', icon: 'cat-bag' },
  { id: 'c-outros', name: 'Outros', kind: 'expense', color: '#8A8F98', icon: 'cat-other' },
  { id: 'c-salario', name: 'Salário', kind: 'income', color: '#4CC38A', icon: 'cat-salary' },
  { id: 'c-freela', name: 'Freelance', kind: 'income', color: '#6FA8DC', icon: 'cat-laptop' },
  { id: 'c-rendimentos', name: 'Rendimentos', kind: 'income', color: '#D9B44A', icon: 'cat-trend' },
  { id: 'c-outras-receitas', name: 'Outras receitas', kind: 'income', color: '#8A8F98', icon: 'cat-plus' }
];

/* Cores da v1 → paleta refinada da v2 (só migra cores que o usuário não alterou). */
const LEGACY_COLORS = {
  'c-alimentacao': '#ff8a3d', 'c-mercado': '#8bc34a', 'c-transporte': '#29c5d6', 'c-moradia': '#5b8cff',
  'c-contas': '#f2c94c', 'c-assinaturas': '#b07cff', 'c-saude': '#e85d75', 'c-educacao': '#34c78a',
  'c-lazer': '#ff6bcb', 'c-compras': '#29c5d6', 'c-outros': '#a0a4b8', 'c-salario': '#34c78a',
  'c-freela': '#5b8cff', 'c-rendimentos': '#f2c94c', 'c-outras-receitas': '#a0a4b8'
};
function migrateColors(categories) {
  let changed = false;
  const next = categories.map((c) => {
    const def = DEFAULT_CATEGORIES.find((d) => d.id === c.id);
    // Categorias sem ícone (versões anteriores) ganham o padrão ou um palpite pelo nome.
    if (!c.icon) { changed = true; c = { ...c, icon: def?.icon || guessCategoryIcon(c.name, c.kind) }; }
    if (def && LEGACY_COLORS[c.id] && c.color.toLowerCase() === LEGACY_COLORS[c.id]) { changed = true; return { ...c, color: def.color }; }
    return c;
  });
  return { next, changed };
}

const DEFAULT_SETTINGS = { initialBalance: 0, theme: 'dark', glass: 55, lastBackup: null };

/** Cartão padrão: compras com a forma de pagamento "Cartão de crédito" entram na fatura. */
export const DEFAULT_CARDS = [{ id: 'card-nubank', name: 'Nubank', method: 'Cartão de crédito', closingDay: 18, dueDay: 25 }];

export const state = {
  transactions: [],
  subscriptions: [],
  categories: [],
  methods: [],
  cards: [],
  settings: { ...DEFAULT_SETTINGS }
};

/* ---------- Eventos ---------- */
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => fn());

const saveMeta = (key) => db.put('meta', { key, value: state[key] });

/* ---------- Carga inicial ---------- */
export async function load() {
  const [transactions, subscriptions, meta] = await Promise.all([
    db.getAll('transactions'), db.getAll('subscriptions'), db.getAll('meta')
  ]);
  const m = Object.fromEntries(meta.map((x) => [x.key, x.value]));
  state.transactions = transactions;
  state.subscriptions = subscriptions;
  state.categories = Array.isArray(m.categories) ? m.categories : DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  state.methods = Array.isArray(m.methods) ? m.methods : [...DEFAULT_METHODS];
  state.settings = { ...DEFAULT_SETTINGS, ...(m.settings || {}) };
  state.cards = Array.isArray(m.cards) ? m.cards : DEFAULT_CARDS.map((c) => ({ ...c }));
  if (!m.cards) await saveMeta('cards');
  const migrated = migrateColors(state.categories);
  state.categories = migrated.next;
  if (!m.categories || migrated.changed) await saveMeta('categories');
  if (!m.methods) await saveMeta('methods');
  if (!m.settings) await saveMeta('settings');
  await migrateLogos();
  await migrateInstallmentDates();
  return processSubscriptions();
}

/* ---------- Configurações, categorias e formas de pagamento ---------- */
export async function updateSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  await saveMeta('settings');
  emit();
}

export async function addCategory(name, kind) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Informe um nome.');
  const exists = state.categories.find((c) => c.kind === kind && normalize(c.name) === normalize(trimmed));
  if (exists) return exists;
  const used = state.categories.length;
  const cat = { id: `c-${uid()}`, name: trimmed, kind, color: PALETTE[used % PALETTE.length], icon: guessCategoryIcon(trimmed, kind) };
  state.categories = [...state.categories, cat];
  await saveMeta('categories');
  emit();
  return cat;
}

export async function updateCategory(id, patch) {
  state.categories = state.categories.map((c) => (c.id === id ? { ...c, ...patch } : c));
  await saveMeta('categories');
  emit();
}

export async function deleteCategory(id) {
  state.categories = state.categories.filter((c) => c.id !== id);
  await saveMeta('categories');
  emit();
}

export const categoryUsage = (id) =>
  state.transactions.filter((t) => t.categoryId === id).length + state.subscriptions.filter((s) => s.categoryId === id).length;

export async function addMethod(name) {
  const trimmed = name.trim();
  if (!trimmed || state.methods.some((m) => normalize(m) === normalize(trimmed))) return;
  state.methods = [...state.methods, trimmed];
  await saveMeta('methods');
  emit();
}

export async function deleteMethod(name) {
  state.methods = state.methods.filter((m) => m !== name);
  await saveMeta('methods');
  emit();
}

export function catById(id) {
  return state.categories.find((c) => c.id === id) || { id: null, name: 'Sem categoria', color: '#8A8F98', kind: 'expense', icon: 'cat-other' };
}
export const categoriesOf = (kind) => state.categories.filter((c) => c.kind === kind);

/* ---------- Cartões de crédito e faturas ---------- */
const clampDay = (n) => Math.max(1, Math.min(31, Math.floor(Number(n) || 1)));

export async function saveCard(data) {
  const card = {
    id: data.id || `card-${uid()}`,
    name: String(data.name || '').trim() || 'Cartão',
    method: data.method,
    closingDay: clampDay(data.closingDay),
    dueDay: clampDay(data.dueDay)
  };
  if (!card.method) throw new Error('Escolha a forma de pagamento ligada ao cartão.');
  const clash = state.cards.find((c) => c.id !== card.id && c.method === card.method);
  if (clash) throw new Error(`"${card.method}" já está ligada ao cartão ${clash.name}.`);
  state.cards = state.cards.some((c) => c.id === card.id)
    ? state.cards.map((c) => (c.id === card.id ? card : c))
    : [...state.cards, card];
  await saveMeta('cards');
  emit();
  return card;
}

export async function deleteCard(id) {
  state.cards = state.cards.filter((c) => c.id !== id);
  await saveMeta('cards');
  emit();
}

export const cardForMethod = (method) => (method ? state.cards.find((c) => c.method === method) || null : null);

const pad2 = (n) => String(n).padStart(2, '0');
const daysIn = (y, m) => new Date(y, m, 0).getDate();
const ymd = (y, m, d) => `${y}-${pad2(m)}-${pad2(Math.min(d, daysIn(y, m)))}`;
const nextMonth = (y, m) => (m === 12 ? [y + 1, 1] : [y, m + 1]);

/**
 * Fatura em que cai uma compra feita em `iso`.
 * Compras a partir do dia de fechamento (inclusive) vão para a fatura seguinte.
 * Retorna { closeDate, dueDate } — o vencimento identifica a fatura.
 */
export function invoiceFor(card, iso) {
  const [y, m, d] = iso.split('-').map(Number);
  let [cy, cm] = [y, m];
  if (d >= Math.min(card.closingDay, daysIn(y, m))) [cy, cm] = nextMonth(y, m);
  const closeDate = ymd(cy, cm, card.closingDay);
  let [dy, dm] = [cy, cm];
  if (card.dueDay <= card.closingDay) [dy, dm] = nextMonth(cy, cm);
  return { closeDate, dueDate: ymd(dy, dm, card.dueDay) };
}

/**
 * Primeiro dia da fatura em que cai uma data: o dia do fechamento anterior.
 * (Compras a partir do fechamento já vão para a fatura seguinte, então essa data pertence à mesma fatura.)
 */
export function invoiceStartDate(card, iso) {
  const { closeDate } = invoiceFor(card, iso);
  return addMonths(closeDate, -1, card.closingDay);
}

/** Data em que o lançamento mexe no saldo: compras no cartão contam no vencimento da fatura. */
export function cashDate(t) {
  const card = cardForMethod(t.method);
  return card ? invoiceFor(card, t.date).dueDate : t.date;
}

/** Todas as faturas de um cartão (agrupadas pelo vencimento), em ordem cronológica. */
export function cardInvoices(card) {
  const map = new Map();
  for (const t of state.transactions) {
    if (t.method !== card.method) continue;
    const inv = invoiceFor(card, t.date);
    if (!map.has(inv.dueDate)) map.set(inv.dueDate, { ...inv, total: 0, items: [] });
    const entry = map.get(inv.dueDate);
    entry.total += t.type === 'income' ? -t.amount : t.amount;
    entry.items.push(t);
  }
  // Garante que a fatura aberta (de hoje) exista mesmo sem compras.
  const open = invoiceFor(card, todayISO());
  if (!map.has(open.dueDate)) map.set(open.dueDate, { ...open, total: 0, items: [] });
  return [...map.values()].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

/** Situação de uma fatura em relação a hoje. */
export function invoiceStatus(inv, today = todayISO()) {
  if (today < inv.closeDate) return 'open';
  if (today <= inv.dueDate) return 'closed';
  return 'paid';
}

/** Resumo para o Início: fatura fechada a pagar (se houver) e a fatura aberta atual. */
export function cardSummary(card) {
  const today = todayISO();
  const invoices = cardInvoices(card);
  const open = invoices.find((i) => i.dueDate === invoiceFor(card, today).dueDate);
  const closed = invoices.find((i) => invoiceStatus(i, today) === 'closed') || null;
  const future = invoices.filter((i) => i.dueDate > open.dueDate);
  return { open, closed, future, invoices };
}

/* ---------- Parcelamentos ---------- */

/** Compras parceladas agrupadas, com progresso calculado pela data em que cada parcela é paga. */
export function installmentPlans() {
  const today = todayISO();
  const groups = new Map();
  for (const t of state.transactions) {
    if (!t.installment) continue;
    if (!groups.has(t.installment.group)) groups.set(t.installment.group, []);
    groups.get(t.installment.group).push(t);
  }
  return [...groups.values()].map((items) => {
    items.sort((a, b) => a.installment.n - b.installment.n);
    const first = items[0];
    const total = first.installment.total;
    const skipped = first.installment.n - 1; // parcelas anteriores ao cadastro (já pagas)
    const withCash = items.map((t) => ({ t, cash: cashDate(t) }));
    const paidItems = withCash.filter((x) => x.cash <= today);
    const pending = withCash.filter((x) => x.cash > today);
    const paidCount = skipped + paidItems.length;
    return {
      group: first.installment.group,
      description: first.description || catById(first.categoryId).name,
      categoryId: first.categoryId,
      method: first.method,
      type: first.type,
      total,
      paidCount,
      totalAmount: first.installment.totalAmount || items.reduce((a, t) => a + t.amount, 0),
      perInstallment: items[items.length - 1].amount,
      remaining: pending.reduce((a, x) => a + x.t.amount, 0),
      next: pending[0] || null,
      lastCash: withCash[withCash.length - 1].cash,
      purchaseDate: addMonths(first.date, -(first.installment.n - 1), Number(first.date.slice(8, 10))),
      items,
      done: pending.length === 0
    };
  }).sort((a, b) => (a.done - b.done) || (a.next?.cash || a.lastCash).localeCompare(b.next?.cash || b.lastCash));
}

/** Quanto as parcelas pendentes comprometem em cada um dos próximos meses (pela data de pagamento). */
export function installmentCommitment(months = 6) {
  const today = todayISO();
  const startKey = monthKey(today);
  const out = [];
  for (let i = 0; i < months; i++) out.push({ key: shiftMonthKey(startKey, i), total: 0 });
  for (const t of state.transactions) {
    if (!t.installment || t.type !== 'expense') continue;
    const cash = cashDate(t);
    if (cash <= today) continue;
    const slot = out.find((o) => o.key === monthKey(cash));
    if (slot) slot.total += t.amount;
  }
  return out;
}

/* ---------- Lançamentos ---------- */

/**
 * Cria um lançamento. Para compras parceladas (installments > 1) gera uma parcela por mês.
 * - amountMode "total": o valor informado é o total da compra; "each": é o valor de cada parcela.
 * - startAt: número da parcela atual. Para uma compra que já está em andamento (ex.: 5/12),
 *   só são criadas as parcelas de 5 a 12 — as anteriores já estão refletidas no saldo inicial.
 *   A data informada é sempre a data original da compra (parcela 1).
 * O resto da divisão em centavos vai para a 1ª parcela, para a soma bater com o total.
 */
export async function addTransaction({
  type, amount, date, description, categoryId, method,
  installments = 1, startAt = 1, amountMode = 'total', subscriptionId = null
}) {
  if (!(amount > 0)) throw new Error('Informe um valor maior que zero.');
  const n = Math.max(1, Math.min(72, Math.floor(installments)));
  const createdAt = Date.now();
  const items = [];
  if (n === 1) {
    items.push({ id: uid(), type, amount, date, description: description.trim(), categoryId, method, installment: null, subscriptionId, createdAt });
  } else {
    const first = Math.max(1, Math.min(n, Math.floor(startAt))) - 1;
    const total = amountMode === 'each' ? amount * n : amount;
    const group = uid();
    const base = Math.floor(total / n);
    const remainder = total - base * n;
    const anchor = Number(date.slice(8, 10));
    const card = type === 'expense' ? cardForMethod(method) : null;
    for (let i = first; i < n; i++) {
      const monthly = addMonths(date, i, anchor);
      items.push({
        id: uid(), type, amount: base + (i === 0 ? remainder : 0),
        // No cartão, da 2ª parcela em diante a cobrança entra quando a fatura abre (como no Nubank).
        date: card && i > 0 ? invoiceStartDate(card, monthly) : monthly,
        description: description.trim(), categoryId, method,
        installment: { group, n: i + 1, total: n, totalAmount: total }, subscriptionId, createdAt
      });
    }
  }
  await db.putMany('transactions', items);
  state.transactions = [...state.transactions, ...items];
  emit();
  return items;
}

export async function updateTransaction(id, patch) {
  const current = state.transactions.find((t) => t.id === id);
  if (!current) return;
  const updated = { ...current, ...patch, description: (patch.description ?? current.description).trim() };
  await db.put('transactions', updated);
  state.transactions = state.transactions.map((t) => (t.id === id ? updated : t));
  emit();
}

export async function deleteTransaction(id) {
  const t = state.transactions.find((x) => x.id === id);
  await db.delete('transactions', id);
  state.transactions = state.transactions.filter((x) => x.id !== id);
  // Apagar um reembolso volta a pessoa para "a receber" na cobrança original.
  if (t?.reimbursement) await setPersonStatus(t.reimbursement.chargeId, t.reimbursement.personId, null, null);
  emit();
}

export async function deleteInstallmentGroup(group) {
  const ids = state.transactions.filter((t) => t.installment?.group === group).map((t) => t.id);
  await db.deleteMany('transactions', ids);
  state.transactions = state.transactions.filter((t) => !ids.includes(t.id));
  emit();
}

/* ---------- Assinaturas ---------- */
export async function saveSubscription(data) {
  const existing = data.id ? state.subscriptions.find((s) => s.id === data.id) : null;
  const sub = {
    id: existing?.id || uid(),
    name: data.name.trim(),
    amount: data.amount,
    cycle: data.cycle === 'yearly' ? 'yearly' : 'monthly',
    nextDate: data.nextDate,
    anchorDay: Number(data.nextDate.slice(8, 10)),
    categoryId: data.categoryId,
    method: data.method,
    active: data.active !== false,
    autoPost: data.autoPost !== false,
    notes: (data.notes || '').trim(),
    split: normalizeSplit(data.split),
    logo: typeof data.logo === 'string' && data.logo.startsWith('data:image/') ? data.logo : null,
    createdAt: existing?.createdAt || Date.now()
  };
  if (!sub.name) throw new Error('Informe o nome do serviço.');
  if (!(sub.amount > 0)) throw new Error('Informe um valor maior que zero.');
  const others = sub.split.reduce((a, p) => a + p.amount, 0);
  if (others > sub.amount) throw new Error('A soma das partes das outras pessoas passa do valor da assinatura.');
  await db.put('subscriptions', sub);
  // Opcional: aplica a divisão também à última cobrança já lançada (ex.: a deste mês).
  if (data.applyToCharge) {
    const charge = state.transactions.find((t) => t.id === data.applyToCharge);
    if (charge) await setChargeSplit(charge, sub.split);
  }
  state.subscriptions = existing
    ? state.subscriptions.map((s) => (s.id === sub.id ? sub : s))
    : [...state.subscriptions, sub];
  await processSubscriptions();
  emit();
  return sub;
}

export async function deleteSubscription(id) {
  await db.delete('subscriptions', id);
  state.subscriptions = state.subscriptions.filter((s) => s.id !== id);
  emit();
}

const nextCycleDate = (sub) => addMonths(sub.nextDate, sub.cycle === 'yearly' ? 12 : 1, sub.anchorDay);

/** Registra a cobrança atual como despesa e avança a próxima data de renovação. */
export async function paySubscription(id, { silent = false } = {}) {
  const sub = state.subscriptions.find((s) => s.id === id);
  if (!sub) return;
  const tx = {
    id: uid(), type: 'expense', amount: sub.amount, date: sub.nextDate, description: sub.name,
    categoryId: sub.categoryId, method: sub.method, installment: null, subscriptionId: sub.id, createdAt: Date.now(),
    split: splitForCharge(sub.split)
  };
  const updated = { ...sub, nextDate: nextCycleDate(sub) };
  await db.put('transactions', tx);
  await db.put('subscriptions', updated);
  state.transactions = [...state.transactions, tx];
  state.subscriptions = state.subscriptions.map((s) => (s.id === id ? updated : s));
  if (!silent) emit();
}

/* ---------- Assinaturas divididas ---------- */

/** Limpa a lista de pessoas: nome obrigatório, valor em centavos ≥ 0. */
function normalizeSplit(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((p) => ({ id: p.id || `p-${uid()}`, name: String(p.name || '').trim(), amount: Math.max(0, Math.round(Number(p.amount) || 0)) }))
    .filter((p) => p.name);
}

const splitForCharge = (split) => (split && split.length
  ? { people: split.map((p) => ({ id: p.id, name: p.name, amount: p.amount, receivedAt: null, reimbursementId: null })) }
  : null);

/**
 * Logos antigas eram exibidas com zoom de 12% via CSS. Agora a imagem salva é exatamente o que aparece
 * (o enquadramento é feito no editor), então aplicamos esse zoom uma única vez nas logos antigas.
 */
async function migrateLogos() {
  if (state.settings.logosV2) return;
  const subs = state.subscriptions.filter((s) => s.logo);
  for (const sub of subs) {
    try {
      const logo = await zoomDataUrl(sub.logo, 1.12);
      const updated = { ...sub, logo };
      await db.put('subscriptions', updated);
      state.subscriptions = state.subscriptions.map((s) => (s.id === sub.id ? updated : s));
    } catch { /* mantém a logo original se não conseguir processar */ }
  }
  state.settings = { ...state.settings, logosV2: true };
  await saveMeta('settings');
}

/**
 * Parcelas no cartão lançadas antes desta versão ficavam no dia da compra original.
 * Uma única vez, movemos as parcelas a partir da 2ª para o início da própria fatura (a fatura não muda).
 */
async function migrateInstallmentDates() {
  if (state.settings.installmentsV2) return;
  const changed = [];
  state.transactions = state.transactions.map((t) => {
    if (!t.installment || t.installment.n < 2 || t.type !== 'expense') return t;
    const card = cardForMethod(t.method);
    if (!card) return t;
    const start = invoiceStartDate(card, t.date);
    if (start === t.date) return t;
    const updated = { ...t, date: start };
    changed.push(updated);
    return updated;
  });
  if (changed.length) await db.putMany('transactions', changed);
  state.settings = { ...state.settings, installmentsV2: true };
  await saveMeta('settings');
}

/** Logo (imagem) da assinatura, se houver — usada no lugar da inicial em todo o app. */
export const subLogo = (id) => (id ? state.subscriptions.find((s) => s.id === id)?.logo || null : null);

/** Quanto da assinatura é realmente seu (valor total − partes das outras pessoas). */
export const myShare = (sub) => sub.amount - (sub.split || []).reduce((a, p) => a + p.amount, 0);

/** Última cobrança lançada da assinatura (para aplicar a divisão retroativamente). */
export function lastCharge(subId) {
  return state.transactions
    .filter((t) => t.subscriptionId === subId && t.type === 'expense')
    .sort((a, b) => b.date.localeCompare(a.date))[0] || null;
}

async function setChargeSplit(charge, split) {
  // Mantém quem já pagou; recalcula o restante.
  const prev = charge.split?.people || [];
  const people = (split || []).map((p) => {
    const old = prev.find((o) => o.id === p.id);
    return old && old.receivedAt ? { ...old, name: p.name } : { id: p.id, name: p.name, amount: p.amount, receivedAt: null, reimbursementId: null };
  });
  const updated = { ...charge, split: people.length ? { people } : null };
  await db.put('transactions', updated);
  state.transactions = state.transactions.map((t) => (t.id === charge.id ? updated : t));
}

async function setPersonStatus(chargeId, personId, receivedAt, reimbursementId) {
  const charge = state.transactions.find((t) => t.id === chargeId);
  if (!charge?.split) return;
  const updated = {
    ...charge,
    split: { people: charge.split.people.map((p) => (p.id === personId ? { ...p, receivedAt, reimbursementId } : p)) }
  };
  await db.put('transactions', updated);
  state.transactions = state.transactions.map((t) => (t.id === chargeId ? updated : t));
}

/**
 * Marca que uma pessoa pagou sua parte: cria uma entrada (reembolso) no saldo
 * e abate o valor das despesas da categoria da assinatura.
 */
export async function receiveShare(chargeId, personId, { date = todayISO(), method = 'Pix' } = {}) {
  const charge = state.transactions.find((t) => t.id === chargeId);
  const person = charge?.split?.people.find((p) => p.id === personId);
  if (!person || person.receivedAt) return;
  const tx = {
    id: uid(), type: 'income', amount: person.amount, date,
    description: `${charge.description} — ${person.name}`,
    categoryId: charge.categoryId, method, installment: null, subscriptionId: charge.subscriptionId,
    reimbursement: { chargeId, personId, name: person.name }, createdAt: Date.now()
  };
  await db.put('transactions', tx);
  state.transactions = [...state.transactions, tx];
  await setPersonStatus(chargeId, personId, date, tx.id);
  emit();
}

/** Desfaz o recebimento (apaga o reembolso e volta a pessoa para pendente). */
export async function undoShare(chargeId, personId) {
  const charge = state.transactions.find((t) => t.id === chargeId);
  const person = charge?.split?.people.find((p) => p.id === personId);
  if (!person) return;
  if (person.reimbursementId) {
    await db.delete('transactions', person.reimbursementId);
    state.transactions = state.transactions.filter((t) => t.id !== person.reimbursementId);
  }
  await setPersonStatus(chargeId, personId, null, null);
  emit();
}

/**
 * Janela de cobrança da parte das outras pessoas numa cobrança dividida.
 * - No cartão: do fechamento da fatura em que a cobrança caiu até o vencimento dela (ex.: 18 a 25).
 *   Cada cobrança pertence a uma única fatura, então nunca entra em dois ciclos.
 * - Fora do cartão (Pix, boleto…): no mesmo ciclo de cobrança do cartão principal (ex.: 18 a 25).
 */
export function shareWindow(charge) {
  const card = cardForMethod(charge.method);
  if (card) {
    const inv = invoiceFor(card, charge.date);
    return { from: inv.closeDate, to: inv.dueDate, card };
  }
  // Fora do cartão: usa o mesmo ciclo de cobrança (fechamento → vencimento) do cartão principal.
  const ref = state.cards[0];
  if (ref) {
    const inv = invoiceFor(ref, charge.date);
    return { from: inv.closeDate, to: inv.dueDate, card: null };
  }
  return { from: charge.date, to: addMonths(charge.date, 0, Number(charge.date.slice(8, 10)) + 7), card: null };
}

/** upcoming = fatura ainda aberta (não cobrar ainda) · due = dentro da janela · overdue = passou do vencimento */
export function shareStatus(charge, today = todayISO()) {
  const w = shareWindow(charge);
  if (today < w.from) return 'upcoming';
  if (today <= w.to) return 'due';
  return 'overdue';
}

/** Cobranças divididas com alguém ainda pendente, com a janela e a situação de cobrança. */
export function pendingShares({ include = 'all' } = {}) {
  const today = todayISO();
  return state.transactions
    .filter((t) => t.split?.people?.some((p) => !p.receivedAt))
    .map((charge) => {
      const people = charge.split.people;
      const pending = people.filter((p) => !p.receivedAt);
      return {
        charge,
        people,
        pending,
        window: shareWindow(charge),
        status: shareStatus(charge, today),
        pendingAmount: pending.reduce((a, p) => a + p.amount, 0),
        mine: charge.amount - people.reduce((a, p) => a + p.amount, 0)
      };
    })
    .filter((x) => include === 'all' || (include === 'chargeable' ? x.status !== 'upcoming' : x.status === 'upcoming'))
    .sort((a, b) => a.window.to.localeCompare(b.window.to) || a.charge.date.localeCompare(b.charge.date));
}

/**
 * Resumo por pessoa (agrupado pelo nome): assinaturas em que ela está e quanto paga por ciclo.
 * - pending/pendingTotal: só o que já pode ser cobrado (fatura fechada), acumulando ciclos em aberto;
 * - upcoming/upcomingTotal: o que está na fatura aberta e só poderá ser cobrado a partir do fechamento.
 */
export function peopleSummary() {
  const today = todayISO();
  const map = new Map();
  const get = (name) => {
    const key = normalize(name);
    if (!map.has(key)) map.set(key, { key, name: name.trim(), subs: [], monthly: 0, pending: [], pendingTotal: 0, upcoming: [], upcomingTotal: 0, receivedTotal: 0 });
    return map.get(key);
  };
  for (const sub of state.subscriptions) {
    if (!sub.active) continue;
    for (const p of sub.split || []) {
      const entry = get(p.name);
      entry.subs.push({ sub, amount: p.amount });
      entry.monthly += sub.cycle === 'yearly' ? Math.round(p.amount / 12) : p.amount;
    }
  }
  for (const t of state.transactions) {
    if (!t.split?.people?.length) continue;
    const window = shareWindow(t);
    const status = shareStatus(t, today);
    for (const p of t.split.people) {
      const entry = get(p.name);
      if (p.receivedAt) { entry.receivedTotal += p.amount; continue; }
      const item = { charge: t, person: p, window, status };
      if (status === 'upcoming') { entry.upcoming.push(item); entry.upcomingTotal += p.amount; }
      else { entry.pending.push(item); entry.pendingTotal += p.amount; }
    }
  }
  const byWindow = (a, b) => a.window.to.localeCompare(b.window.to) || a.charge.date.localeCompare(b.charge.date);
  return [...map.values()]
    .map((e) => ({
      ...e,
      pending: e.pending.sort(byWindow),
      upcoming: e.upcoming.sort(byWindow),
      overdue: e.pending.some((x) => x.status === 'overdue'),
      deadline: e.pending.reduce((m, x) => (!m || x.window.to < m ? x.window.to : m), null),
      nextFrom: e.upcoming.reduce((m, x) => (!m || x.window.from < m ? x.window.from : m), null)
    }))
    .filter((e) => e.subs.length || e.pending.length || e.upcoming.length)
    .sort((a, b) => b.pendingTotal - a.pendingTotal || b.upcomingTotal - a.upcomingTotal || a.name.localeCompare(b.name));
}

/** Marca como recebidas todas as partes já cobráveis de uma pessoa (fatura fechada). */
export async function receiveAllFrom(key, opts) {
  const entry = peopleSummary().find((e) => e.key === key);
  if (!entry) return 0;
  for (const { charge, person } of entry.pending) await receiveShare(charge.id, person.id, opts);
  return entry.pending.length;
}

/** Nomes já usados em divisões, para sugerir ao digitar. */
export function knownPeople() {
  const names = new Set();
  state.subscriptions.forEach((s) => (s.split || []).forEach((p) => names.add(p.name)));
  return [...names].sort((a, b) => a.localeCompare(b));
}

/** Pula a cobrança atual sem gerar despesa (ex.: mês gratuito). */
export async function skipSubscriptionCycle(id) {
  const sub = state.subscriptions.find((s) => s.id === id);
  if (!sub) return;
  const updated = { ...sub, nextDate: nextCycleDate(sub) };
  await db.put('subscriptions', updated);
  state.subscriptions = state.subscriptions.map((s) => (s.id === id ? updated : s));
  emit();
}

/** Lança automaticamente as cobranças vencidas das assinaturas com "lançamento automático". */
export async function processSubscriptions() {
  const today = todayISO();
  let posted = 0;
  for (const sub of [...state.subscriptions]) {
    if (!sub.active || !sub.autoPost) continue;
    let guard = 0;
    let current = state.subscriptions.find((s) => s.id === sub.id);
    while (current && current.nextDate <= today && guard < 120) {
      await paySubscription(current.id, { silent: true });
      current = state.subscriptions.find((s) => s.id === sub.id);
      posted++;
      guard++;
    }
  }
  if (posted) emit();
  return posted;
}

/* ---------- Cálculos ---------- */
/** Efeito de um registro no saldo da conta: receita soma, despesa subtrai. */
export function cashEffect(t) {
  switch (t.type) {
    case 'income': return t.amount;
    case 'expense': return -t.amount;
    case 'transfer': return t.direction === 'in' ? -t.amount : t.amount;
    default: return 0;
  }
}
const isFlow = (t) => t.type === 'income' || t.type === 'expense';

export function currentBalance() {
  const today = todayISO();
  return state.transactions.reduce((acc, t) => (cashDate(t) <= today ? acc + cashEffect(t) : acc), state.settings.initialBalance || 0);
}

/* ---------- Separação: o que é seu × o que é de outras pessoas ---------- */

/** Parte das outras pessoas numa cobrança dividida (0 se não for dividida). */
export const othersPart = (t) => (t.split?.people || []).reduce((a, p) => a + p.amount, 0);

/** Quanto de um lançamento é realmente seu. Reembolsos não são seus: só devolvem a parte de outra pessoa. */
export function myPart(t) {
  if (t.reimbursement) return 0;
  if (t.type === 'expense') return Math.max(0, t.amount - othersPart(t));
  return t.amount;
}

/**
 * Resumo do mês considerando só o que é seu:
 * - despesas divididas entram apenas com a sua parte;
 * - reembolsos de quem divide com você não contam como receita.
 */
export function monthTotals(key) {
  let income = 0;
  let expense = 0;
  for (const t of state.transactions) {
    if (monthKey(t.date) !== key || !isFlow(t) || t.reimbursement) continue;
    if (t.type === 'income') income += t.amount;
    else expense += myPart(t);
  }
  return { income, expense, net: income - expense };
}

/** Valores de outras pessoas pagos por você no mês (assinaturas divididas): total e quanto ainda falta receber. */
export function othersInMonth(key) {
  let total = 0;
  let pending = 0;
  for (const t of state.transactions) {
    if (monthKey(t.date) !== key || !t.split) continue;
    for (const p of t.split.people) {
      total += p.amount;
      if (!p.receivedAt) pending += p.amount;
    }
  }
  return { total, pending };
}

export function expensesByCategory(key) {
  const map = new Map();
  for (const t of state.transactions) {
    if (monthKey(t.date) !== key || t.type !== 'expense') continue;
    const mine = myPart(t);
    if (mine > 0) map.set(t.categoryId, (map.get(t.categoryId) || 0) + mine);
  }
  return [...map.entries()]
    .map(([categoryId, total]) => ({ category: catById(categoryId), total }))
    .sort((a, b) => b.total - a.total);
}

export function monthlyHistory(endKey, months = 6) {
  const out = [];
  for (let i = months - 1; i >= 0; i--) {
    const key = shiftMonthKey(endKey, -i);
    out.push({ key, ...monthTotals(key) });
  }
  return out;
}

export const activeSubscriptions = () => state.subscriptions.filter((s) => s.active);

/** Custo mensal equivalente (anuais divididas por 12). */
export const subscriptionsMonthlyEquivalent = ({ mine = false } = {}) =>
  activeSubscriptions().reduce((acc, s) => {
    const v = mine ? myShare(s) : s.amount;
    return acc + (s.cycle === 'yearly' ? Math.round(v / 12) : v);
  }, 0);

export const subscriptionsYearlyTotal = ({ mine = false } = {}) =>
  activeSubscriptions().reduce((acc, s) => {
    const v = mine ? myShare(s) : s.amount;
    return acc + (s.cycle === 'yearly' ? v : v * 12);
  }, 0);

/** Valor efetivamente cobrado no mês informado (mensais + anuais que renovam nesse mês). */
export function subscriptionsChargedInMonth(key = currentMonthKey()) {
  const month = key.slice(5, 7);
  return activeSubscriptions()
    .filter((s) => s.cycle === 'monthly' || s.nextDate.slice(5, 7) === month)
    .reduce((acc, s) => acc + s.amount, 0);
}

export const upcomingSubscriptions = () =>
  activeSubscriptions().slice().sort((a, b) => a.nextDate.localeCompare(b.nextDate));

/* ---------- Backup ---------- */
export function snapshot() {
  return {
    transactions: state.transactions,
    subscriptions: state.subscriptions,
    categories: state.categories,
    methods: state.methods,
    cards: state.cards,
    settings: state.settings
  };
}

export async function replaceAll(data) {
  const next = {
    transactions: Array.isArray(data.transactions) ? data.transactions : [],
    subscriptions: Array.isArray(data.subscriptions) ? data.subscriptions : [],
    categories: Array.isArray(data.categories) && data.categories.length ? data.categories : DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    methods: Array.isArray(data.methods) && data.methods.length ? data.methods : [...DEFAULT_METHODS],
    cards: Array.isArray(data.cards) ? data.cards : DEFAULT_CARDS.map((c) => ({ ...c })),
    settings: { ...DEFAULT_SETTINGS, ...(data.settings || {}) }
  };
  await db.replaceAll({
    transactions: next.transactions,
    subscriptions: next.subscriptions,
    meta: [
      { key: 'categories', value: next.categories },
      { key: 'methods', value: next.methods },
      { key: 'cards', value: next.cards },
      { key: 'settings', value: next.settings }
    ]
  });
  Object.assign(state, next);
  await migrateLogos();
  await migrateInstallmentDates();
  emit();
}

export async function appendRecords({ transactions = [], subscriptions = [] }) {
  if (transactions.length) await db.putMany('transactions', transactions);
  if (subscriptions.length) await db.putMany('subscriptions', subscriptions);
  state.transactions = [...state.transactions, ...transactions];
  state.subscriptions = [...state.subscriptions, ...subscriptions];
  emit();
}

export async function wipeAll() {
  await db.clearAll();
  state.transactions = [];
  state.subscriptions = [];
  state.categories = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  state.methods = [...DEFAULT_METHODS];
  state.cards = DEFAULT_CARDS.map((c) => ({ ...c }));
  state.settings = { ...DEFAULT_SETTINGS };
  await Promise.all([saveMeta('categories'), saveMeta('methods'), saveMeta('cards'), saveMeta('settings')]);
  emit();
}
