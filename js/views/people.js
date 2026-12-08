/* Pessoas: quem divide assinaturas com você, quanto paga por mês e quanto deve no total (acumulado). */
import { peopleSummary, receiveShare, receiveAllFrom, subLogo, catById } from '../store.js';
import { fmt, escapeHTML, dateBR } from '../utils.js';
import { emptyState, toast, avatar } from '../ui.js';
import { icon } from '../icons.js';

const openPeople = new Set();
const PERSON_COLORS = ['#8b7cf6', '#3ecf8e', '#5FB8C9', '#E8A35C', '#E57A86', '#D9B44A', '#6FA8DC', '#D98BC6'];
const colorFor = (key) => PERSON_COLORS[[...key].reduce((a, c) => a + c.charCodeAt(0), 0) % PERSON_COLORS.length];

/** Texto da cobrança, pronto para mandar no WhatsApp. */
function chargeMessage(p) {
  const first = p.name.split(' ')[0];
  const lines = p.pending.map(({ charge, person }) => `• ${charge.description} (${dateBR(charge.date).slice(0, 5)}): ${fmt(person.amount)}`);
  const deadline = p.deadline && !p.overdue ? `\nPode me pagar até ${dateBR(p.deadline).slice(0, 5)}?` : '';
  return [`Oi, ${first}! Segue sua parte das assinaturas:`, ...lines, `Total: ${fmt(p.pendingTotal)}${deadline}`].join('\n');
}

/** Selo da situação: cobrar até o vencimento, ou atrasado. */
const dueTag = (item) => (item.status === 'overdue'
  ? '<span class="pill danger">atrasado</span>'
  : `<span class="pill warn">até ${dateBR(item.window.to).slice(0, 5)}</span>`);

async function shareText(text) {
  if (navigator.share) {
    try { await navigator.share({ text }); return 'shared'; } catch (err) { if (err?.name === 'AbortError') return 'aborted'; }
  }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { /* sem permissão */ }
  prompt('Copie a mensagem:', text);
  return 'prompt';
}

function personCard(p) {
  const open = openPeople.has(p.key) || p.pending.length > 0;
  const itemRow = ({ charge, person, ...rest }, tag) => `
                <li>
                  ${avatar(charge.description, catById(charge.categoryId).color, 'sm', subLogo(charge.subscriptionId))}
                  <span class="mini-title stacked">${escapeHTML(charge.description)}<small class="num">cobrada ${dateBR(charge.date).slice(0, 5)}</small></span>
                  ${tag({ charge, person, ...rest })}
                  <span class="num">${fmt(person.amount)}</span>
                  <button type="button" class="icon-btn sm ok-btn" data-recv="${escapeHTML(charge.id)}|${escapeHTML(person.id)}" aria-label="Marcar ${escapeHTML(charge.description)} como pago">${icon('check', 16)}</button>
                </li>`;
  const subsText = p.subs.length ? `${p.subs.length} assinatura${p.subs.length === 1 ? '' : 's'} · ${fmt(p.monthly)}/mês` : 'Sem assinaturas ativas';
  return `
    <section class="panel person-card">
      <button type="button" class="row tappable person-head" data-toggle-person="${escapeHTML(p.key)}" aria-expanded="${open}">
        <span class="avatar lg" style="--c:${colorFor(p.key)}">${escapeHTML(p.name.charAt(0).toUpperCase())}</span>
        <span class="row-main"><span class="row-title">${escapeHTML(p.name)}</span><span class="row-sub num">${subsText}</span></span>
        <span class="row-end">
          ${p.pendingTotal
            ? `<span class="num amount pos">${fmt(p.pendingTotal)}</span>${p.overdue ? '<span class="pill danger">atrasado</span>' : `<span class="pill warn">cobrar até ${dateBR(p.deadline).slice(0, 5)}</span>`}`
            : p.upcomingTotal
              ? `<span class="num amount muted-amount">${fmt(p.upcomingTotal)}</span><span class="pill">a partir de ${dateBR(p.nextFrom).slice(0, 5)}</span>`
              : '<span class="pill ok">Em dia</span>'}
        </span>
      </button>

      ${open ? `
        ${p.subs.length ? `
          <div class="person-block">
            <span class="label">Participa de</span>
            <ul class="mini-rows">
              ${p.subs.map(({ sub, amount }) => `
                <li>
                  ${avatar(sub.name, catById(sub.categoryId).color, 'sm', sub.logo)}
                  <span class="mini-title">${escapeHTML(sub.name)}</span>
                  <span class="num">${fmt(amount)}<small class="unit">/${sub.cycle === 'yearly' ? 'ano' : 'mês'}</small></span>
                </li>`).join('')}
            </ul>
          </div>` : ''}

        ${p.pending.length ? `
          <div class="person-block">
            <span class="label">Cobrar agora</span>
            <ul class="mini-rows">${p.pending.map((it) => itemRow(it, dueTag)).join('')}</ul>
            <div class="person-total"><span>Total a cobrar</span><strong class="num">${fmt(p.pendingTotal)}</strong></div>
          </div>
          <div class="person-actions">
            <button type="button" class="btn sm ghost" data-charge="${escapeHTML(p.key)}">Cobrar ${escapeHTML(p.name.split(' ')[0])}</button>
            <button type="button" class="btn sm primary" data-recv-all="${escapeHTML(p.key)}">Recebi tudo</button>
          </div>` : ''}

        ${p.upcoming.length ? `
          <div class="person-block upcoming-block">
            <span class="label">Na fatura aberta · cobrar a partir de ${dateBR(p.nextFrom).slice(0, 5)}</span>
            <ul class="mini-rows">${p.upcoming.map((it) => itemRow(it, (x) => `<span class="pill">${dateBR(x.window.from).slice(0, 5)}–${dateBR(x.window.to).slice(0, 5)}</span>`)).join('')}</ul>
          </div>` : ''}
        ${p.receivedTotal ? `<p class="footnote person-foot num">Já recebido no total: ${fmt(p.receivedTotal)}</p>` : ''}
      ` : ''}
    </section>`;
}

