/* Formulários de lançamento e de assinatura (abertos em folha inferior). */
import {
  state, categoriesOf, addTransaction, updateTransaction, deleteTransaction, deleteInstallmentGroup,
  saveSubscription, deleteSubscription, paySubscription, skipSubscriptionCycle, addCategory,
  cardForMethod, invoiceFor, saveCard, deleteCard, lastCharge, knownPeople, catById,
  updateCategory, PALETTE
} from './store.js';
import { openSheet, closeSheet, toast, bindMoney, moneyValue, chipsHTML, bindSingleSelect, avatar, catAvatar, openLogoEditor } from './ui.js';
import { icon, CATEGORY_ICONS } from './icons.js';
import { todayISO, fmt, escapeHTML, addMonths, dateBR } from './utils.js';

/* Lembra a última categoria/forma usada por tipo para reduzir toques. */
const LAST_KEY = 'financas:last-used';
const readLast = () => { try { return JSON.parse(localStorage.getItem(LAST_KEY)) || {}; } catch { return {}; } };
const writeLast = (type, categoryId, method) => {
  const last = readLast();
  last[type] = { categoryId, method };
  try { localStorage.setItem(LAST_KEY, JSON.stringify(last)); } catch { /* armazenamento cheio/indisponível */ }
};

function pickDefaultCategory(kind, preferred) {
  const list = categoriesOf(kind);
  if (preferred && list.some((c) => c.id === preferred)) return preferred;
  return list[0]?.id || null;
}
const pickDefaultMethod = (preferred) => (preferred && state.methods.includes(preferred) ? preferred : state.methods[0] || '');

const newCategoryChip = '<button type="button" class="chip chip-add" data-new-cat>+ Nova</button>';

/* ======================= LANÇAMENTOS ======================= */

