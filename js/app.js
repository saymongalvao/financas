/* Ponto de entrada: inicialização, roteamento por hash, tema e registro do Service Worker. */
import { load, onChange, state, processSubscriptions } from './store.js';
import { escapeHTML } from './utils.js';
import { icon } from './icons.js';
import { initSheet, toast, applyGlass } from './ui.js';
import { openTransactionForm, openSubscriptionForm } from './forms.js';
import * as dashboard from './views/dashboard.js';
import * as transactions from './views/transactions.js';
import * as subscriptions from './views/subscriptions.js';
import * as settings from './views/settings.js';
import * as invoices from './views/invoices.js';
import * as installments from './views/installments.js';
import * as people from './views/people.js';

const LONG_DATE = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const ROUTES = {
  inicio: { title: 'Visão geral', eyebrow: () => LONG_DATE.format(new Date()), view: dashboard },
  gastos: { title: 'Lançamentos', eyebrow: () => `${state.transactions.length} registro${state.transactions.length === 1 ? '' : 's'}`, view: transactions },
  assinaturas: { title: 'Assinaturas', eyebrow: () => { const n = state.subscriptions.filter((s) => s.active).length; return `${n} ativa${n === 1 ? "" : "s"}`; }, view: subscriptions },
  ajustes: { title: 'Ajustes', eyebrow: () => 'Dados, categorias e backup', view: settings },
  cartao: { title: 'Faturas', parent: 'inicio', view: invoices },
  parcelamentos: { title: 'Parcelamentos', parent: 'inicio', view: installments },
  pessoas: { title: 'Pessoas', parent: 'assinaturas', view: people }
};
const eyebrowEl = document.getElementById('eyebrow');

const viewEl = document.getElementById('view');
const titleEl = document.getElementById('title');
let currentRoute = null;

const routeFromHash = () => {
  const name = (location.hash.replace(/^#\/?/, '') || 'inicio').split('?')[0];
  return ROUTES[name] ? name : 'inicio';
};

function renderRoute({ resetScroll = false } = {}) {
  const name = routeFromHash();
  const route = ROUTES[name];
  const scrollY = window.scrollY;
  titleEl.textContent = route.title;
  if (route.parent) {
    eyebrowEl.innerHTML = `<a class="back-link" href="#/${route.parent}">${icon('chevronLeft', 16)}${ROUTES[route.parent].title}</a>`;
  } else {
    eyebrowEl.textContent = route.eyebrow();
  }
  document.querySelectorAll('.tab').forEach((t) => {
    const active = t.dataset.route === (route.parent || name);
    t.classList.toggle('active', active);
    if (active) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  });
  route.view.render(viewEl);
  if (resetScroll || name !== currentRoute) window.scrollTo(0, 0);
  else window.scrollTo(0, scrollY);
  onScroll();
  currentRoute = name;
}

/* ---------- Vidro (transparência ajustável, como no iOS 27) ---------- */

/* Topo compacto ao rolar */
const onScroll = () => document.body.classList.toggle('scrolled', window.scrollY > 10);
window.addEventListener('scroll', onScroll, { passive: true });

/* ---------- Tema ---------- */
const media = window.matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  const pref = state.settings.theme || 'dark';
  const theme = pref === 'system' ? (media.matches ? 'light' : 'dark') : pref;
  document.documentElement.dataset.theme = theme;
  applyGlass(state.settings.glass);
  document.querySelector('meta[name="theme-color"]').setAttribute('content', theme === 'light' ? '#f2f2f6' : '#070708');
}
media.addEventListener?.('change', applyTheme);

/* ---------- Service Worker ---------- */
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (!(location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) return;
  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.register('./sw.js').then((reg) => {
    reg.addEventListener('updatefound', () => {
      const sw = reg.installing;
      sw?.addEventListener('statechange', () => {
        if (sw.state === 'activated' && hadController) {
          toast('App atualizado.');
        }
      });
    });
  }).catch(() => { /* sem SW o app continua funcionando online */ });
}

/* ---------- Inicialização ---------- */
async function init() {
  initSheet();
  document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon, 22); });

  // Ações globais disparadas por estados vazios e atalhos (data-action).
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    if (el.dataset.action === 'add-tx') openTransactionForm();
    else if (el.dataset.action === 'add-sub') openSubscriptionForm();
    else if (el.dataset.action === 'go') location.hash = el.dataset.to;
  });

  document.getElementById('btn-add').addEventListener('click', () => {
    const r = routeFromHash();
    if (r === 'assinaturas' || r === 'pessoas') openSubscriptionForm();
    else openTransactionForm();
  });

  window.addEventListener('hashchange', () => renderRoute({ resetScroll: true }));

  try {
    const posted = await load();
    if (posted) toast(`${posted} cobrança(s) de assinatura lançada(s) automaticamente`);
  } catch (err) {
    viewEl.innerHTML = `<div class="empty"><strong>Não foi possível abrir o banco de dados</strong><p>${escapeHTML(err.message || err)}</p><p>Se estiver em navegação privada, abra em uma aba normal.</p></div>`;
    return;
  }

  applyTheme();
  onChange(() => { applyTheme(); renderRoute(); });
  if (!location.hash) history.replaceState(null, '', '#/inicio');
  renderRoute({ resetScroll: true });

  // Ao voltar para o app (multitarefa do iOS), processa cobranças vencidas e atualiza datas relativas.
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    const posted = await processSubscriptions();
    if (posted) toast(`${posted} cobrança(s) de assinatura lançada(s)`);
    else renderRoute();
  });

  registerSW();

  // Pede armazenamento persistente quando instalado na Tela de Início (reduz risco de limpeza pelo iOS).
  if (navigator.storage?.persist && window.matchMedia('(display-mode: standalone)').matches) {
    navigator.storage.persisted().then((p) => { if (!p) navigator.storage.persist(); }).catch(() => {});
  }
}

init();
