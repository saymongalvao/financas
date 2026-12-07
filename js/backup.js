/* Exportação/importação de dados em JSON (backup completo) e CSV (planilhas). */
import { state, snapshot, replaceAll, appendRecords, catById, PALETTE, updateSettings } from './store.js';
import { db } from './db.js';
import {
  uid, todayISO, centsToPlain, parseMoney, parseDateFlexible, dateBR, normalize
} from './utils.js';

const APP_ID = 'financas-pwa';
const FORMAT_VERSION = 1;

/* ---------- Salvar/compartilhar arquivo ---------- */

/**
 * No iPhone usa a folha de compartilhamento nativa (permite "Salvar em Arquivos" → iCloud Drive).
 * Em outros navegadores, faz o download comum.
 * Deve ser chamada diretamente a partir de um toque (exigência do Safari).
 */
export async function saveFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const file = new File([blob], filename, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return true;
    } catch (err) {
      if (err && err.name === 'AbortError') return false;
      // Outro erro: tenta o download tradicional abaixo.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return true;
}

const stamp = () => todayISO();

/* ---------- JSON ---------- */
export function buildJSON() {
  return JSON.stringify({
    app: APP_ID,
    version: FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    data: snapshot()
  }, null, 2);
}

export async function exportJSON() {
  const ok = await saveFile(`financas-backup-${stamp()}.json`, buildJSON(), 'application/json');
  if (ok) await updateSettings({ lastBackup: new Date().toISOString() });
  return ok;
}

function validateBackup(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('Arquivo inválido.');
  const data = obj.app === APP_ID ? obj.data : obj;
  if (!data || !Array.isArray(data.transactions) || !Array.isArray(data.subscriptions)) {
    throw new Error('Este JSON não é um backup deste aplicativo.');
  }
  const okTx = data.transactions.every((t) => t && t.id && typeof t.amount === 'number' && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && (t.type === 'transfer' || t.type === 'yield' || t.type === 'income' || t.type === 'expense'));
  const okSubs = data.subscriptions.every((s) => s && s.id && typeof s.amount === 'number' && /^\d{4}-\d{2}-\d{2}$/.test(s.nextDate));
  if (!okTx || !okSubs) throw new Error('O backup contém registros corrompidos.');
  return data;
}

/* ---------- CSV ---------- */
const DELIM = ';';
const BOM = '﻿';

function csvCell(value) {
  const s = String(value ?? '');
  return /[";\n\r,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const csvLine = (cells) => cells.map(csvCell).join(DELIM);

const TX_HEADER = ['tipo', 'data', 'descricao', 'valor', 'categoria', 'forma_pagamento', 'parcela', 'grupo_parcelas'];
const SUB_HEADER = ['nome', 'valor', 'ciclo', 'proxima_cobranca', 'categoria', 'forma_pagamento', 'ativa', 'lancamento_automatico', 'observacoes'];

export function buildTransactionsCSV() {
  const rows = state.transactions.slice().sort((a, b) => a.date.localeCompare(b.date));
  const lines = [csvLine(TX_HEADER)];
  for (const t of rows) {
    lines.push(csvLine([
      t.type === 'income' ? 'receita' : t.type === 'expense' ? 'despesa' : t.type === 'yield' ? 'rendimento caixinha' : (t.direction === 'in' ? 'guardado caixinha' : 'resgate caixinha'),
      dateBR(t.date),
      t.description,
      centsToPlain(t.amount),
      catById(t.categoryId).name,
      t.method,
      t.installment ? `${t.installment.n}/${t.installment.total}` : '',
      t.installment ? t.installment.group : ''
    ]));
  }
  return BOM + lines.join('\r\n');
}

export function buildSubscriptionsCSV() {
  const lines = [csvLine(SUB_HEADER)];
  for (const s of state.subscriptions) {
    lines.push(csvLine([
      s.name, centsToPlain(s.amount), s.cycle === 'yearly' ? 'anual' : 'mensal', dateBR(s.nextDate),
      catById(s.categoryId).name, s.method, s.active ? 'sim' : 'nao', s.autoPost ? 'sim' : 'nao', s.notes || ''
    ]));
  }
  return BOM + lines.join('\r\n');
}

export const exportTransactionsCSV = () => saveFile(`financas-lancamentos-${stamp()}.csv`, buildTransactionsCSV(), 'text/csv');
export const exportSubscriptionsCSV = () => saveFile(`financas-assinaturas-${stamp()}.csv`, buildSubscriptionsCSV(), 'text/csv');

/** Parser CSV com suporte a aspas; detecta automaticamente ";" ou ",". */
export function parseCSV(text) {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] || '';
  const delim = firstLine.split(';').length >= firstLine.split(',').length ? ';' : ',';
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === delim) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

/** Encontra a categoria pelo nome (sem acento/maiúsculas) ou cria uma nova. */
function categoryResolver() {
  const created = [];
  const resolve = (name, kind) => {
    const n = normalize(name);
    if (!n || n === 'sem categoria') return null;
    const all = [...state.categories, ...created];
    const found = all.find((c) => c.kind === kind && normalize(c.name) === n);
    if (found) return found.id;
    const cat = { id: `c-${uid()}`, name: String(name).trim(), kind, color: PALETTE[all.length % PALETTE.length] };
    created.push(cat);
    return cat.id;
  };
  return { resolve, created };
}

function rowsToObjects(rows) {
  const header = rows[0].map((h) => normalize(h).replace(/\s+/g, '_'));
  return rows.slice(1).map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? '').trim()])));
}