/** Formas de pagamento que fazem sentido para o tipo: receita não entra por cartão de crédito. */
const methodsFor = (type) => (type === 'income' ? state.methods.filter((m) => !cardForMethod(m) && !/cart[aã]o/i.test(m)) : state.methods);
function pickMethodFor(type, preferred) {
  const list = methodsFor(type);
  if (preferred && list.includes(preferred)) return preferred;
  return list.includes('Pix') ? 'Pix' : list[0] || '';
}
const COPY = {
  expense: { newTitle: 'Nova despesa', editTitle: 'Editar despesa', desc: 'Descrição', method: 'Forma de pagamento', save: 'Salvar despesa' },
  income: { newTitle: 'Nova receita', editTitle: 'Editar receita', desc: 'Descrição', method: 'Recebido via', save: 'Salvar receita' }
};
export function openTransactionForm(existing = null) {
  const last = readLast();
  const isEdit = Boolean(existing);
  const f = {
    type: existing?.type || 'expense',
    categoryId: existing?.categoryId,
    method: existing?.method,
    installments: 1,
    startAt: 1,
    amountMode: 'total'
  };
  f.categoryId = isEdit ? f.categoryId : pickDefaultCategory(f.type, last[f.type]?.categoryId);
  f.method = isEdit ? f.method : pickMethodFor(f.type, last[f.type]?.method);

  const inst = existing?.installment;
  const html = `
    <div class="sheet-header">
      <button type="button" class="link" data-close>Cancelar</button>
      <strong id="f-title">${isEdit ? COPY[f.type].editTitle : COPY[f.type].newTitle}</strong>
      <button type="button" class="link strong" data-save>Salvar</button>
    </div>
    <form class="sheet-body form" novalidate>
      <div class="segmented" role="tablist">
        <button type="button" class="seg${f.type === 'expense' ? ' active' : ''}" data-seg="type" data-value="expense">Despesa</button>
        <button type="button" class="seg${f.type === 'income' ? ' active' : ''}" data-seg="type" data-value="income">Receita</button>
      </div>

      <input id="f-amount" class="amount-input ${f.type}" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Valor">
      ${inst ? `<p class="hint center">Parcela ${inst.n}/${inst.total} · total da compra ${fmt(inst.totalAmount || 0)}</p>` : ''}

      <input id="f-desc" class="input" type="text" placeholder="${COPY[f.type].desc}" autocomplete="off" enterkeyhint="done" maxlength="80" value="${escapeHTML(existing?.description || '')}">

      <div class="field-label">Categoria</div>
      <div class="chips" id="f-cats"></div>

      <div class="field-label" id="f-method-label">${COPY[f.type].method}</div>
      <div class="chips" id="f-methods"></div>

      <div class="grid-2" id="f-date-row">
        <label class="field">
          <span class="field-label" id="f-date-label">Data</span>
          <input id="f-date" class="input" type="date" value="${existing?.date || todayISO()}" required>
        </label>
        <div class="field" id="f-inst-wrap" ${isEdit || f.type === 'income' ? 'hidden' : ''}>
          <span class="field-label">Parcelas</span>
          <div class="stepper">
            <button type="button" data-step="-1" aria-label="Menos parcelas">−</button>
            <output id="f-inst">1x</output>
            <button type="button" data-step="1" aria-label="Mais parcelas">+</button>
          </div>
        </div>
      </div>
      <div id="f-inst-more" class="inst-more" hidden>
        <div class="field">
          <span class="field-label">O valor digitado é</span>
          <div class="segmented">
            <button type="button" class="seg active" data-seg="amode" data-value="total">Total da compra</button>
            <button type="button" class="seg" data-seg="amode" data-value="each">Valor da parcela</button>
          </div>
        </div>
        <div class="field">
          <span class="field-label">Parcela atual <small class="muted-inline">— para compras que já estão em andamento</small></span>
          <div class="stepper">
            <button type="button" data-cur-step="-1" aria-label="Parcela anterior">−</button>
            <output id="f-cur">1ª de 1</output>
            <button type="button" data-cur-step="1" aria-label="Próxima parcela">+</button>
          </div>
        </div>
      </div>
      <p class="hint pre" id="f-inst-hint"></p>

      <button type="submit" class="btn primary block" id="f-submit">${COPY[f.type].save}</button>
      ${isEdit ? (inst
        ? `<div class="grid-2"><button type="button" class="btn danger" data-del="one">Excluir parcela</button><button type="button" class="btn danger" data-del="all">Excluir todas</button></div>`
        : `<button type="button" class="btn danger block" data-del="one">Excluir ${f.type === 'income' ? 'receita' : 'despesa'}</button>`) : ''}
    </form>`;

  openSheet(html, {
    onMount(sheet) {
      const amount = sheet.querySelector('#f-amount');
      const cats = sheet.querySelector('#f-cats');
      const instWrap = sheet.querySelector('#f-inst-wrap');
      const instOut = sheet.querySelector('#f-inst');
      const instHint = sheet.querySelector('#f-inst-hint');
      const dateInput = sheet.querySelector('#f-date');

      bindMoney(amount, existing?.amount || 0);

      const renderCats = () => {
        cats.innerHTML = chipsHTML(categoriesOf(f.type), f.categoryId, { name: 'cat', colorDot: true }) + newCategoryChip;
      };
      const instMore = sheet.querySelector('#f-inst-more');
      const curOut = sheet.querySelector('#f-cur');
      const dateLabel = sheet.querySelector('#f-date-label');
      const renderInstHint = () => {
        const value = moneyValue(amount);
        const n = f.installments;
        const date = dateInput.value || todayISO();
        const card = f.type === 'expense' ? cardForMethod(f.method) : null;
        const lines = [];
        f.startAt = Math.min(f.startAt, n);
        instMore.hidden = isEdit || n <= 1 || f.type === 'income';
        dateLabel.textContent = f.type === 'income' ? 'Data do recebimento' : n > 1 && !isEdit ? 'Data da compra' : 'Data';
        if (f.type === 'income') {
          instHint.textContent = date > todayISO() ? `Receita agendada: entra no saldo em ${dateBR(date)}.` : '';
          return;
        }
        curOut.textContent = `${f.startAt}ª de ${n}`;
        if (n > 1 && !isEdit) {
          const full = f.amountMode === 'each' ? value * n : value;
          const per = f.amountMode === 'each' ? value : Math.floor(value / n);
          if (value > 0) lines.push(`${n}x de ${fmt(per)} · total ${fmt(full)}`);
          if (f.startAt > 1) {
            lines.push(`Serão lançadas da ${f.startAt}ª à ${n}ª parcela (${n - f.startAt + 1}). As anteriores já estão no seu saldo inicial.`);
            lines.push('Use a data original da compra (a da 1ª parcela).');
          }
          const firstDate = addMonths(date, f.startAt - 1);
          const lastDate = addMonths(date, n - 1);
          lines.push(card
            ? `Faturas: da que vence em ${dateBR(invoiceFor(card, firstDate).dueDate)} até ${dateBR(invoiceFor(card, lastDate).dueDate)}`
            : `De ${dateBR(firstDate)} até ${dateBR(lastDate)}`);
        } else if (card) {
          lines.push(`Entra na fatura ${card.name} que vence em ${dateBR(invoiceFor(card, date).dueDate)}`);
        }
        instHint.textContent = lines.join('\n');
      };
      renderCats();

      const methodsBox = sheet.querySelector('#f-methods');
      const renderMethods = () => {
        if (!methodsFor(f.type).includes(f.method) && !isEdit) f.method = pickMethodFor(f.type, last[f.type]?.method);
        const list = methodsFor(f.type);
        // Na edição, mantém a forma original mesmo que não esteja mais na lista.
        const shown = f.method && !list.includes(f.method) ? [...list, f.method] : list;
        methodsBox.innerHTML = chipsHTML(shown, f.method, { name: 'method' });
      };
      const applyType = () => {
        const c = COPY[f.type];
        const income = f.type === 'income';
        sheet.querySelector('#f-title').textContent = isEdit ? c.editTitle : c.newTitle;
        sheet.querySelector('#f-desc').placeholder = c.desc;
        sheet.querySelector('#f-method-label').textContent = c.method;
        const submitBtn = sheet.querySelector('#f-submit');
        submitBtn.textContent = c.save;
        submitBtn.classList.toggle('income-btn', income);
        amount.classList.toggle('income', income);
        amount.classList.toggle('expense', !income);
        if (income) { f.installments = 1; f.startAt = 1; }
        instWrap.hidden = isEdit || income;
        sheet.querySelector('#f-date-row').classList.toggle('single', instWrap.hidden);
        instOut.textContent = `${f.installments}x`;
        renderMethods();
        renderCats();
        renderInstHint();
      };
      bindSingleSelect(sheet, '[data-seg="type"]', (value) => {
        f.type = value;
        f.categoryId = pickDefaultCategory(value, last[value]?.categoryId);
        applyType();
      });
      bindSingleSelect(sheet, '[data-chip="cat"]', (value) => { f.categoryId = value; });
      bindSingleSelect(sheet, '[data-chip="method"]', (value) => { f.method = value; renderInstHint(); });
      bindSingleSelect(sheet, '[data-seg="amode"]', (value) => { f.amountMode = value; renderInstHint(); });

      sheet.addEventListener('click', async (e) => {
        const cur = e.target.closest('[data-cur-step]');
        if (cur) {
          f.startAt = Math.max(1, Math.min(f.installments, f.startAt + Number(cur.dataset.curStep)));
          renderInstHint();
          return;
        }
        const step = e.target.closest('[data-step]');
        if (step) {
          f.installments = Math.max(1, Math.min(72, f.installments + Number(step.dataset.step)));
          instOut.textContent = `${f.installments}x`;
          renderInstHint();
          return;
        }
        if (e.target.closest('[data-new-cat]')) {
          const name = prompt(`Nova categoria de ${f.type === 'income' ? 'receita' : 'despesa'}:`);
          if (name && name.trim()) {
            const cat = await addCategory(name, f.type);
            f.categoryId = cat.id;
            renderCats();
          }
          return;
        }
        if (e.target.closest('[data-save]')) { submit(); return; }
        const del = e.target.closest('[data-del]');
        if (del && existing) {
          if (del.dataset.del === 'all') {
            if (!confirm(`Excluir todas as ${inst.total} parcelas desta compra?`)) return;
            await deleteInstallmentGroup(inst.group);
          } else {
            if (!confirm('Excluir este lançamento?')) return;
            await deleteTransaction(existing.id);
          }
          closeSheet();
          toast('Excluído');
        }
      });
      amount.addEventListener('input', renderInstHint);
      dateInput.addEventListener('change', renderInstHint);

      const submit = async () => {
        const data = {
          type: f.type,
          amount: moneyValue(amount),
          date: dateInput.value || todayISO(),
          description: sheet.querySelector('#f-desc').value,
          categoryId: f.categoryId,
          method: f.method
        };
        if (!(data.amount > 0)) { toast('Informe um valor', 'error'); amount.focus(); return; }
        try {
          if (isEdit) {
            await updateTransaction(existing.id, data);
            toast(f.type === 'income' ? 'Receita atualizada' : 'Despesa atualizada');
          } else {
            await addTransaction({ ...data, installments: f.installments, startAt: f.startAt, amountMode: f.amountMode });
            writeLast(f.type, f.categoryId, f.method);
            const launched = f.installments - f.startAt + 1;
            toast(f.installments > 1 ? `${launched} parcela${launched === 1 ? '' : 's'} lançada${launched === 1 ? '' : 's'}` : f.type === 'income' ? 'Receita salva' : 'Despesa salva', 'success');
          }
          closeSheet();
        } catch (err) {
          toast(err.message || 'Erro ao salvar', 'error');
        }
      };
      sheet.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });

      applyType();
      // O foco síncrono dentro do toque permite que o iOS abra o teclado numérico imediatamente.
      if (!isEdit) amount.focus();
    }
  });
}

