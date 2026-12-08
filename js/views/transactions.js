/* Lista de lançamentos com filtros por período, tipo, categoria, forma de pagamento e busca. */
import { state, catById, subLogo, cashEffect, myPart, othersPart, undoShare, cardForMethod, invoiceFor, cardInvoices, invoiceStatus } from '../store.js';
import {
  fmt, escapeHTML, todayISO, addMonths, dateBR, currentMonthKey, shiftMonthKey, monthLabel, monthKey, dayLabel, normalize
} from '../utils.js';
import { openTransactionForm } from '../forms.js';
import { emptyState, avatar, catAvatar, toast } from '../ui.js';
import { icon } from '../icons.js';

let chipsScroll = 0; // posição horizontal da faixa de categorias, mantida entre redesenhos

const filters = {
  period: 'month', // month | invoice | year | all | custom
  cardId: null,
  invoiceDue: null,
  month: currentMonthKey(),
  from: addMonths(todayISO(), -1),
  to: todayISO(),
  type: 'all',
  categoryId: 'all',
  method: 'all',
  q: '',
  open: false
};

/* ---------- Fatura selecionada ---------- */
function currentCard() {
  return state.cards.find((c) => c.id === filters.cardId) || state.cards[0] || null;
}
function invoiceContext() {
  const card = currentCard();
  if (!card) return null;
  const invoices = cardInvoices(card);
  const today = todayISO();
  const openDue = invoiceFor(card, today).dueDate;
  const defaultDue = (invoices.find((i) => invoiceStatus(i, today) === 'closed') || invoices.find((i) => i.dueDate === openDue)).dueDate;
  if (!filters.invoiceDue || !invoices.some((i) => i.dueDate === filters.invoiceDue)) filters.invoiceDue = defaultDue;
  const idx = invoices.findIndex((i) => i.dueDate === filters.invoiceDue);
  return { card, invoices, idx, inv: invoices[idx], defaultDue, today };
}

function inPeriod(t) {
  const date = t.date;
  switch (filters.period) {
    case 'month': return monthKey(date) === filters.month;
    case 'invoice': {
      const card = currentCard();
      return Boolean(card) && t.method === card.method && invoiceFor(card, date).dueDate === filters.invoiceDue;
    }
    case 'year': return date.slice(0, 4) === filters.month.slice(0, 4);
    case 'custom': return (!filters.from || date >= filters.from) && (!filters.to || date <= filters.to);
    default: return true;
  }
}

