/* Parcelamentos: compras parceladas em andamento, progresso, quanto falta e comprometimento futuro. */
import { state, installmentPlans, installmentCommitment, catById, cardForMethod } from '../store.js';
import { fmt, fmtShort, escapeHTML, dateBR, monthShort, monthKey, monthLabel } from '../utils.js';
import { openTransactionForm } from '../forms.js';
import { emptyState, avatar } from '../ui.js';

let showDone = false;

function planRow(p) {
  const c = catById(p.categoryId);
  const card = cardForMethod(p.method);
  const pct = (p.paidCount / p.total) * 100;
  const nextText = p.next
    ? (card ? `próxima: fatura ${dateBR(p.next.cash).slice(0, 5)}` : `próxima: ${dateBR(p.next.cash).slice(0, 5)}`)
    : `quitada em ${dateBR(p.lastCash)}`;
  return `
    <li class="row tappable plan${p.done ? ' done' : ''}" data-plan="${escapeHTML(p.group)}">
      ${avatar(c.name, c.color, 'lg')}
      <div class="row-main">
        <span class="row-title">${escapeHTML(p.description)}</span>
        <span class="row-sub num">${p.paidCount}/${p.total} pagas · ${escapeHTML(card ? card.name : p.method || '—')}</span>
        <div class="meter thin" aria-hidden="true"><span style="width:${pct.toFixed(1)}%"></span></div>
        <span class="row-sub num">${nextText}</span>
      </div>
      <div class="row-end">
        <span class="num amount">${fmt(p.perInstallment)}<small class="unit">/mês</small></span>
        ${p.done ? '<span class="pill ok">Quitada</span>' : `<span class="meta num">faltam ${fmt(p.remaining)}</span>`}
      </div>
    </li>`;
}

export function render(view) {
  const plans = installmentPlans().filter((p) => p.type === 'expense');
  if (!plans.length) {
    view.innerHTML = `<div class="panel">${emptyState({
      icon: 'receipt', title: 'Nenhuma compra parcelada',
      text: 'Ao lançar uma despesa, escolha o número de parcelas. Para compras que já estão em andamento, informe a parcela atual — por exemplo, 5 de 12.',
      action: 'add-tx', actionLabel: 'Registrar compra parcelada'
    })}</div>`;
    view.onclick = null;
    return;
  }
  const active = plans.filter((p) => !p.done);
  const done = plans.filter((p) => p.done);
  const remaining = active.reduce((a, p) => a + p.remaining, 0);
  const monthly = active.reduce((a, p) => a + p.perInstallment, 0);
  const lastEnd = active.reduce((m, p) => (p.lastCash > m ? p.lastCash : m), '');
  const commit = installmentCommitment(6);
  const max = Math.max(1, ...commit.map((c) => c.total));

  view.innerHTML = `
    <section class="summary">
      <span class="label">Falta pagar</span>
      <div class="summary-value num">${fmt(remaining)}</div>
      <span class="meta">${active.length} compra${active.length === 1 ? '' : 's'} em andamento${lastEnd ? ` · a última termina em ${monthLabel(monthKey(lastEnd)).toLowerCase()}` : ''}</span>
    </section>

    <section class="panel metrics">
      <div class="metric"><span class="label">Parcelas por mês</span><strong class="num">${fmt(monthly)}</strong></div>
      <div class="metric"><span class="label">Compras ativas</span><strong class="num">${active.length}</strong></div>
    </section>

    ${active.length ? `
    <section class="section">
      <header class="section-head"><h2>Comprometido nos próximos meses</h2></header>
      <div class="panel">
        <div class="chart single" role="img" aria-label="Valor das parcelas a pagar em cada um dos próximos 6 meses">
          ${commit.map((c, i) => `
            <div class="chart-col${i === 0 ? ' current' : ''}">
              <span class="chart-val num">${c.total ? fmtShort(c.total) : '—'}</span>
              <span class="chart-bars"><span class="cbar acc" style="height:${((c.total / max) * 100).toFixed(1)}%"></span></span>
              <span class="chart-x">${monthShort(c.key)}</span>
            </div>`).join('')}
        </div>
        <p class="meta pad-note">Pelo mês em que cada parcela sai do saldo (no cartão, o mês de vencimento da fatura).</p>
      </div>
    </section>

    <section class="section">
      <header class="section-head"><h2>Em andamento</h2><span class="section-meta">${active.length}</span></header>
      <ul class="panel rows">${active.map(planRow).join('')}</ul>
    </section>` : ''}

    ${done.length ? `
    <section class="section">
      <header class="section-head"><h2>Quitadas</h2><button type="button" class="section-link" data-toggle-done>${showDone ? 'Ocultar' : `Mostrar (${done.length})`}</button></header>
      ${showDone ? `<ul class="panel rows">${done.map(planRow).join('')}</ul>` : ''}
    </section>` : ''}`;

  view.onclick = (e) => {
    if (e.target.closest('[data-toggle-done]')) { showDone = !showDone; render(view); return; }
    const row = e.target.closest('[data-plan]');
    if (row) {
      const plan = plans.find((p) => p.group === row.dataset.plan);
      const target = plan && (plan.next ? plan.next.t : plan.items[plan.items.length - 1]);
      const tx = target && state.transactions.find((t) => t.id === target.id);
      if (tx) openTransactionForm(tx);
    }
  };
}