/* ======================= ASSINATURAS ======================= */
export function openSubscriptionForm(existing = null) {
  const isEdit = Boolean(existing);
  const assinaturas = categoriesOf('expense').find((c) => c.id === 'c-assinaturas');
  const f = {
    cycle: existing?.cycle || 'monthly',
    categoryId: existing?.categoryId || assinaturas?.id || pickDefaultCategory('expense'),
    method: existing?.method || pickDefaultMethod('Cartão de crédito'),
    people: (existing?.split || []).map((p) => ({ ...p })),
    custom: false,
    logo: existing?.logo || null
  };
  // Se os valores salvos não forem uma divisão igual, mantém como personalizados.
  if (f.people.length && existing) {
    const n = f.people.length + 1;
    const base = Math.floor(existing.amount / n);
    f.custom = f.people.some((p) => p.amount !== base);
  }
  const charge = isEdit ? lastCharge(existing.id) : null;
  const recentCharge = charge && charge.date >= addMonths(todayISO(), existing.cycle === 'yearly' ? -12 : -1) ? charge : null;

  const html = `
    <div class="sheet-header">
      <button type="button" class="link" data-close>Cancelar</button>
      <strong>${isEdit ? 'Editar assinatura' : 'Nova assinatura'}</strong>
      <button type="button" class="link strong" data-save>Salvar</button>
    </div>
    <form class="sheet-body form" novalidate>
      <div class="logo-picker">
        <span id="s-logo-preview" class="logo-preview"></span>
        <div class="logo-actions">
          <div class="logo-buttons">
            <label class="btn sm ghost file-btn">Escolher ícone<input type="file" accept="image/*" id="s-logo-file" class="visually-hidden"></label>
            <button type="button" class="btn sm ghost" data-logo-adjust hidden>Ajustar</button>
            <button type="button" class="btn sm ghost" data-logo-remove hidden>Remover</button>
          </div>
          <small class="meta">Use a logo do serviço (print ou imagem salva). Sem ícone, aparece a inicial.</small>
        </div>
      </div>
      <input id="s-name" class="input input-lg" type="text" placeholder="Serviço (ex.: Netflix, Spotify)" autocomplete="off" enterkeyhint="next" maxlength="60" value="${escapeHTML(existing?.name || '')}">
      <input id="s-amount" class="amount-input expense" type="text" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="Valor">

      <div class="segmented">
        <button type="button" class="seg${f.cycle === 'monthly' ? ' active' : ''}" data-seg="cycle" data-value="monthly">Mensal</button>
        <button type="button" class="seg${f.cycle === 'yearly' ? ' active' : ''}" data-seg="cycle" data-value="yearly">Anual</button>
      </div>

      <label class="field">
        <span class="field-label">Próxima cobrança</span>
        <input id="s-date" class="input" type="date" value="${existing?.nextDate || todayISO()}" required>
      </label>

      <div class="field-label">Categoria</div>
      <div class="chips" id="s-cats"></div>

      <div class="field-label">Forma de pagamento</div>
      <div class="chips">${chipsHTML(state.methods, f.method, { name: 'method' })}</div>

      <div class="split-box">
        <label class="toggle-row flat">
          <span><strong>Dividir com outras pessoas</strong><small>A fatura cobra o valor cheio; você acompanha quem já te pagou a parte.</small></span>
          <input id="s-split" type="checkbox" class="switch" ${f.people.length ? 'checked' : ''}>
        </label>
        <div id="split-body" class="split-body" ${f.people.length ? '' : 'hidden'}>
          <ul id="split-list" class="split-list"></ul>
          <div class="split-actions">
            <button type="button" class="btn sm ghost" data-add-person>+ Pessoa</button>
            <button type="button" class="btn sm ghost" data-equal>Dividir igualmente</button>
          </div>
          <div class="split-summary" id="split-summary"></div>
          ${recentCharge ? `
            <label class="check-row">
              <input type="checkbox" id="s-apply" ${recentCharge.split ? '' : 'checked'}>
              <span>Aplicar também à cobrança de ${dateBR(recentCharge.date)} (${fmt(recentCharge.amount)})</span>
            </label>` : ''}
          <datalist id="people-names">${knownPeople().map((n) => `<option value="${escapeHTML(n)}">`).join('')}</datalist>
        </div>
      </div>

      <label class="toggle-row">
        <span><strong>Lançar automaticamente</strong><small>Ao chegar a data, a cobrança vira uma despesa e a renovação avança sozinha.</small></span>
        <input id="s-auto" type="checkbox" class="switch" ${existing?.autoPost === false ? '' : 'checked'}>
      </label>
      <label class="toggle-row">
        <span><strong>Ativa</strong><small>Desative para pausar sem apagar o histórico.</small></span>
        <input id="s-active" type="checkbox" class="switch" ${existing?.active === false ? '' : 'checked'}>
      </label>

      <input id="s-notes" class="input" type="text" placeholder="Observações (opcional)" maxlength="120" value="${escapeHTML(existing?.notes || '')}">

      <button type="submit" class="btn primary block">Salvar</button>
      ${isEdit ? `
        <div class="grid-2">
          <button type="button" class="btn" data-act="pay">Registrar cobrança</button>
          <button type="button" class="btn" data-act="skip">Pular ciclo</button>
        </div>
        <button type="button" class="btn danger block" data-act="delete">Excluir assinatura</button>` : ''}
    </form>`;

  openSheet(html, {
    onMount(sheet) {
      const amount = sheet.querySelector('#s-amount');
      const cats = sheet.querySelector('#s-cats');
      bindMoney(amount, existing?.amount || 0);
      const renderCats = () => {
        cats.innerHTML = chipsHTML(categoriesOf('expense'), f.categoryId, { name: 'cat', colorDot: true }) + newCategoryChip;
      };
      renderCats();

      /* ---- Ícone (logo) ---- */
      const logoPreview = sheet.querySelector('#s-logo-preview');
      const logoRemove = sheet.querySelector('[data-logo-remove]');
      const logoAdjust = sheet.querySelector('[data-logo-adjust]');
      const nameInput = sheet.querySelector('#s-name');
      const renderLogo = () => {
        logoPreview.innerHTML = avatar(nameInput.value || '?', catById(f.categoryId).color, 'xl', f.logo);
        logoRemove.hidden = !f.logo;
        logoAdjust.hidden = !f.logo;
      };
      renderLogo();
      nameInput.addEventListener('input', () => { if (!f.logo) renderLogo(); });
      const logoFile = sheet.querySelector('#s-logo-file');
      logoFile.addEventListener('change', async () => {
        const file = logoFile.files?.[0];
        logoFile.value = '';
        if (!file) return;
        if (!/^image\//.test(file.type || 'image/')) { toast('Escolha um arquivo de imagem.', 'error'); return; }
        const icon = await openLogoEditor(file);
        if (icon) { f.logo = icon; renderLogo(); }
      });
      logoAdjust.addEventListener('click', async () => {
        if (!f.logo) return;
        const icon = await openLogoEditor(f.logo);
        if (icon) { f.logo = icon; renderLogo(); }
      });
      logoPreview.addEventListener('click', () => { if (f.logo) logoAdjust.click(); else logoFile.click(); });
      logoRemove.addEventListener('click', () => { f.logo = null; renderLogo(); });

      bindSingleSelect(sheet, '[data-seg="cycle"]', (v) => { f.cycle = v; });
      bindSingleSelect(sheet, '[data-chip="cat"]', (v) => { f.categoryId = v; renderLogo(); });
      bindSingleSelect(sheet, '[data-chip="method"]', (v) => { f.method = v; });

      /* ---- Divisão com outras pessoas ---- */
      const splitToggle = sheet.querySelector('#s-split');
      const splitBody = sheet.querySelector('#split-body');
      const splitList = sheet.querySelector('#split-list');
      const splitSummary = sheet.querySelector('#split-summary');
      const newPerson = () => ({ id: `p-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: '', amount: 0 });

      const equalize = () => {
        const total = moneyValue(amount);
        const n = f.people.length + 1;
        const base = Math.floor(total / n);
        f.people.forEach((p) => { p.amount = base; });
      };
      const renderSummary = () => {
        const total = moneyValue(amount);
        const others = f.people.reduce((a, p) => a + p.amount, 0);
        const mine = total - others;
        const n = f.people.length + 1;
        splitSummary.innerHTML = mine < 0
          ? `<span class="neg">As partes passam do total em ${fmt(-mine)}</span>`
          : `<div><span class="label">Sua parte</span><strong class="num">${fmt(mine)}</strong></div>
             <div><span class="label">Outras ${n - 1} pessoa${n - 1 === 1 ? '' : 's'}</span><strong class="num">${fmt(others)}</strong></div>
             <div><span class="label">Total</span><strong class="num">${fmt(total)}</strong></div>`;
      };
      const syncAmounts = () => {
        splitList.querySelectorAll('[data-person-amount]').forEach((input) => {
          const p = f.people.find((x) => x.id === input.dataset.personAmount);
          if (p) { input.dataset.cents = String(p.amount); input.value = fmt(p.amount); }
        });
        renderSummary();
      };
      const renderPeople = () => {
        splitList.innerHTML = f.people.map((p, i) => `
          <li class="split-row">
            <input class="input" type="text" list="people-names" placeholder="Pessoa ${i + 1}" maxlength="30" value="${escapeHTML(p.name)}" data-person-name="${p.id}" aria-label="Nome da pessoa ${i + 1}">
            <input class="input num split-amount" type="text" inputmode="numeric" pattern="[0-9]*" data-person-amount="${p.id}" aria-label="Parte de ${escapeHTML(p.name || `pessoa ${i + 1}`)}">
            <button type="button" class="icon-btn sm" data-remove-person="${p.id}" aria-label="Remover">✕</button>
          </li>`).join('');
        splitList.querySelectorAll('[data-person-amount]').forEach((input) => {
          const p = f.people.find((x) => x.id === input.dataset.personAmount);
          bindMoney(input, p.amount);
          input.addEventListener('input', () => { p.amount = moneyValue(input); f.custom = true; renderSummary(); });
        });
        splitList.querySelectorAll('[data-person-name]').forEach((input) => {
          input.addEventListener('input', () => { f.people.find((x) => x.id === input.dataset.personName).name = input.value; });
        });
        renderSummary();
      };
      splitToggle.addEventListener('change', () => {
        splitBody.hidden = !splitToggle.checked;
        if (splitToggle.checked && !f.people.length) {
          f.people.push(newPerson());
          equalize();
          renderPeople();
          splitList.querySelector('[data-person-name]')?.focus();
        }
      });
      amount.addEventListener('input', () => { if (!f.custom) { equalize(); syncAmounts(); } else renderSummary(); });
      renderPeople();

      const submit = async () => {
        const split = splitToggle.checked ? f.people.filter((p) => p.name.trim()) : [];
        if (splitToggle.checked && f.people.some((p) => !p.name.trim() && p.amount > 0)) {
          toast('Dê um nome para cada pessoa', 'error');
          return;
        }
        try {
          await saveSubscription({
            logo: f.logo,
            split,
            applyToCharge: recentCharge && sheet.querySelector('#s-apply')?.checked ? recentCharge.id : null,
            id: existing?.id,
            name: sheet.querySelector('#s-name').value,
            amount: moneyValue(amount),
            cycle: f.cycle,
            nextDate: sheet.querySelector('#s-date').value || todayISO(),
            categoryId: f.categoryId,
            method: f.method,
            autoPost: sheet.querySelector('#s-auto').checked,
            active: sheet.querySelector('#s-active').checked,
            notes: sheet.querySelector('#s-notes').value
          });
          closeSheet();
          toast(isEdit ? 'Assinatura atualizada' : 'Assinatura criada', 'success');
        } catch (err) {
          toast(err.message || 'Erro ao salvar', 'error');
        }
      };

      sheet.addEventListener('click', async (e) => {
        if (e.target.closest('[data-new-cat]')) {
          const name = prompt('Nova categoria de despesa:');
          if (name && name.trim()) {
            const cat = await addCategory(name, 'expense');
            f.categoryId = cat.id;
            renderCats();
          }
          return;
        }
        if (e.target.closest('[data-save]')) { submit(); return; }
        if (e.target.closest('[data-add-person]')) {
          f.people.push(newPerson());
          if (!f.custom) equalize();
          renderPeople();
          const inputs = splitList.querySelectorAll('[data-person-name]');
          inputs[inputs.length - 1]?.focus();
          return;
        }
        if (e.target.closest('[data-equal]')) { f.custom = false; equalize(); syncAmounts(); return; }
        const rm = e.target.closest('[data-remove-person]');
        if (rm) {
          f.people = f.people.filter((p) => p.id !== rm.dataset.removePerson);
          if (!f.custom) equalize();
          if (!f.people.length) { splitToggle.checked = false; splitBody.hidden = true; }
          renderPeople();
          return;
        }
        const act = e.target.closest('[data-act]')?.dataset.act;
        if (!act || !existing) return;
        if (act === 'pay') {
          if (!confirm(`Registrar a cobrança de ${fmt(existing.amount)} (${dateBR(existing.nextDate)}) como despesa?`)) return;
          await paySubscription(existing.id);
          toast('Cobrança registrada', 'success');
        } else if (act === 'skip') {
          if (!confirm('Avançar para o próximo ciclo sem lançar despesa?')) return;
          await skipSubscriptionCycle(existing.id);
          toast('Ciclo pulado');
        } else if (act === 'delete') {
          if (!confirm(`Excluir "${existing.name}"? As despesas já lançadas continuam no histórico.`)) return;
          await deleteSubscription(existing.id);
          toast('Assinatura excluída');
        }
        closeSheet();
      });
      sheet.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
      if (!isEdit) sheet.querySelector('#s-name').focus();
    }
  });
}

/* ======================= CARTÕES DE CRÉDITO ======================= */
export function openCardForm(existing = null) {
  const isEdit = Boolean(existing);
  const f = { method: existing?.method || (state.methods.includes('Cartão de crédito') ? 'Cartão de crédito' : state.methods[0]) };
  const dayOptions = (sel) => Array.from({ length: 31 }, (_, i) => i + 1)
    .map((d) => `<option value="${d}"${d === sel ? ' selected' : ''}>Dia ${d}</option>`).join('');

  const html = `
    <div class="sheet-header">
      <button type="button" class="link" data-close>Cancelar</button>
      <strong>${isEdit ? 'Editar cartão' : 'Novo cartão'}</strong>
      <button type="button" class="link strong" data-save>Salvar</button>
    </div>
    <form class="sheet-body form" novalidate>
      <label class="field">
        <span class="field-label">Nome do cartão</span>
        <input id="c-name" class="input input-lg" type="text" maxlength="30" placeholder="Ex.: Nubank" value="${escapeHTML(existing?.name || '')}">
      </label>
      <div class="grid-2">
        <label class="field"><span class="field-label">Fechamento</span>
          <select id="c-close" class="input">${dayOptions(existing?.closingDay || 18)}</select></label>
        <label class="field"><span class="field-label">Vencimento</span>
          <select id="c-due" class="input">${dayOptions(existing?.dueDay || 25)}</select></label>
      </div>
      <div class="field-label">Forma de pagamento ligada a este cartão</div>
      <div class="chips">${chipsHTML(state.methods, f.method, { name: 'method' })}</div>
      <p class="hint pre">Compras com essa forma de pagamento entram na fatura.\nCompras feitas a partir do dia do fechamento vão para a fatura seguinte, e o valor só sai do saldo no vencimento.</p>
      <button type="submit" class="btn primary block">Salvar</button>
      ${isEdit ? '<button type="button" class="btn danger block" data-del-card>Remover cartão</button>' : ''}
    </form>`;

  openSheet(html, {
    onMount(sheet) {
      bindSingleSelect(sheet, '[data-chip="method"]', (v) => { f.method = v; });
      const submit = async () => {
        try {
          await saveCard({
            id: existing?.id,
            name: sheet.querySelector('#c-name').value,
            closingDay: Number(sheet.querySelector('#c-close').value),
            dueDay: Number(sheet.querySelector('#c-due').value),
            method: f.method
          });
          closeSheet();
          toast(isEdit ? 'Cartão atualizado' : 'Cartão adicionado', 'success');
        } catch (err) {
          toast(err.message || 'Erro ao salvar', 'error');
        }
      };
      sheet.addEventListener('click', async (e) => {
        if (e.target.closest('[data-save]')) { submit(); return; }
        if (e.target.closest('[data-del-card]') && existing) {
          if (!confirm(`Remover o cartão ${existing.name}? As compras continuam registradas, mas passam a descontar do saldo na data da compra.`)) return;
          await deleteCard(existing.id);
          closeSheet();
          toast('Cartão removido');
        }
      });
      sheet.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    }
  });
}

/* ======================= CATEGORIAS ======================= */
/** Editor de categoria: nome, ícone (galeria) e cor. */
export function openCategoryForm(cat) {
  const f = { icon: cat.icon || 'cat-other', color: cat.color };
  const colors = [...new Set([...PALETTE, cat.color])];
  const html = `
    <div class="sheet-header">
      <button type="button" class="link" data-close>Cancelar</button>
      <strong>${cat.kind === 'income' ? 'Categoria de receita' : 'Categoria de despesa'}</strong>
      <button type="button" class="link strong" data-save>Salvar</button>
    </div>
    <form class="sheet-body form" novalidate>
      <div class="cat-preview">
        <span id="cat-preview"></span>
        <input id="cat-name" class="input input-lg" type="text" maxlength="30" value="${escapeHTML(cat.name)}" aria-label="Nome da categoria">
      </div>
      <div class="field-label">Ícone</div>
      <div class="icon-grid">
        ${CATEGORY_ICONS.map(([id, label]) => `<button type="button" class="icon-choice${id === f.icon ? ' active' : ''}" data-icon-choice="${id}" aria-label="${label}" title="${label}">${icon(id, 22)}</button>`).join('')}
      </div>
      <div class="field-label">Cor</div>
      <div class="chips color-row">
        ${colors.map((c) => `<button type="button" class="color-dot${c.toLowerCase() === f.color.toLowerCase() ? ' active' : ''}" data-color-choice="${c}" style="--c:${c}" aria-label="Cor ${c}"></button>`).join('')}
        <label class="color-dot custom" title="Outra cor" aria-label="Escolher outra cor"><input type="color" id="cat-color" value="${escapeHTML(cat.color)}"></label>
      </div>
      <button type="submit" class="btn primary block">Salvar</button>
    </form>`;

  openSheet(html, {
    onMount(sheet) {
      const preview = sheet.querySelector('#cat-preview');
      const render = () => { preview.innerHTML = catAvatar({ ...cat, icon: f.icon, color: f.color }, 'xl'); };
      render();
      sheet.addEventListener('click', (e) => {
        const ic = e.target.closest('[data-icon-choice]');
        if (ic) {
          f.icon = ic.dataset.iconChoice;
          sheet.querySelectorAll('[data-icon-choice]').forEach((b) => b.classList.toggle('active', b === ic));
          render();
          return;
        }
        const col = e.target.closest('[data-color-choice]');
        if (col) {
          f.color = col.dataset.colorChoice;
          sheet.querySelectorAll('[data-color-choice]').forEach((b) => b.classList.toggle('active', b === col));
          render();
          return;
        }
        if (e.target.closest('[data-save]')) submit();
      });
      sheet.querySelector('#cat-color').addEventListener('input', (e) => {
        f.color = e.target.value;
        sheet.querySelectorAll('[data-color-choice]').forEach((b) => b.classList.remove('active'));
        render();
      });
      const submit = async () => {
        const name = sheet.querySelector('#cat-name').value.trim();
        if (!name) { toast('Dê um nome para a categoria', 'error'); return; }
        await updateCategory(cat.id, { name, icon: f.icon, color: f.color });
        closeSheet();
        toast('Categoria atualizada', 'success');
      };
      sheet.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    }
  });
}
