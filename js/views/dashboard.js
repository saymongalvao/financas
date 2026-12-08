/* Visão geral: saldo, métricas do mês, assinaturas, gastos por categoria e comparativo mensal. */
import {
  state, currentBalance, monthTotals, expensesByCategory, monthlyHistory,
  subscriptionsMonthlyEquivalent, subscriptionsChargedInMonth, upcomingSubscriptions, catById,
  cardSummary, installmentPlans, pendingShares, myShare, othersInMonth
} from '../store.js';
import {
  fmt, fmtShort, escapeHTML, currentMonthKey, shiftMonthKey, monthLabel, monthShort, todayISO, daysBetween, relativeDue, dateBR
} from '../utils.js';
import { openSubscriptionForm } from '../forms.js';
import { emptyState, avatar, catAvatar } from '../ui.js';
import { icon } from '../icons.js';

let month = currentMonthKey();

const pct = (v) => `${v.toFixed(0)}%`;

function backupNotice() {
  const last = state.settings.lastBackup;
  if (!state.transactions.length && !state.subscriptions.length) return '';
  const days = last ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000) : null;
  if (days !== null && days < 7) return '';
  const text = days === null ? 'Nenhum backup feito ainda' : `Último backup há ${days} dias`;
  return `<a class="notice" href="#/ajustes">
    <span class="notice-ico">${icon('shield', 18)}</span>
    <span class="notice-copy"><strong>Proteja seus dados</strong><small>${text} · exporte para o iCloud</small></span>
    ${icon('chevronRight', 18)}
  </a>`;
}

function balanceBlock(totals) {
  const balance = currentBalance();
  const net = totals.net;
  const trend = net === 0 ? '' : `<span class="trend ${net > 0 ? 'up' : 'down'}">${icon(net > 0 ? 'arrowUp' : 'arrowDown', 14)}${fmt(Math.abs(net))}</span>`;
  return `
    <section class="balance">
      <span class="label">Saldo disponível</span>
      <div class="balance-value num${balance < 0 ? ' neg' : ''}">${fmt(balance)}</div>
      <div class="balance-meta">${trend}<span class="meta">${net === 0 ? 'Sem movimentação' : 'resultado'} em ${monthLabel(month).toLowerCase()}</span></div>
    </section>`;
}

function monthSwitch() {
  const isCurrent = month === currentMonthKey();
  return `
    <div class="period">
      <span class="period-label">${monthLabel(month)}</span>
      ${isCurrent ? '' : '<button type="button" class="chip-link" data-month="today">Hoje</button>'}
      <button type="button" class="period-btn" data-month="-1" aria-label="Mês anterior">${icon('chevronLeft', 18)}</button>
      <button type="button" class="period-btn" data-month="1" aria-label="Próximo mês">${icon('chevronRight', 18)}</button>
    </div>`;
}

function metricsBlock(totals) {
  const ratio = totals.income > 0 ? Math.min(100, (totals.expense / totals.income) * 100) : (totals.expense > 0 ? 100 : 0);
  const savings = totals.income > 0 ? (totals.net / totals.income) * 100 : null;
  return `
    <section class="panel metrics">
      <div class="metric">
        <span class="label"><i class="sem-dot pos"></i>Receitas</span>
        <strong class="num">${fmt(totals.income)}</strong>
      </div>
      <div class="metric">
        <span class="label"><i class="sem-dot neg"></i>Despesas</span>
        <strong class="num">${fmt(totals.expense)}</strong>
      </div>
      <div class="metric span">
        <div class="metric-row">
          <span class="label">Resultado do mês</span>
          <strong class="num ${totals.net < 0 ? 'neg' : totals.net > 0 ? 'pos' : ''}">${totals.net > 0 ? '+' : ''}${fmt(totals.net)}</strong>
        </div>
        <div class="meter" role="img" aria-label="Despesas consumiram ${pct(ratio)} das receitas"><span style="width:${ratio.toFixed(1)}%"></span></div>
        ${(() => {
          const o = othersInMonth(month);
          return o.total ? `<a class="meta num others-note" href="#/pessoas">${icon('users', 14)}Fora das despesas: ${fmt(o.total)} de outras pessoas nas assinaturas divididas${o.pending ? ` · ${fmt(o.pending)} a receber` : ''}</a>` : '';
        })()}
        <span class="meta">${totals.income > 0
          ? `Despesas consumiram <b class="num">${pct(ratio)}</b> das receitas${savings !== null && savings > 0 ? ` · taxa de poupança <b class="num">${pct(savings)}</b>` : ''}`
          : 'Registre uma receita para acompanhar quanto do que entra é gasto.'}</span>
      </div>
    </section>`;
}