function filtered({ ignoreCategory = false } = {}) {
  const q = normalize(filters.q);
  return state.transactions.filter((t) =>
    !t.boxId
    && inPeriod(t)
    && (filters.type === 'all' || (t.type === filters.type && !(filters.type === 'income' && t.reimbursement)))
    && (ignoreCategory || filters.categoryId === 'all' || (filters.categoryId === 'none' ? !state.categories.some((c) => c.id === t.categoryId) : t.categoryId === filters.categoryId))
    && (filters.method === 'all' || t.method === filters.method)
    && (!q || normalize(t.description).includes(q) || normalize(catById(t.categoryId).name).includes(q))
  ).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

const activeFilterCount = () =>
  ['type', 'categoryId', 'method'].filter((k) => filters[k] !== 'all').length;

function option(value, label, selected) {
  return `<option value="${escapeHTML(value)}"${value === selected ? ' selected' : ''}>${escapeHTML(label)}</option>`;
}

function filtersHTML() {
  const cats = state.categories.slice().sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  return `
    <div class="panel filters${filters.open ? ' open' : ''}">
      <div class="grid-2">
        <label class="field"><span class="field-label">Tipo</span>
          <select class="input" data-filter="type">
            ${option('all', 'Todos', filters.type)}${option('expense', 'Despesas', filters.type)}${option('income', 'Receitas', filters.type)}
          </select>
        </label>
        <label class="field"><span class="field-label">Pagamento</span>
          <select class="input" data-filter="method">
            ${option('all', 'Todas', filters.method)}${state.methods.map((m) => option(m, m, filters.method)).join('')}
          </select>
        </label>
      </div>
      <label class="field"><span class="field-label">Categoria</span>
        <select class="input" data-filter="categoryId">
          ${option('all', 'Todas', filters.categoryId)}
          ${cats.map((c) => option(c.id, `${c.name} (${c.kind === 'income' ? 'receita' : 'despesa'})`, filters.categoryId)).join('')}
        </select>
      </label>

      ${activeFilterCount() ? '<button type="button" class="btn ghost block" data-clear>Limpar filtros</button>' : ''}
    </div>`;
}

function listHTML(items) {
  if (!items.length) {
    return state.transactions.length
      ? emptyState({ icon: 'search', title: 'Nada encontrado', text: 'Nenhum lançamento corresponde ao período ou aos filtros escolhidos.' })
      : emptyState({ icon: 'receipt', title: 'Nenhum lançamento ainda', text: 'Registre entradas e saídas em poucos toques. Compras parceladas viram parcelas mensais automaticamente.', action: 'add-tx', actionLabel: 'Novo lançamento' });
  }
  const groups = new Map();
  for (const t of items) {
    if (!groups.has(t.date)) groups.set(t.date, []);
    groups.get(t.date).push(t);
  }
  const today = todayISO();
  return [...groups.entries()].map(([date, list]) => {
    // Saldo do dia considerando só o que é seu (partes de outras pessoas ficam de fora).
    const dayNet = list.reduce((a, t) => a + (t.reimbursement ? 0 : t.type === 'income' ? t.amount : t.type === 'expense' ? -myPart(t) : cashEffect(t)), 0);
    return `
      <section class="day">
        <header class="day-head"><span>${date === today ? 'Hoje' : dayLabel(date)}</span><span class="num ${dayNet > 0 ? 'pos' : ''}">${dayNet > 0 ? '+' : ''}${fmt(dayNet)}</span></header>
        <ul class="panel rows">
          ${list.map((t) => {
            const c = catById(t.categoryId);
            const title = t.description || c.name;
            const card = cardForMethod(t.method);
            const others = othersPart(t);
            const splitInfo = t.split?.people?.length
              ? `sua parte de ${fmt(t.amount)} · ${t.split.people.filter((p) => p.receivedAt).length}/${t.split.people.length} pagaram`
              : '';
            const meta = t.reimbursement
              ? [`Reembolso de ${t.reimbursement.name || 'outra pessoa'}`]
              : [c.name !== title ? c.name : '', card ? `${card.name} · fatura ${dateBR(invoiceFor(card, t.date).dueDate).slice(0, 5)}` : t.method, t.installment ? `${t.installment.n}/${t.installment.total}` : '', t.subscriptionId ? (splitInfo || 'Assinatura') : ''];
            const metaText = meta.filter(Boolean).join(' · ');
            const future = t.date > today;
            return `<li class="row tappable${future ? ' future' : ''}" data-tx="${escapeHTML(t.id)}">
              ${t.subscriptionId ? avatar(title, c.color, '', subLogo(t.subscriptionId)) : catAvatar(c)}
              <div class="row-main"><span class="row-title">${escapeHTML(title)}</span><span class="row-sub">${escapeHTML(metaText)}${future ? ' · Agendado' : ''}</span></div>
              ${t.reimbursement
                ? `<span class="num amount muted-amount">+${fmt(t.amount)}</span>`
                : `<span class="num amount ${t.type === 'income' ? 'pos' : ''}">${t.type === 'income' ? '+' : '−'}${fmt(t.type === 'expense' && others ? myPart(t) : t.amount)}</span>`}
            </li>`;
          }).join('')}
        </ul>
      </section>`;
  }).join('');
}

/** Gastos por categoria do período (sua parte), com chips que filtram a lista. */
function categoryBreakdownHTML(baseItems) {
  const map = new Map();
  for (const t of baseItems) {
    if (t.type !== 'expense') continue;
    const v = myPart(t);
    if (v > 0) map.set(t.categoryId, (map.get(t.categoryId) || 0) + v);
  }
  const rows = [...map.entries()].map(([id, total]) => { const cat = catById(id); return { cat, id: cat.id ?? 'none', total }; }).sort((a, b) => b.total - a.total);
  if (!rows.length) return '';
  const sum = rows.reduce((a, r) => a + r.total, 0);
  const active = filters.categoryId;
  return `
    <section class="panel cat-breakdown">
      <div class="cat-head">
        <span class="label">Gastos por categoria</span>
        ${active !== 'all' ? '<button type="button" class="section-link" data-cat-filter="all">Ver todas</button>' : `<span class="meta num">${fmt(sum)}</span>`}
      </div>
      <div class="stack-bar" role="img" aria-label="Distribuição dos gastos por categoria">
        ${rows.map((r) => `<span style="flex:${r.total};--c:${escapeHTML(r.cat.color)}" class="${active !== 'all' && active !== r.id ? 'dim' : ''}"></span>`).join('')}
      </div>
      <div class="cat-chips" role="group" aria-label="Filtrar por categoria">
        ${rows.map((r) => `
          <button type="button" class="cat-chip${active === r.id ? ' active' : ''}${active !== 'all' && active !== r.id ? ' dim' : ''}" data-cat-filter="${escapeHTML(r.id)}" style="--c:${escapeHTML(r.cat.color)}" aria-pressed="${active === r.id}">
            ${catAvatar(r.cat, 'sm')}
            <span class="cat-chip-text"><span class="cat-chip-name">${escapeHTML(r.cat.name)}</span><span class="cat-chip-val num">${fmt(r.total)} · ${((r.total / sum) * 100).toFixed(0)}%</span></span>
          </button>`).join('')}
      </div>
    </section>`;
}

/** Cabeçalho do período: navegação de mês/ano, fatura ou intervalo de datas. */
function periodHeaderHTML(ctx) {
  if (filters.period === 'month' || filters.period === 'year') {
    const label = filters.period === 'month' ? monthLabel(filters.month) : `Ano de ${filters.month.slice(0, 4)}`;
    return `
      <div class="period">
        <span class="period-label">${label}</span>
        <button type="button" class="period-btn" data-shift="-1" aria-label="Anterior">${icon('chevronLeft', 18)}</button>
        <button type="button" class="period-btn" data-shift="1" aria-label="Próximo">${icon('chevronRight', 18)}</button>
      </div>`;
  }
  if (filters.period === 'custom') {
    return `
      <div class="date-range">
        <label class="field"><span class="field-label">De</span><input class="input" type="date" data-filter="from" value="${filters.from}"></label>
        <label class="field"><span class="field-label">Até</span><input class="input" type="date" data-filter="to" value="${filters.to}"></label>
      </div>`;
  }
  if (filters.period === 'invoice') {
    if (!ctx) {
      return `<div class="panel">${emptyState({ icon: 'card', title: 'Nenhum cartão cadastrado', text: 'Cadastre seu cartão em Ajustes → Cartões de crédito para ver os gastos por fatura.' })}</div>`;
    }
    const { card, invoices, idx, inv, today } = ctx;
    const status = invoiceStatus(inv, today);
    const pill = status === 'open' ? '<span class="pill accent">Aberta</span>' : status === 'closed' ? '<span class="pill warn">Fechada</span>' : '<span class="pill ok">Paga</span>';
    return `
      ${state.cards.length > 1 ? `<div class="segmented">${state.cards.map((c) =>
        `<button type="button" class="seg${c.id === card.id ? ' active' : ''}" data-card="${escapeHTML(c.id)}">${escapeHTML(c.name)}</button>`).join('')}</div>` : ''}
      <div class="period">
        <span class="period-label">Fatura de ${monthLabel(monthKey(inv.dueDate)).toLowerCase()}</span>
        <button type="button" class="period-btn" data-inv="-1" ${idx <= 0 ? 'disabled' : ''} aria-label="Fatura anterior">${icon('chevronLeft', 18)}</button>
        <button type="button" class="period-btn" data-inv="1" ${idx >= invoices.length - 1 ? 'disabled' : ''} aria-label="Próxima fatura">${icon('chevronRight', 18)}</button>
      </div>
      <div class="invoice-meta">${pill}<span class="meta num">${escapeHTML(card.name)} · fecha ${dateBR(inv.closeDate).slice(0, 5)} · vence ${dateBR(inv.dueDate).slice(0, 5)}</span>${inv.dueDate !== ctx.defaultDue ? '<button type="button" class="chip-link" data-inv="current">Atual</button>' : ''}</div>`;
  }
  return '';
}

export function render(view) {
  const ctx = filters.period === 'invoice' ? invoiceContext() : null;
  const items = filtered();
  const baseItems = filters.categoryId === 'all' ? items : filtered({ ignoreCategory: true });
  // Só o que é seu: reembolsos não são receita e despesas divididas entram com a sua parte.
  const income = items.filter((t) => t.type === 'income' && !t.reimbursement).reduce((a, t) => a + t.amount, 0);
  const expense = items.filter((t) => t.type === 'expense').reduce((a, t) => a + myPart(t), 0);
  const othersTotal = items.reduce((a, t) => a + othersPart(t), 0);
  const othersPending = items.reduce((a, t) => a + (t.split?.people || []).filter((p) => !p.receivedAt).reduce((x, p) => x + p.amount, 0), 0);
  const n = activeFilterCount();

  view.innerHTML = `
    <div class="toolbar">
      <label class="search-field">${icon('search', 18)}
        <input class="search-input" type="search" placeholder="Buscar" value="${escapeHTML(filters.q)}" data-search enterkeyhint="search" aria-label="Buscar descrição ou categoria">
      </label>
      <button type="button" class="icon-btn${n || filters.open ? ' active' : ''}" data-toggle-filters aria-expanded="${filters.open}" aria-label="Filtros">${icon('filter', 18)}${n ? `<span class="badge-count">${n}</span>` : ''}</button>
    </div>

    <div class="segmented scroll" role="tablist" aria-label="Período">
      ${[['month', 'Mês'], ['invoice', 'Fatura'], ['year', 'Ano'], ['all', 'Tudo'], ['custom', 'Período']].map(([v, l]) =>
        `<button type="button" class="seg${filters.period === v ? ' active' : ''}" data-period="${v}">${l}</button>`).join('')}
    </div>

    ${periodHeaderHTML(ctx)}

    ${filtersHTML()}

    ${filters.period === 'invoice' && ctx ? `
    <section class="panel metrics">
      <div class="metric"><span class="label">Total da fatura</span><strong class="num">${fmt(items.reduce((a, t) => a + (t.type === 'income' ? -t.amount : t.amount), 0))}</strong></div>
      <div class="metric"><span class="label">Sua parte</span><strong class="num">${fmt(expense)}</strong></div>
      <div class="metric span"><div class="metric-row"><span class="label">${items.length} ${items.length === 1 ? 'compra' : 'compras'}${othersTotal ? ` · ${fmt(othersTotal)} de outras pessoas` : ''}</span><a class="section-link" href="#/cartao">Ver fatura${icon('chevronRight', 16)}</a></div></div>
    </section>` : `
    <section class="panel metrics">
      <div class="metric"><span class="label"><i class="sem-dot pos"></i>Entradas</span><strong class="num">${fmt(income)}</strong></div>
      <div class="metric"><span class="label"><i class="sem-dot neg"></i>Saídas</span><strong class="num">${fmt(expense)}</strong></div>
      <div class="metric span"><div class="metric-row"><span class="label">Saldo do período · ${items.length} ${items.length === 1 ? 'item' : 'itens'}</span><strong class="num ${income - expense < 0 ? 'neg' : income - expense > 0 ? 'pos' : ''}">${income - expense > 0 ? '+' : ''}${fmt(income - expense)}</strong></div>${othersTotal ? `<span class="meta num others-note">${icon('users', 14)}Fora dos seus gastos: ${fmt(othersTotal)} de outras pessoas nas assinaturas divididas${othersPending ? ` · ${fmt(othersPending)} a receber` : ' · tudo recebido'}</span>` : ''}</div>
    </section>`}

    ${categoryBreakdownHTML(baseItems)}

    <div id="tx-list" class="days">${listHTML(items)}</div>`;

  const rerender = () => render(view);

  // Restaura a rolagem da faixa de categorias e acompanha as mudanças.
  const chips = view.querySelector('.cat-chips');
  if (chips) {
    chips.scrollLeft = chipsScroll;
    chips.addEventListener('scroll', () => { chipsScroll = chips.scrollLeft; }, { passive: true });
  }

  view.onclick = async (e) => {
    const tx = e.target.closest('[data-tx]');
    if (tx) {
      const t = state.transactions.find((x) => x.id === tx.dataset.tx);
      if (!t) return;
      // Reembolso não se edita como lançamento comum: só dá para desfazer o recebimento.
      if (t.reimbursement) {
        if (confirm(`Desfazer o recebimento de ${t.reimbursement.name || 'outra pessoa'} (${fmt(t.amount)})? A parte volta para "a receber".`)) {
          await undoShare(t.reimbursement.chargeId, t.reimbursement.personId);
          toast('Recebimento desfeito');
        }
        return;
      }
      openTransactionForm(t);
      return;
    }
    const period = e.target.closest('[data-period]');
    if (period) {
      chipsScroll = 0; // período novo: categorias recomeçam do início
      filters.period = period.dataset.period;
      rerender();
      return;
    }
    const catChip = e.target.closest('[data-cat-filter]');
    if (catChip) {
      const id = catChip.dataset.catFilter;
      filters.categoryId = id === 'all' || filters.categoryId === id ? 'all' : id;
      rerender();
      return;
    }
    const cardBtn = e.target.closest('[data-card]');
    if (cardBtn) { filters.cardId = cardBtn.dataset.card; filters.invoiceDue = null; rerender(); return; }
    const inv = e.target.closest('[data-inv]');
    if (inv && !inv.disabled && ctx) {
      if (inv.dataset.inv === 'current') filters.invoiceDue = ctx.defaultDue;
      else filters.invoiceDue = ctx.invoices[Math.max(0, Math.min(ctx.invoices.length - 1, ctx.idx + Number(inv.dataset.inv)))].dueDate;
      rerender();
      return;
    }
    const shift = e.target.closest('[data-shift]');
    if (shift) {
      const step = Number(shift.dataset.shift);
      filters.month = shiftMonthKey(filters.month, filters.period === 'year' ? step * 12 : step);
      rerender();
      return;
    }
    if (e.target.closest('[data-toggle-filters]')) {
      filters.open = !filters.open;
      rerender();
      return;
    }
    if (e.target.closest('[data-clear]')) {
      Object.assign(filters, { type: 'all', categoryId: 'all', method: 'all' });
      rerender();
    }
  };

  view.querySelectorAll('[data-filter]').forEach((el) => {
    el.addEventListener('change', () => {
      filters[el.dataset.filter] = el.value;
      rerender();
    });
  });

  // A busca atualiza só a lista, sem redesenhar o campo (mantém o teclado aberto).
  const search = view.querySelector('[data-search]');
  search.addEventListener('input', () => {
    filters.q = search.value;
    view.querySelector('#tx-list').innerHTML = listHTML(filtered());
  });
}
