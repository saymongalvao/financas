/* Assinaturas: resumo de custos e lista ordenada pela próxima cobrança, com destaque de urgência. */
import {
  state, catById, subscriptionsMonthlyEquivalent, subscriptionsYearlyTotal, subscriptionsChargedInMonth, paySubscription,
  myShare, subLogo, pendingShares, peopleSummary, receiveShare, undoShare, cardForMethod, invoiceFor
} from '../store.js';
import { fmt, escapeHTML, todayISO, daysBetween, relativeDue, dateBR, currentMonthKey, monthShort } from '../utils.js';
import { openSubscriptionForm } from '../forms.js';
import { emptyState, toast, avatar } from '../ui.js';
import { icon } from '../icons.js';

function row(s, today) {
  const c = catById(s.categoryId);
  const days = daysBetween(today, s.nextDate);
  const tone = !s.active ? '' : days < 0 ? 'danger' : days <= 3 ? 'warn' : days <= 7 ? 'soon' : '';
  const showPay = s.active && !s.autoPost && days <= 3;
  return `
    <li class="row tappable sub-row${s.active ? '' : ' paused'}${tone ? ` tone-${tone}` : ''}" data-sub="${escapeHTML(s.id)}">
      ${avatar(s.name, c.color, 'lg', s.logo)}
      <div class="row-main">
        <span class="row-title">${escapeHTML(s.name)}</span>
        <span class="row-sub">${s.cycle === 'yearly' ? 'Anual' : 'Mensal'} · ${escapeHTML(s.method || 'Sem forma')}</span>
        ${s.split?.length ? `<span class="row-sub shared">${icon('users', 14)}Você paga ${fmt(myShare(s))} · com ${s.split.map((p) => escapeHTML(p.name)).join(', ')}</span>` : ''}
        <span class="row-sub num">${s.active ? `<span class="pill ${tone}">${relativeDue(days)}</span> ${dateBR(s.nextDate)}` : '<span class="pill">Pausada</span>'}</span>
      </div>
      <div class="row-end">
        <span class="num amount">${fmt(s.amount)}</span>
        ${s.split?.length ? '<span class="meta">total</span>' : ''}
        ${s.cycle === 'yearly' ? `<span class="meta num">${fmt(Math.round(s.amount / 12))}/mês</span>` : '<span class="meta">/mês</span>'}
        ${showPay ? `<button type="button" class="btn xs primary" data-pay="${escapeHTML(s.id)}">Pagar</button>` : ''}
      </div>
    </li>`;
}

function peopleLink() {
  const people = peopleSummary();
  if (!people.length) return '';
  const total = people.reduce((a, p) => a + p.pendingTotal, 0);
  const owing = people.filter((p) => p.pendingTotal > 0);
  const upcoming = people.reduce((a, p) => a + p.upcomingTotal, 0);
  const nextFrom = people.reduce((m, p) => (p.nextFrom && (!m || p.nextFrom < m) ? p.nextFrom : m), null);
  return `<a class="notice people-link" href="#/pessoas">
    <span class="tile pos-tile">${icon('users', 18)}</span>
    <span class="notice-copy"><strong>Pessoas</strong><small>${owing.length
      ? `${owing.map((p) => escapeHTML(p.name.split(' ')[0])).slice(0, 3).join(', ')}${owing.length > 3 ? ` e mais ${owing.length - 3}` : ''} · ${fmt(total)} para cobrar`
      : upcoming
        ? `${fmt(upcoming)} na fatura aberta · cobrar a partir de ${dateBR(nextFrom).slice(0, 5)}`
        : `${people.length} pessoa${people.length === 1 ? '' : 's'} · todo mundo em dia`}</small></span>
    ${icon('chevronRight', 18)}
  </a>`;
}

function shareRow({ charge, people: ps, pending, pendingAmount, mine, window, status }) {
  const c = catById(charge.categoryId);
  const tag = status === 'upcoming'
    ? `<span class="pill">cobrar ${dateBR(window.from).slice(0, 5)}–${dateBR(window.to).slice(0, 5)}</span>`
    : status === 'overdue' ? '<span class="pill danger">atrasado</span>' : `<span class="pill warn">até ${dateBR(window.to).slice(0, 5)}</span>`;
  const where = window.card ? `Fatura ${dateBR(window.to).slice(0, 5)} · cobrada ${dateBR(charge.date).slice(0, 5)}` : `Cobrada ${dateBR(charge.date).slice(0, 5)}`;
  return `<li class="share-item${status === 'upcoming' ? ' upcoming' : ''}">
    <div class="row">
      ${avatar(charge.description, c.color, '', subLogo(charge.subscriptionId))}
      <div class="row-main">
        <span class="row-title">${escapeHTML(charge.description)}</span>
        <span class="row-sub num">${where} · você ${fmt(mine)}</span>
        <span class="row-sub num">${tag} faltam ${pending.length} de ${ps.length}</span>
      </div>
      <div class="row-end"><span class="num amount ${status === 'upcoming' ? 'muted-amount' : 'pos'}">${fmt(pendingAmount)}</span></div>
    </div>
    <div class="share-people">
      ${ps.map((p) => p.receivedAt
        ? `<button type="button" class="person paid" data-undo="${escapeHTML(charge.id)}|${escapeHTML(p.id)}" aria-label="${escapeHTML(p.name)} já pagou. Toque para desfazer">${icon('check', 14)}${escapeHTML(p.name)} <span class="num">${fmt(p.amount)}</span></button>`
        : `<button type="button" class="person" data-recv="${escapeHTML(charge.id)}|${escapeHTML(p.id)}" aria-label="Marcar que ${escapeHTML(p.name)} pagou">${escapeHTML(p.name)} <span class="num">${fmt(p.amount)}</span></button>`).join('')}
    </div>
  </li>`;
}