export function render(view) {
  const people = peopleSummary();
  if (!people.length) {
    view.innerHTML = `<div class="panel">${emptyState({
      icon: 'users', title: 'Ninguém divide assinaturas com você',
      text: 'Ao editar uma assinatura, ligue "Dividir com outras pessoas". Aqui aparece quanto cada pessoa te deve, somando todas as assinaturas e meses em aberto.'
    })}</div>`;
    view.onclick = null;
    return;
  }
  const total = people.reduce((a, p) => a + p.pendingTotal, 0);
  const debtors = people.filter((p) => p.pendingTotal > 0).length;
  const upcomingTotal = people.reduce((a, p) => a + p.upcomingTotal, 0);
  const nextFrom = people.reduce((m, p) => (p.nextFrom && (!m || p.nextFrom < m) ? p.nextFrom : m), null);
  const monthly = people.reduce((a, p) => a + p.monthly, 0);

  view.innerHTML = `
    <section class="summary">
      <span class="label">A cobrar agora</span>
      <div class="summary-value num${total ? ' pos' : ''}">${fmt(total)}</div>
      <span class="meta num">${debtors ? `${debtors} de ${people.length} pessoa${people.length === 1 ? '' : 's'} para cobrar` : 'Ninguém para cobrar agora'}${upcomingTotal ? ` · ${fmt(upcomingTotal)} na fatura aberta, a partir de ${dateBR(nextFrom).slice(0, 5)}` : ''}</span>
    </section>
    <div class="people-list">${people.map(personCard).join('')}</div>
    <p class="footnote">Cada cobrança entra no ciclo da fatura em que caiu: fica para cobrar do fechamento ao vencimento (ex.: 18 a 25) e, se não for paga, continua acumulando como atrasada. Ao marcar como recebido, o valor entra no seu saldo e sai dos seus gastos.</p>`;

  view.onclick = async (e) => {
    const toggle = e.target.closest('[data-toggle-person]');
    if (toggle) {
      const key = toggle.dataset.togglePerson;
      if (openPeople.has(key)) openPeople.delete(key); else openPeople.add(key);
      render(view);
      return;
    }
    const recv = e.target.closest('[data-recv]');
    if (recv) {
      const [chargeId, personId] = recv.dataset.recv.split('|');
      await receiveShare(chargeId, personId);
      toast('Pagamento recebido', 'success');
      return;
    }
    const all = e.target.closest('[data-recv-all]');
    if (all) {
      const p = people.find((x) => x.key === all.dataset.recvAll);
      if (p && confirm(`Marcar ${fmt(p.pendingTotal)} de ${p.name} como recebido?`)) {
        const n = await receiveAllFrom(p.key);
        toast(`${n} pagamento${n === 1 ? '' : 's'} recebido${n === 1 ? '' : 's'}`, 'success');
      }
      return;
    }
    const charge = e.target.closest('[data-charge]');
    if (charge) {
      const p = people.find((x) => x.key === charge.dataset.charge);
      if (!p) return;
      const res = await shareText(chargeMessage(p));
      if (res === 'copied') toast('Mensagem copiada — cole no WhatsApp');
    }
  };
}