const truthy = (v) => ['sim', 's', 'true', '1', 'yes', 'y'].includes(normalize(v));

async function importCSV(text) {
  const rows = parseCSV(text);
  if (rows.length < 2) throw new Error('O CSV está vazio.');
  const objs = rowsToObjects(rows);
  const header = Object.keys(objs[0] || {});
  const { resolve, created } = categoryResolver();
  const createdAt = Date.now();

  if (header.includes('proxima_cobranca')) {
    const subs = [];
    for (const o of objs) {
      const nextDate = parseDateFlexible(o.proxima_cobranca);
      const amount = parseMoney(o.valor);
      if (!o.nome || !nextDate || !amount) continue;
      subs.push({
        id: uid(), name: o.nome, amount,
        cycle: normalize(o.ciclo).startsWith('anu') ? 'yearly' : 'monthly',
        nextDate, anchorDay: Number(nextDate.slice(8, 10)),
        categoryId: resolve(o.categoria || 'Assinaturas', 'expense'),
        method: o.forma_pagamento || '', active: o.ativa ? truthy(o.ativa) : true,
        autoPost: o.lancamento_automatico ? truthy(o.lancamento_automatico) : true,
        notes: o.observacoes || '', createdAt
      });
    }
    await persistCreatedCategories(created);
    await appendRecords({ subscriptions: subs });
    return { kind: 'assinaturas', count: subs.length };
  }

  if (header.includes('valor') && header.includes('data')) {
    const txs = [];
    for (const o of objs) {
      const date = parseDateFlexible(o.data);
      const amount = parseMoney(o.valor);
      if (!date || !amount) continue;
      if (/caixinha/.test(normalize(o.tipo))) continue; // movimentos de caixinha só voltam pelo backup JSON
      const rawValue = String(o.valor).trim();
      const type = o.tipo
        ? (normalize(o.tipo).startsWith('rec') || normalize(o.tipo).startsWith('ent') ? 'income' : 'expense')
        : (rawValue.startsWith('-') ? 'expense' : 'income');
      let installment = null;
      const m = String(o.parcela || '').match(/^(\d+)\s*\/\s*(\d+)$/);
      if (m) installment = { group: o.grupo_parcelas || `imp-${uid()}`, n: Number(m[1]), total: Number(m[2]), totalAmount: amount * Number(m[2]) };
      txs.push({
        id: uid(), type, amount, date, description: o.descricao || '',
        categoryId: resolve(o.categoria || 'Outros', type), method: o.forma_pagamento || '',
        installment, subscriptionId: null, createdAt
      });
    }
    await persistCreatedCategories(created);
    await appendRecords({ transactions: txs });
    return { kind: 'lançamentos', count: txs.length };
  }

  throw new Error('Cabeçalho do CSV não reconhecido. Use um arquivo exportado pelo app.');
}

async function persistCreatedCategories(created) {
  if (!created.length) return;
  state.categories = [...state.categories, ...created];
  await db.put('meta', { key: 'categories', value: state.categories });
}

/** Importa um arquivo escolhido pelo usuário. JSON substitui tudo; CSV acrescenta registros. */
export async function importFile(file) {
  const text = await file.text();
  const isJSON = /\.json$/i.test(file.name) || text.trim().startsWith('{');
  if (isJSON) {
    let obj;
    try { obj = JSON.parse(text); } catch { throw new Error('JSON inválido.'); }
    const data = validateBackup(obj);
    await replaceAll(data);
    return { kind: 'backup', count: data.transactions.length + data.subscriptions.length };
  }
  return importCSV(text);
}