function sharesBlock() {
  const now = pendingShares({ include: 'chargeable' });
  const later = pendingShares({ include: 'upcoming' });
  if (!now.length && !later.length) return '';
  return `
    ${now.length ? `
    <section class="section">
      <header class="section-head"><h2>Cobrar agora</h2><a href="#/pessoas" class="section-link">Por pessoa${icon('chevronRight', 16)}</a></header>
      <ul class="panel rows">${now.map(shareRow).join('')}</ul>
      <p class="footnote">Toque no nome quando a pessoa te pagar: o valor entra no saldo e sai dos seus gastos. Toque de novo para desfazer.</p>
    </section>` : ''}
    ${later.length ? `
    <section class="section">
      <header class="section-head"><h2>Na fatura aberta</h2>${now.length ? '' : `<a href="#/pessoas" class="section-link">Por pessoa${icon('chevronRight', 16)}</a>`}</header>
      <ul class="panel rows">${later.map(shareRow).join('')}</ul>
      <p class="footnote">Essas partes entram para cobrança quando a fatura fechar. Se alguém já pagou, toque no nome.</p>
    </section>` : ''}`;
}

export function render(view) {
  const today = todayISO();
  const subs = state.subscriptions.slice().sort((a, b) => (b.active - a.active) || a.nextDate.localeCompare(b.nextDate));
  const active = subs.filter((s) => s.active);
  const paused = subs.filter((s) => !s.active);
  const dueSoon = active.filter((s) => daysBetween(today, s.nextDate) <= 7);
  const hasShared = active.some((s) => s.split?.length);

  if (!subs.length) {
    view.innerHTML = `<div class="panel">${emptyState({
      icon: 'repeat', title: 'Controle o que renova sozinho',
      text: 'Cadastre Netflix, Spotify, iCloud, academia ou qualquer cobrança recorrente. O app avisa quando a renovação estiver perto e pode lançar a despesa automaticamente.',
      action: 'add-sub', actionLabel: 'Adicionar assinatura'
    })}</div>`;
    view.onclick = null;
    return;
  }

  view.innerHTML = `
    <section class="summary">
      <span class="label">${hasShared ? 'Seu custo mensal real' : 'Custo mensal médio'}</span>
      <div class="summary-value num">${fmt(subscriptionsMonthlyEquivalent({ mine: true }))}</div>
      <span class="meta num">${hasShared ? `${fmt(subscriptionsMonthlyEquivalent())} cobrados no cartão · ` : ''}${fmt(subscriptionsYearlyTotal({ mine: true }))} por ano · ${active.length} ativa${active.length === 1 ? '' : 's'}</span>
    </section>

    <section class="panel metrics">
      <div class="metric"><span class="label">Cobranças em ${monthShort(currentMonthKey())}</span><strong class="num">${fmt(subscriptionsChargedInMonth())}</strong></div>
      <div class="metric"><span class="label">Próximos 7 dias</span><strong class="num">${fmt(dueSoon.reduce((a, s) => a + s.amount, 0))}</strong></div>
    </section>

    ${peopleLink()}
    ${sharesBlock()}

    ${active.length ? `
      <section class="section">
        <header class="section-head"><h2>Próximas renovações</h2><span class="section-meta">${active.length}</span></header>
        <ul class="panel rows">${active.map((s) => row(s, today)).join('')}</ul>
      </section>` : ''}

    ${paused.length ? `
      <section class="section">
        <header class="section-head"><h2>Pausadas</h2><span class="section-meta">${paused.length}</span></header>
        <ul class="panel rows">${paused.map((s) => row(s, today)).join('')}</ul>
      </section>` : ''}`;

  view.onclick = async (e) => {
    const recv = e.target.closest('[data-recv]');
    if (recv) {
      const [chargeId, personId] = recv.dataset.recv.split('|');
      await receiveShare(chargeId, personId);
      toast('Pagamento recebido', 'success');
      return;
    }
    const undo = e.target.closest('[data-undo]');
    if (undo) {
      const [chargeId, personId] = undo.dataset.undo.split('|');
      if (confirm('Desfazer? O reembolso será apagado e a pessoa volta para "a receber".')) {
        await undoShare(chargeId, personId);
        toast('Desfeito');
      }
      return;
    }
    const pay = e.target.closest('[data-pay]');
    if (pay) {
      const s = state.subscriptions.find((x) => x.id === pay.dataset.pay);
      if (s && confirm(`Registrar a cobrança de ${s.name} (${fmt(s.amount)})?`)) {
        await paySubscription(s.id);
        toast('Cobrança registrada', 'success');
      }
      return;
    }
    const el = e.target.closest('[data-sub]');
    if (el) {
      const s = state.subscriptions.find((x) => x.id === el.dataset.sub);
      if (s) openSubscriptionForm(s);
    }
  };
}
