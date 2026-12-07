/* Ajustes: saldo inicial, tema, categorias, formas de pagamento, backup e armazenamento. */
import {
  state, updateSettings, addCategory, updateCategory, deleteCategory, categoryUsage,
  addMethod, deleteMethod, wipeAll, categoriesOf, processSubscriptions
} from '../store.js';
import { openCardForm } from '../forms.js';
import { exportJSON, exportTransactionsCSV, exportSubscriptionsCSV, importFile } from '../backup.js';
import { bindMoney, moneyValue, toast, applyGlass } from '../ui.js';
import { escapeHTML } from '../utils.js';
import { icon } from '../icons.js';

const DATE_TIME = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
let storageInfo = null;

async function refreshStorageInfo(view) {
  if (!navigator.storage) return;
  try {
    const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    const est = navigator.storage.estimate ? await navigator.storage.estimate() : null;
    storageInfo = { persisted, usage: est?.usage || 0 };
    const el = view.querySelector('#storage-info');
    if (el) el.innerHTML = storageText();
  } catch { /* ignorado */ }
}

function storageText() {
  if (!storageInfo) return 'Verificando…';
  const kb = (storageInfo.usage / 1024).toFixed(0);
  return `<span class="pill ${storageInfo.persisted ? 'ok' : 'warn'}">${storageInfo.persisted ? 'Persistente' : 'Não persistente'}</span> <span class="num">${kb} KB</span> em uso neste aparelho`;
}

const glassLabel = (v) => (v <= 20 ? 'Bem transparente' : v >= 80 ? 'Colorido' : 'Padrão');

function categoryRows(kind) {
  return categoriesOf(kind).map((c) => `
    <li class="row">
      <label class="swatch" style="--c:${escapeHTML(c.color)}" title="Alterar cor">
        <input type="color" value="${escapeHTML(c.color)}" data-cat-color="${escapeHTML(c.id)}" aria-label="Cor de ${escapeHTML(c.name)}">
      </label>
      <div class="row-main"><span class="row-title">${escapeHTML(c.name)}</span><span class="row-sub num">${categoryUsage(c.id)} uso(s)</span></div>
      <button type="button" class="icon-btn sm" data-cat-rename="${escapeHTML(c.id)}" aria-label="Renomear ${escapeHTML(c.name)}">${icon('pencil', 16)}</button>
      <button type="button" class="icon-btn sm danger" data-cat-del="${escapeHTML(c.id)}" aria-label="Excluir ${escapeHTML(c.name)}">${icon('trash', 16)}</button>
    </li>`).join('');
}

const actionRow = (act, ico, title, sub, tone = '') => `
  <li><button type="button" class="row tappable action-row ${tone}" data-act="${act}">
    <span class="tile">${icon(ico, 18)}</span>
    <span class="row-main"><span class="row-title">${title}</span>${sub ? `<span class="row-sub">${sub}</span>` : ''}</span>
    ${tone === 'danger' ? '' : icon('chevronRight', 18)}
  </button></li>`;