function cardBlock() {
  const today = todayISO();
  const plans = installmentPlans().filter((p) => p.type === 'expense' && !p.done);
  const remaining = plans.reduce((a, p) => a + p.remaining, 0);
  const parcelRow = `
    <a class="row tappable" href="#/parcelamentos">
      <span class="tile">${icon('receipt', 18)}</span>
      <span class="row-main"><span class="row-title">Parcelamentos</span><span class="row-sub num">${plans.length
        ? `${fmt(remaining)} a pagar em ${plans.length} compra${plans.length === 1 ? '' : 's'}`
        : 'Nenhuma compra parcelada em andamento'}</span></span>
      ${icon('chevronRight', 18)}
    </a>`;

  if (!state.cards.length) {
    return `<section class="section"><header class="section-head"><h2>Cartão e parcelas</h2></header>
      <div class="panel rows">
        <a class="row tappable" href="#/ajustes"><span class="tile">${icon('card', 18)}</span>
          <span class="row-main"><span class="row-title">Cadastrar cartão de crédito</span><span class="row-sub">Informe fechamento e vencimento para acompanhar a fatura</span></span>${icon('chevronRight', 18)}</a>
        ${parcelRow}
      </div></section>`;
  }

  const blocks = state.cards.map((card) => {
    const { open, closed, future } = cardSummary(card);
    const next = future[0];
    const closeIn = daysBetween(today, open.closeDate);
    const left = closed
      ? { label: 'Fatura fechada', value: closed.total, sub: `vence ${(() => { const d = daysBetween(today, closed.dueDate); return d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`; })()}`, tone: daysBetween(today, closed.dueDate) <= 3 ? 'warn' : 'soon' }
      : { label: 'Fatura atual', value: open.total, sub: `fecha ${closeIn === 1 ? 'amanhã' : `em ${closeIn} dias`}`, tone: 'accent' };
    const right = closed
      ? { label: 'Fatura aberta', value: open.total, sub: `vence ${dateBR(open.dueDate).slice(0, 5)}` }
      : { label: 'Próxima fatura', value: next ? next.total : 0, sub: next ? `vence ${dateBR(next.dueDate).slice(0, 5)}` : 'sem lançamentos' };
    return `
      <a class="card-head-row" href="#/cartao">
        <span class="tile">${icon('card', 18)}</span>
        <span class="row-main"><span class="row-title">${escapeHTML(card.name)}</span><span class="row-sub">Fecha dia ${card.closingDay} · vence dia ${card.dueDay}</span></span>
        <span class="section-link">Fatura${icon('chevronRight', 16)}</span>
      </a>
      <div class="kv-row">
        <div><span class="label">${left.label}</span><strong class="num">${fmt(left.value)}</strong><span class="pill ${left.tone}">${left.sub}</span></div>
        <div><span class="label">${right.label}</span><strong class="num">${fmt(right.value)}</strong><span class="meta num">${right.sub}</span></div>
      </div>`;
  }).join('');

  return `<section class="section"><header class="section-head"><h2>Cartão e parcelas</h2></header>
    <div class="panel">${blocks}<div class="rows">${parcelRow}</div></div></section>`;
}

function subscriptionsBlock() {
  const list = upcomingSubscriptions();
  const head = `<header class="section-head"><h2>Assinaturas</h2>${list.length ? `<a href="#/assinaturas" class="section-link">Ver todas${icon('chevronRight', 16)}</a>` : ''}</header>`;
  if (!list.length) {
    return `<section class="section">${head}<div class="panel">${emptyState({
      icon: 'repeat', title: 'Nenhuma assinatura cadastrada',
      text: 'Streaming, iCloud, academia… acompanhe o que renova e quando.',
      action: 'add-sub', actionLabel: 'Adicionar assinatura', compact: true
    })}</div></section>`;
  }
  const today = todayISO();
  return `
    <section class="section">${head}
      <div class="panel">
        <div class="kv-row">
          <div><span class="label">Cobranças em ${monthShort(month)}</span><strong class="num">${fmt(subscriptionsChargedInMonth(month))}</strong></div>
          <div><span class="label">Sua parte por mês</span><strong class="num">${fmt(subscriptionsMonthlyEquivalent({ mine: true }))}</strong></div>
        </div>
        ${(() => {
          const pend = pendingShares({ include: 'chargeable' });
          const later = pendingShares({ include: 'upcoming' });
          if (!pend.length && !later.length) return '';
          if (!pend.length) {
            const amtL = later.reduce((a, x) => a + x.pendingAmount, 0);
            const from = later.reduce((m, x) => (!m || x.window.from < m ? x.window.from : m), null);
            return `<a class="row tappable receivable" href="#/pessoas">
              <span class="tile">${icon('users', 18)}</span>
              <span class="row-main"><span class="row-title">Na fatura aberta</span><span class="row-sub num">cobrar das pessoas a partir de ${dateBR(from).slice(0, 5)}</span></span>
              <span class="num amount muted-amount">${fmt(amtL)}</span>${icon('chevronRight', 18)}
            </a>`;
          }
          const amt = pend.reduce((a, x) => a + x.pendingAmount, 0);
          const ppl = pend.reduce((a, x) => a + x.pending.length, 0);
          const overdue = pend.some((x) => x.status === 'overdue');
          const until = pend.reduce((m, x) => (!m || x.window.to < m ? x.window.to : m), null);
          return `<a class="row tappable receivable" href="#/pessoas">
            <span class="tile pos-tile">${icon('users', 18)}</span>
            <span class="row-main"><span class="row-title">Cobrar agora</span><span class="row-sub num">${ppl} pagamento${ppl === 1 ? '' : 's'} · ${overdue ? 'há atrasados' : `até ${dateBR(until).slice(0, 5)}`}</span></span>
            <span class="num amount pos">${fmt(amt)}</span>${icon('chevronRight', 18)}
          </a>`;
        })()}
        <ul class="rows">
          ${list.slice(0, 4).map((s) => {
            const days = daysBetween(today, s.nextDate);
            const tone = days < 0 ? 'danger' : days <= 3 ? 'warn' : days <= 7 ? 'soon' : '';
            return `<li class="row tappable" data-sub="${escapeHTML(s.id)}">
              ${avatar(s.name, catById(s.categoryId).color, '', s.logo)}
              <div class="row-main"><span class="row-title">${escapeHTML(s.name)}</span><span class="row-sub num">${dateBR(s.nextDate)}${s.split?.length ? ' · dividida' : ''}</span></div>
              <div class="row-end"><span class="num amount">${fmt(s.split?.length ? myShare(s) : s.amount)}</span><span class="pill ${tone}">${relativeDue(days)}</span></div>
            </li>`;
          }).join('')}
        </ul>
      </div>
    </section>`;
}

function categoriesBlock() {
  const rows = expensesByCategory(month);
  const head = '<header class="section-head"><h2>Gastos por categoria</h2></header>';
  if (!rows.length) {
    return `<section class="section">${head}<div class="panel">${emptyState({
      icon: 'pie', title: `Sem despesas em ${monthLabel(month).toLowerCase()}`,
      text: 'Ao registrar gastos, você vê aqui para onde o dinheiro está indo.',
      action: 'add-tx', actionLabel: 'Registrar gasto', compact: true
    })}</div></section>`;
  }
  const total = rows.reduce((a, r) => a + r.total, 0);
  return `
    <section class="section">${head}
      <div class="panel">
        <div class="stack-bar" role="img" aria-label="Distribuição das despesas por categoria">
          ${rows.map((r) => `<span style="flex:${r.total};--c:${escapeHTML(r.category.color)}"></span>`).join('')}
        </div>
        <ul class="rows dense">
          ${rows.map((r) => `
            <li class="row">
              ${catAvatar(r.category, 'sm')}
              <div class="row-main"><span class="row-title">${escapeHTML(r.category.name)}</span></div>
              <div class="row-end inline"><span class="meta num">${pct((r.total / total) * 100)}</span><span class="num amount">${fmt(r.total)}</span></div>
            </li>`).join('')}
        </ul>
      </div>
    </section>`;
}

function historyBlock() {
  const hist = monthlyHistory(month, 6);
  const head = '<header class="section-head"><h2>Comparativo mensal</h2><span class="section-meta">6 meses</span></header>';
  if (hist.every((h) => !h.income && !h.expense)) {
    return `<section class="section">${head}<div class="panel">${emptyState({
      icon: 'bars', title: 'Ainda sem histórico',
      text: 'Receitas e despesas dos últimos 6 meses aparecem aqui lado a lado.',
      compact: true
    })}</div></section>`;
  }
  const max = Math.max(1, ...hist.flatMap((h) => [h.income, h.expense]));
  const prev = hist[hist.length - 2];
  const cur = hist[hist.length - 1];
  let delta = '';
  if (prev.expense > 0) {
    const diff = ((cur.expense - prev.expense) / prev.expense) * 100;
    delta = `<span class="trend ${diff > 0 ? 'down' : 'up'}">${icon(diff > 0 ? 'arrowUp' : 'arrowDown', 14)}${pct(Math.abs(diff))}</span><span class="meta">despesas vs. ${monthShort(prev.key)}</span>`;
  }
  return `
    <section class="section">${head}
      <div class="panel">
        <div class="chart-head">
          <div><span class="label">Despesas em ${monthShort(cur.key)}</span><strong class="num">${fmt(cur.expense)}</strong></div>
          <div class="chart-delta">${delta}</div>
        </div>
        <div class="chart" role="img" aria-label="Receitas e despesas dos últimos 6 meses">
          ${hist.map((h) => `
            <button type="button" class="chart-col${h.key === month ? ' current' : ''}" data-jump="${h.key}" aria-label="${monthLabel(h.key)}: receitas ${fmt(h.income)}, despesas ${fmt(h.expense)}">
              <span class="chart-bars">
                <span class="cbar in" style="height:${((h.income / max) * 100).toFixed(1)}%"></span>
                <span class="cbar out" style="height:${((h.expense / max) * 100).toFixed(1)}%"></span>
              </span>
              <span class="chart-x">${monthShort(h.key)}</span>
            </button>`).join('')}
        </div>
        <div class="legend"><span><i class="sem-dot pos"></i>Receitas</span><span><i class="sem-dot neg"></i>Despesas</span><span class="meta num">máx. ${fmtShort(max)}</span></div>
      </div>
    </section>`;
}

export function render(view) {
  const totals = monthTotals(month);
  view.innerHTML = `
    ${backupNotice()}
    ${balanceBlock(totals)}
    ${monthSwitch()}
    ${metricsBlock(totals)}
    ${cardBlock()}
    ${subscriptionsBlock()}
    ${categoriesBlock()}
    ${historyBlock()}`;

  view.onclick = (e) => {
    const nav = e.target.closest('[data-month]');
    if (nav) {
      month = nav.dataset.month === 'today' ? currentMonthKey() : shiftMonthKey(month, Number(nav.dataset.month));
      render(view);
      return;
    }
    const jump = e.target.closest('[data-jump]');
    if (jump) { month = jump.dataset.jump; render(view); return; }
    const sub = e.target.closest('[data-sub]');
    if (sub) {
      const s = state.subscriptions.find((x) => x.id === sub.dataset.sub);
      if (s) openSubscriptionForm(s);
    }
  };
}
