/* Faturas do cartão: fatura selecionada (aberta, fechada ou paga), compras e próximas faturas. */
import { state, subLogo, cardInvoices, invoiceFor, invoiceStatus, catById } from '../store.js';
import { fmt, escapeHTML, todayISO, daysBetween, dateBR, monthLabel, monthKey } from '../utils.js';
import { openTransactionForm, openCardForm } from '../forms.js';
import { emptyState, avatar, catAvatar } from '../ui.js';
import { icon } from '../icons.js';

let cardId = null;
let selectedDue = null;

function statusInfo(inv, today) {
  const status = invoiceStatus(inv, today);
  if (status === 'open') {
    const d = daysBetween(today, inv.closeDate);
    return { status, pill: '<span class="pill accent">Aberta</span>', text: `Fecha ${d === 1 ? 'amanhã' : `em ${d} dias`} (${dateBR(inv.closeDate)}) · vence ${dateBR(inv.dueDate)}` };
  }
  if (status === 'closed') {
    const d = daysBetween(today, inv.dueDate);
    return { status, pill: `<span class="pill ${d <= 3 ? 'warn' : 'soon'}">Fechada</span>`, text: `Vence ${d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`} (${dateBR(inv.dueDate)}) · fechou ${dateBR(inv.closeDate)}` };
  }
  return { status, pill: '<span class="pill ok">Paga</span>', text: `Venceu em ${dateBR(inv.dueDate)} · considerada paga` };
}

function itemRow(t) {
  const c = catById(t.categoryId);
  const title = t.description || c.name;
  const meta = [dateBR(t.date).slice(0, 5), c.name !== title ? c.name : '', t.installment ? `${t.installment.n}/${t.installment.total}` : '', t.subscriptionId && c.name !== 'Assinaturas' ? 'Assinatura' : '']
    .filter(Boolean).join(' · ');
  return `<li class="row tappable" data-tx="${escapeHTML(t.id)}">
    ${t.subscriptionId ? avatar(title, c.color, '', subLogo(t.subscriptionId)) : catAvatar(c)}
    <div class="row-main"><span class="row-title">${escapeHTML(title)}</span><span class="row-sub num">${escapeHTML(meta)}</span></div>
    <span class="num amount ${t.type === 'income' ? 'pos' : ''}">${t.type === 'income' ? '−' : ''}${fmt(t.amount)}</span>
  </li>`;
}

export function render(view) {
  if (!state.cards.length) {
    view.innerHTML = `<div class="panel">${emptyState({
      icon: 'card', title: 'Nenhum cartão cadastrado',
      text: 'Cadastre seu cartão com os dias de fechamento e vencimento para acompanhar as faturas.'
    })}<div class="pad-x"><button type="button" class="btn primary block" data-new-card>Cadastrar cartão</button></div></div>`;
    view.onclick = (e) => { if (e.target.closest('[data-new-card]')) openCardForm(); };
    return;
  }
  const card = state.cards.find((c) => c.id === cardId) || state.cards[0];
  cardId = card.id;
  const today = todayISO();
  const invoices = cardInvoices(card);
  const openDue = invoiceFor(card, today).dueDate;
  const pendingClosed = invoices.find((i) => invoiceStatus(i, today) === 'closed');
  const defaultDue = (pendingClosed || invoices.find((i) => i.dueDate === openDue)).dueDate;
  if (!selectedDue || !invoices.some((i) => i.dueDate === selectedDue)) selectedDue = defaultDue;

  const idx = invoices.findIndex((i) => i.dueDate === selectedDue);
  const inv = invoices[idx];
  const info = statusInfo(inv, today);
  const items = inv.items.slice().sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
  const parcelas = items.filter((t) => t.installment && t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const subs = items.filter((t) => t.subscriptionId && t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const avista = Math.max(0, inv.total - parcelas - subs);
  const future = invoices.filter((i) => i.dueDate > openDue && i.total > 0);
  const sharePeople = items.flatMap((t) => (t.split?.people || []));
  const receivable = sharePeople.reduce((a, p) => a + p.amount, 0);
  const receivablePending = sharePeople.filter((p) => !p.receivedAt).reduce((a, p) => a + p.amount, 0);

  view.innerHTML = `
    ${state.cards.length > 1 ? `<div class="segmented">${state.cards.map((c) =>
      `<button type="button" class="seg${c.id === card.id ? ' active' : ''}" data-card="${escapeHTML(c.id)}">${escapeHTML(c.name)}</button>`).join('')}</div>` : ''}

    <div class="period">
      <span class="period-label">Fatura de ${monthLabel(monthKey(inv.dueDate)).toLowerCase()}</span>
      ${inv.dueDate !== defaultDue ? '<button type="button" class="chip-link" data-inv="current">Atual</button>' : ''}
      <button type="button" class="period-btn" data-inv="-1" ${idx <= 0 ? 'disabled' : ''} aria-label="Fatura anterior">${icon('chevronLeft', 18)}</button>
      <button type="button" class="period-btn" data-inv="1" ${idx >= invoices.length - 1 ? 'disabled' : ''} aria-label="Próxima fatura">${icon('chevronRight', 18)}</button>
    </div>

    <section class="summary">
      <span class="label">${info.pill} ${escapeHTML(card.name)}</span>
      <div class="summary-value num">${fmt(inv.total)}</div>
      <span class="meta num">${info.text}</span>
      ${receivable ? `<span class="meta num share-note">Inclui <b>${fmt(receivable)}</b> das partes de outras pessoas${receivablePending ? ` · <b class="pos">${fmt(receivablePending)}</b> ainda a receber · <a href="#/assinaturas" class="inline-link">ver</a>` : ' · tudo recebido'}</span>` : ''}
    </section>

    <section class="panel metrics three">
      <div class="metric"><span class="label">À vista</span><strong class="num">${fmt(avista)}</strong></div>
      <div class="metric"><span class="label">Parcelas</span><strong class="num">${fmt(parcelas)}</strong></div>
      <div class="metric"><span class="label">Assinaturas</span><strong class="num">${fmt(subs)}</strong></div>
    </section>

    <section class="section">
      <header class="section-head"><h2>Compras nesta fatura</h2><span class="section-meta">${items.length}</span></header>
      ${items.length
        ? `<ul class="panel rows">${items.map(itemRow).join('')}</ul>`
        : `<div class="panel">${emptyState({ icon: 'card', title: 'Nenhuma compra nesta fatura', text: `Compras no ${card.name} feitas até ${dateBR(addDayBefore(inv.closeDate))} entram aqui.`, action: 'add-tx', actionLabel: 'Registrar compra', compact: true })}</div>`}
    </section>

    ${future.length ? `
      <section class="section">
        <header class="section-head"><h2>Próximas faturas</h2><span class="section-meta">já comprometido</span></header>
        <ul class="panel rows dense">
          ${future.slice(0, 8).map((f) => `
            <li class="row tappable" data-jump="${f.dueDate}">
              <span class="tile">${icon('calendar', 16)}</span>
              <div class="row-main"><span class="row-title">${monthLabel(monthKey(f.dueDate))}</span><span class="row-sub num">Vence ${dateBR(f.dueDate)} · ${f.items.length} item(ns)</span></div>
              <span class="num amount">${fmt(f.total)}</span>
            </li>`).join('')}
        </ul>
      </section>` : ''}

    <a class="notice" href="#/parcelamentos">
      <span class="tile">${icon('receipt', 18)}</span>
      <span class="notice-copy"><strong>Parcelamentos</strong><small>Veja cada compra parcelada e quanto falta pagar</small></span>
      ${icon('chevronRight', 18)}
    </a>

    <p class="footnote">Fecha dia ${card.closingDay} · vence dia ${card.dueDay} · melhor dia de compra: ${card.closingDay}. <button type="button" class="inline-link" data-edit-card>Editar cartão</button></p>`;

  view.onclick = (e) => {
    const c = e.target.closest('[data-card]');
    if (c) { cardId = c.dataset.card; selectedDue = null; render(view); return; }
    const nav = e.target.closest('[data-inv]');
    if (nav && !nav.disabled) {
      if (nav.dataset.inv === 'current') selectedDue = null;
      else selectedDue = invoices[Math.max(0, Math.min(invoices.length - 1, idx + Number(nav.dataset.inv)))].dueDate;
      render(view);
      return;
    }
    const jump = e.target.closest('[data-jump]');
    if (jump) { selectedDue = jump.dataset.jump; render(view); window.scrollTo(0, 0); return; }
    const tx = e.target.closest('[data-tx]');
    if (tx) {
      const t = state.transactions.find((x) => x.id === tx.dataset.tx);
      if (t) openTransactionForm(t);
      return;
    }
    if (e.target.closest('[data-edit-card]')) openCardForm(card);
  };
}

function addDayBefore(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d - 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

