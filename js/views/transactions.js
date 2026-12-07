/* Lista de lançamentos com filtros por período, tipo, categoria, forma de pagamento e busca. */
import { state, catById, subLogo, cashEffect, myPart, othersPart, undoShare, cardForMethod, invoiceFor } from '../store.js';
import {
  fmt, escapeHTML, todayISO, addMonths, dateBR, currentMonthKey, shiftMonthKey, monthLabel, monthKey, dayLabel, normalize
} from '../utils.js';
import { openTransactionForm } from '../forms.js';
import { emptyState, avatar, catAvatar, toast } from '../ui.js';
import { icon } from '../icons.js';

const filters = {
  period: 'month', // month | 30d | year | all | custom
  month: currentMonthKey(),
  from: addMonths(todayISO(), -1),
  to: todayISO(),
  type: 'all',
  categoryId: 'all',
  method: 'all',
  q: '',
  open: false
};

function inPeriod(date) {
  switch (filters.period) {
    case 'month': return monthKey(date) === filters.month;
    case '30d': {
      const today = todayISO();
      const start = addMonths(today, -1);
      return date >= start && date <= today;
    }
    case 'year': return date.slice(0, 4) === filters.month.slice(0, 4);
    case 'custom': return (!filters.from || date >= filters.from) && (!filters.to || date <= filters.to);
    default: return true;
  }
}

function filtered() {
  const q = normalize(filters.q);
  return state.transactions.filter((t) =>
    !t.boxId
    && inPeriod(t.date)
    && (filters.type === 'all' || (t.type === filters.type && !(filters.type === 'income' && t.reimbursement)))
    && (filters.categoryId === 'all' || t.categoryId === filters.categoryId)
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
      ${filters.period === 'custom' ? `
        <div class="grid-2">
          <label class="field"><span class="field-label">De</span><input class="input" type="date" data-filter="from" value="${filters.from}"></label>
          <label class="field"><span class="field-label">Até</span><input class="input" type="date" data-filter="to" value="${filters.to}"></label>
        </div>` : ''}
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

export function render(view) {
  const items = filtered();
  // Só o que é seu: reembolsos não são receita e despesas divididas entram com a sua parte.
  const income = items.filter((t) => t.type === 'income' && !t.reimbursement).reduce((a, t) => a + t.amount, 0);
  const expense = items.filter((t) => t.type === 'expense').reduce((a, t) => a + myPart(t), 0);
  const othersTotal = items.reduce((a, t) => a + othersPart(t), 0);
  const othersPending = items.reduce((a, t) => a + (t.split?.people || []).filter((p) => !p.receivedAt).reduce((x, p) => x + p.amount, 0), 0);
  const n = activeFilterCount();
  const periodLabel = filters.period === 'month' ? monthLabel(filters.month)
    : filters.period === 'year' ? `Ano de ${filters.month.slice(0, 4)}` : '';

  view.innerHTML = `
    <div class="toolbar">
      <label class="search-field">${icon('search', 18)}
        <input class="search-input" type="search" placeholder="Buscar" value="${escapeHTML(filters.q)}" data-search enterkeyhint="search" aria-label="Buscar descrição ou categoria">
      </label>
      <button type="button" class="icon-btn${n || filters.open ? ' active' : ''}" data-toggle-filters aria-expanded="${filters.open}" aria-label="Filtros">${icon('filter', 18)}${n ? `<span class="badge-count">${n}</span>` : ''}</button>
    </div>

    <div class="segmented scroll" role="tablist" aria-label="Período">
      ${[['month', 'Mês'], ['30d', '30 dias'], ['year', 'Ano'], ['all', 'Tudo'], ['custom', 'Período']].map(([v, l]) =>
        `<button type="button" class="seg${filters.period === v ? ' active' : ''}" data-period="${v}">${l}</button>`).join('')}
    </div>

    ${periodLabel ? `
      <div class="period">
        <span class="period-label">${periodLabel}</span>
        <button type="button" class="period-btn" data-shift="-1" aria-label="Anterior">${icon('chevronLeft', 18)}</button>
        <button type="button" class="period-btn" data-shift="1" aria-label="Próximo">${icon('chevronRight', 18)}</button>
      </div>` : ''}

    ${filtersHTML()}

    <section class="panel metrics">
      <div class="metric"><span class="label"><i class="sem-dot pos"></i>Entradas</span><strong class="num">${fmt(income)}</strong></div>
      <div class="metric"><span class="label"><i class="sem-dot neg"></i>Saídas</span><strong class="num">${fmt(expense)}</strong></div>
      <div class="metric span"><div class="metric-row"><span class="label">Saldo do período · ${items.length} ${items.length === 1 ? 'item' : 'itens'}</span><strong class="num ${income - expense < 0 ? 'neg' : income - expense > 0 ? 'pos' : ''}">${income - expense > 0 ? '+' : ''}${fmt(income - expense)}</strong></div>${othersTotal ? `<span class="meta num others-note">${icon('users', 14)}Fora dos seus gastos: ${fmt(othersTotal)} de outras pessoas nas assinaturas divididas${othersPending ? ` · ${fmt(othersPending)} a receber` : ' · tudo recebido'}</span>` : ''}</div>
    </section>

    <div id="tx-list" class="days">${listHTML(items)}</div>`;

  const rerender = () => render(view);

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
      filters.period = period.dataset.period;
      if (filters.period === 'custom') filters.open = true;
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