export function render(view) {
  const last = state.settings.lastBackup;
  view.innerHTML = `
    <section class="section">
      <header class="section-head"><h2>Backup</h2><span class="section-meta">${last ? `Último: <span class="num">${DATE_TIME.format(new Date(last))}</span>` : 'Nunca feito'}</span></header>
      <ul class="panel rows">
        ${actionRow('export-json', 'download', 'Exportar backup completo', 'JSON · escolha “Salvar em Arquivos” → iCloud Drive')}
        ${actionRow('export-tx', 'receipt', 'Exportar lançamentos', 'CSV para Excel ou Numbers')}
        ${actionRow('export-subs', 'repeat', 'Exportar assinaturas', 'CSV para Excel ou Numbers')}
        <li><label class="row tappable action-row">
          <span class="tile">${icon('upload', 18)}</span>
          <span class="row-main"><span class="row-title">Importar arquivo</span><span class="row-sub">JSON substitui tudo · CSV acrescenta registros</span></span>
          ${icon('chevronRight', 18)}
          <input type="file" accept=".json,.csv,application/json,text/csv,text/plain" data-import class="visually-hidden">
        </label></li>
      </ul>
    </section>

    <section class="section">
      <header class="section-head"><h2>Cartões de crédito</h2><button type="button" class="section-link" data-card-add>${icon('plus', 16)}Novo</button></header>
      <ul class="panel rows">
        ${state.cards.length ? state.cards.map((c) => `
          <li><button type="button" class="row tappable action-row" data-card-edit="${escapeHTML(c.id)}">
            <span class="tile">${icon('card', 18)}</span>
            <span class="row-main"><span class="row-title">${escapeHTML(c.name)}</span><span class="row-sub num">Fecha dia ${c.closingDay} · vence dia ${c.dueDay} · ${escapeHTML(c.method)}</span></span>
            ${icon('chevronRight', 18)}
          </button></li>`).join('') : `
          <li><button type="button" class="row tappable action-row" data-card-add>
            <span class="tile">${icon('card', 18)}</span>
            <span class="row-main"><span class="row-title">Cadastrar cartão</span><span class="row-sub">Fechamento e vencimento da fatura</span></span>
            ${icon('chevronRight', 18)}
          </button></li>`}
      </ul>
    </section>

    <section class="section">
      <header class="section-head"><h2>Saldo inicial</h2></header>
      <div class="panel pad">
        <p class="meta">Quanto havia na conta antes do primeiro lançamento registrado. Dica: use o saldo do fim do mês passado e lance as movimentações deste mês.</p>
        <div class="inline-form">
          <input id="initial-balance" class="input num" type="text" inputmode="numeric" pattern="[0-9]*" aria-label="Saldo inicial">
          <button type="button" class="btn ghost" data-act="neg-balance" aria-label="Inverter sinal">±</button>
          <button type="button" class="btn primary" data-act="save-balance">Salvar</button>
        </div>
        <p class="hint" id="balance-sign">${state.settings.initialBalance < 0 ? 'Saldo inicial negativo' : ''}</p>
      </div>
    </section>

    <section class="section">
      <header class="section-head"><h2>Aparência</h2></header>
      <div class="segmented">
        ${[['dark', 'Escuro'], ['light', 'Claro'], ['system', 'Sistema']].map(([v, l]) =>
          `<button type="button" class="seg${state.settings.theme === v ? ' active' : ''}" data-theme-opt="${v}">${l}</button>`).join('')}
      </div>
      <div class="panel pad glass-control">
        <div class="metric-row"><span class="label">Vidro</span><span class="meta num" id="glass-val">${glassLabel(state.settings.glass ?? 55)}</span></div>
        <div class="glass-preview"><div class="glass">Finanças</div></div>
        <input type="range" class="range" min="0" max="100" step="5" value="${state.settings.glass ?? 55}" data-glass aria-label="Transparência do vidro">
        <div class="range-labels"><span>Transparente</span><span>Colorido</span></div>
      </div>
    </section>

    <section class="section">
      <header class="section-head"><h2>Categorias de despesa</h2><button type="button" class="section-link" data-cat-add="expense">${icon('plus', 16)}Nova</button></header>
      <ul class="panel rows">${categoryRows('expense')}</ul>
    </section>

    <section class="section">
      <header class="section-head"><h2>Categorias de receita</h2><button type="button" class="section-link" data-cat-add="income">${icon('plus', 16)}Nova</button></header>
      <ul class="panel rows">${categoryRows('income')}</ul>
    </section>

    <section class="section">
      <header class="section-head"><h2>Formas de pagamento</h2><button type="button" class="section-link" data-method-add>${icon('plus', 16)}Nova</button></header>
      <div class="panel pad">
        <div class="chips">${state.methods.map((m) =>
          `<span class="chip static">${escapeHTML(m)}<button type="button" class="chip-x" data-method-del="${escapeHTML(m)}" aria-label="Remover ${escapeHTML(m)}">${icon('x', 14)}</button></span>`).join('')}</div>
      </div>
    </section>

    <section class="section">
      <header class="section-head"><h2>Armazenamento</h2></header>
      <ul class="panel rows">
        <li class="row"><span class="tile">${icon('database', 18)}</span><span class="row-main"><span class="row-sub" id="storage-info">${storageText()}</span></span></li>
        ${actionRow('persist', 'shield', 'Solicitar armazenamento persistente', 'Reduz o risco de o iOS limpar os dados')}
        ${actionRow('wipe', 'trash', 'Apagar todos os dados', 'Ação permanente — exporte um backup antes', 'danger')}
      </ul>
    </section>

    <p class="footnote">Finanças · v2.0 · funciona offline, dados só neste aparelho</p>`;

  const balanceInput = view.querySelector('#initial-balance');
  let negative = state.settings.initialBalance < 0;
  bindMoney(balanceInput, Math.abs(state.settings.initialBalance || 0));

  refreshStorageInfo(view);

  view.onclick = async (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    try {
      if (act === 'export-json') { if (await exportJSON()) toast('Backup exportado', 'success'); return; }
      if (act === 'export-tx') { await exportTransactionsCSV(); return; }
      if (act === 'export-subs') { await exportSubscriptionsCSV(); return; }
      if (act === 'neg-balance') {
        negative = !negative;
        view.querySelector('#balance-sign').textContent = negative ? 'Saldo inicial negativo' : '';
        return;
      }
      if (act === 'save-balance') {
        const v = moneyValue(balanceInput);
        await updateSettings({ initialBalance: negative ? -v : v });
        toast('Saldo inicial salvo', 'success');
        return;
      }
      if (act === 'persist') {
        if (!navigator.storage?.persist) { toast('Recurso não suportado neste navegador', 'error'); return; }
        const ok = await navigator.storage.persist();
        toast(ok ? 'Armazenamento persistente ativo' : 'O navegador não concedeu agora. Instale o app na Tela de Início.', ok ? 'success' : '');
        refreshStorageInfo(view);
        return;
      }
      if (act === 'wipe') {
        if (!confirm('Apagar TODOS os lançamentos, assinaturas e ajustes? Esta ação não pode ser desfeita.')) return;
        if (!confirm('Tem certeza? Recomenda-se exportar um backup antes.')) return;
        await wipeAll();
        toast('Dados apagados');
        return;
      }
    } catch (err) {
      toast(err.message || 'Erro', 'error');
      return;
    }

    if (e.target.closest('[data-card-add]')) { openCardForm(); return; }
    const cardEdit = e.target.closest('[data-card-edit]');
    if (cardEdit) { openCardForm(state.cards.find((c) => c.id === cardEdit.dataset.cardEdit)); return; }

    const theme = e.target.closest('[data-theme-opt]');
    if (theme) { await updateSettings({ theme: theme.dataset.themeOpt }); return; }

    const catAdd = e.target.closest('[data-cat-add]');
    if (catAdd) {
      const kind = catAdd.dataset.catAdd;
      const name = prompt(`Nova categoria de ${kind === 'income' ? 'receita' : 'despesa'}:`);
      if (name && name.trim()) await addCategory(name, kind);
      return;
    }
    const rename = e.target.closest('[data-cat-rename]');
    if (rename) {
      const cat = state.categories.find((c) => c.id === rename.dataset.catRename);
      const name = cat && prompt('Novo nome:', cat.name);
      if (name && name.trim()) await updateCategory(cat.id, { name: name.trim() });
      return;
    }
    const del = e.target.closest('[data-cat-del]');
    if (del) {
      const cat = state.categories.find((c) => c.id === del.dataset.catDel);
      if (!cat) return;
      if (categoriesOf(cat.kind).length <= 1) { toast('Mantenha ao menos uma categoria', 'error'); return; }
      const uses = categoryUsage(cat.id);
      const msg = uses
        ? `"${cat.name}" está em ${uses} registro(s), que ficarão como "Sem categoria". Excluir?`
        : `Excluir "${cat.name}"?`;
      if (confirm(msg)) await deleteCategory(cat.id);
      return;
    }
    if (e.target.closest('[data-method-add]')) {
      const name = prompt('Nova forma de pagamento (ex.: Nubank crédito):');
      if (name && name.trim()) await addMethod(name);
      return;
    }
    const mdel = e.target.closest('[data-method-del]');
    if (mdel) {
      if (state.methods.length <= 1) { toast('Mantenha ao menos uma forma de pagamento', 'error'); return; }
      if (confirm(`Remover "${mdel.dataset.methodDel}"? Registros antigos mantêm o nome.`)) await deleteMethod(mdel.dataset.methodDel);
    }
  };

  view.querySelectorAll('[data-cat-color]').forEach((input) => {
    input.addEventListener('change', () => updateCategory(input.dataset.catColor, { color: input.value }));
  });

  const glassRange = view.querySelector('[data-glass]');
  glassRange.addEventListener('input', () => {
    applyGlass(glassRange.value);
    view.querySelector('#glass-val').textContent = glassLabel(Number(glassRange.value));
  });
  glassRange.addEventListener('change', () => updateSettings({ glass: Number(glassRange.value) }));

  const fileInput = view.querySelector('[data-import]');
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    if (/\.json$/i.test(file.name) && !confirm('Importar este backup vai SUBSTITUIR todos os dados atuais. Continuar?')) return;
    try {
      const res = await importFile(file);
      await processSubscriptions();
      toast(res.kind === 'backup' ? `Backup restaurado (${res.count} registros)` : `${res.count} ${res.kind} importado(s)`, 'success');
    } catch (err) {
      toast(err.message || 'Falha na importação', 'error');
    }
  });
}
