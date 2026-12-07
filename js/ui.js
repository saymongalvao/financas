/* Componentes de interface reutilizáveis: folha inferior (bottom sheet), toast, chips e campo monetário. */
import { fmt, escapeHTML, parseMoney } from './utils.js';
import { icon, guessCategoryIcon } from './icons.js';

const root = () => document.getElementById('sheet-root');
const sheetEl = () => root().querySelector('.sheet');
let onCloseCb = null;
let sheetToken = 0;
let lockedScrollY = 0;

/* No iOS, overflow:hidden no body não impede a rolagem do fundo; fixamos a página no lugar. */
function lockScroll() {
  if (document.body.classList.contains('sheet-open')) return;
  lockedScrollY = window.scrollY;
  document.body.style.top = `-${lockedScrollY}px`;
  document.body.classList.add('sheet-open');
}
function unlockScroll() {
  if (!document.body.classList.contains('sheet-open')) return;
  document.body.classList.remove('sheet-open');
  document.body.style.top = '';
  window.scrollTo(0, lockedScrollY);
}

export function openSheet(html, { onMount, onClose } = {}) {
  const r = root();
  // Troca o elemento por um novo a cada abertura para não acumular ouvintes de eventos de formulários anteriores.
  const old = sheetEl();
  const sheet = old.cloneNode(false);
  old.replaceWith(sheet);
  sheet.innerHTML = html;
  sheetToken++;
  r.hidden = false;
  lockScroll();
  onCloseCb = onClose || null;
  // Força o reflow para a animação de entrada.
  void sheet.offsetHeight;
  r.classList.add('open');
  if (onMount) onMount(sheet);
  return sheet;
}

export function closeSheet() {
  const r = root();
  if (r.hidden) return;
  if (document.activeElement && r.contains(document.activeElement)) document.activeElement.blur();
  r.classList.remove('open');
  unlockScroll();
  // Só esconde se nenhuma outra folha foi aberta durante a animação de saída.
  const token = sheetToken;
  setTimeout(() => {
    if (token !== sheetToken || r.classList.contains('open')) return;
    r.hidden = true;
    sheetEl().innerHTML = '';
  }, 240);
  if (onCloseCb) { const cb = onCloseCb; onCloseCb = null; cb(); }
}

export function initSheet() {
  root().addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) closeSheet();
  });
  // Ajusta a folha para ficar acima do teclado virtual do iOS.
  const vv = window.visualViewport;
  if (vv) {
    const update = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty('--kb', `${kb}px`);
      document.documentElement.style.setProperty('--vvh', `${vv.height}px`);
    };
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    update();
  }
}

let toastTimer = null;
export function toast(message, type = '') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = 'toast'; }, 2600);
}

/** Campo monetário com máscara: os dígitos digitados formam os centavos (teclado numérico do iOS). */
export function bindMoney(input, initialCents = 0) {
  const setCents = (c) => {
    input.dataset.cents = String(c);
    input.value = fmt(c);
  };
  // Como a máscara cancela a digitação nativa, avisamos os outros ouvintes manualmente.
  const notify = () => input.dispatchEvent(new Event('input', { bubbles: true }));
  const toEnd = () => {
    const len = input.value.length;
    try { input.setSelectionRange(len, len); } catch { /* alguns tipos não suportam seleção */ }
  };
  setCents(initialCents);
  // Controla cada tecla: o valor sempre cresce pela direita, independentemente da posição do cursor.
  input.addEventListener('beforeinput', (e) => {
    const type = e.inputType || '';
    // Com texto selecionado, digitar ou apagar substitui o valor inteiro.
    const hasSelection = input.selectionStart !== input.selectionEnd;
    const cur = hasSelection ? 0 : Number(input.dataset.cents || 0);
    if (type.startsWith('insert')) {
      e.preventDefault();
      const raw = e.data ?? e.dataTransfer?.getData('text') ?? '';
      if (type === 'insertFromPaste' || type === 'insertReplacementText') {
        const digits = raw.replace(/\D/g, '').slice(0, 11);
        if (digits) setCents(/[.,]/.test(raw) ? parseMoney(raw) : Number(digits) * 100);
      } else {
        const d = raw.replace(/\D/g, '');
        if (d) setCents(Number((String(cur) + d).replace(/^0+/, '').slice(0, 11) || 0));
      }
      toEnd();
      notify();
    } else if (type.startsWith('delete')) {
      e.preventDefault();
      setCents(hasSelection ? 0 : Math.floor(cur / 10));
      toEnd();
      notify();
    }
  });
  // Reserva para navegadores sem "beforeinput" cancelável.
  input.addEventListener('input', () => {
    const digits = input.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 11);
    setCents(digits ? parseInt(digits, 10) : 0);
    toEnd();
  });
  input.addEventListener('focus', () => setTimeout(toEnd, 0));
  input.addEventListener('click', toEnd);
}
export const moneyValue = (input) => Number(input.dataset.cents || 0);

/** Lista de chips de seleção única. */
export function chipsHTML(items, selected, { name, colorDot = false } = {}) {
  return items.map((it) => {
    const value = typeof it === 'string' ? it : it.id;
    const label = typeof it === 'string' ? it : it.name;
    const dot = colorDot && it.color
      ? `<span class="chip-ico" style="--c:${escapeHTML(it.color)}">${icon(it.icon || guessCategoryIcon(it.name, it.kind), 15)}</span>`
      : '';
    return `<button type="button" class="chip${value === selected ? ' active' : ''}" data-chip="${escapeHTML(name)}" data-value="${escapeHTML(value)}">${dot}${escapeHTML(label)}</button>`;
  }).join('');
}

/** Liga um grupo de chips/segmentos de seleção única dentro de `container`. */
export function bindSingleSelect(container, selector, onSelect) {
  container.addEventListener('click', (e) => {
    const btn = e.target.closest(selector);
    if (!btn || !container.contains(btn)) return;
    const group = btn.parentElement;
    group.querySelectorAll(selector).forEach((b) => b.classList.toggle('active', b === btn));
    onSelect(btn.dataset.value, btn);
  });
}

/** Estado vazio com ícone, explicação curta e ação direta opcional. */
export function emptyState({ icon: ico = 'receipt', title, text, action, actionLabel, compact = false }) {
  return `<div class="empty${compact ? ' compact' : ''}">
    <span class="empty-ico">${icon(ico, 22)}</span>
    <div class="empty-copy"><strong>${escapeHTML(title)}</strong><p>${escapeHTML(text)}</p></div>
    ${action ? `<button type="button" class="btn sm ${compact ? 'ghost' : 'primary'}" data-action="${escapeHTML(action)}">${icon('plus', 16)}${escapeHTML(actionLabel)}</button>` : ''}
  </div>`;
}

/** Ícone da categoria em avatar tingido com a cor dela. */
export function catAvatar(cat, size = '') {
  const name = cat?.icon || guessCategoryIcon(cat?.name, cat?.kind);
  const px = size === 'lg' ? 21 : size === 'sm' ? 14 : size === 'xl' ? 30 : 19;
  return `<span class="avatar cat-avatar ${size}" style="--c:${escapeHTML(cat?.color || '#8A8F98')}" aria-hidden="true">${icon(name, px)}</span>`;
}

/** Avatar com a cor da categoria em tom suave (fundo translúcido + inicial colorida). */
export function avatar(name, color, size = '', logo = null) {
  if (logo && /^data:image\//.test(logo)) {
    // A imagem vira o próprio fundo do avatar: o recorte arredondado fica limpo, sem camada atrás vazando nas bordas.
    return `<span class="avatar logo ${size}" style="background-image:url('${logo.replace(/'/g, '%27')}')" role="img" aria-label="${escapeHTML(name || '')}"></span>`;
  }
  return `<span class="avatar ${size}" style="--c:${escapeHTML(color)}">${escapeHTML(String(name || '?').charAt(0).toUpperCase())}</span>`;
}

/**
 * Converte a imagem escolhida em um ícone quadrado pequeno (corte central, 160×160 px, PNG),
 * pronto para guardar no aparelho. Fotos do iPhone (HEIC) chegam convertidas pelo Safari.
 */
export function imageToIcon(file, size = 160) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type || 'image/')) { reject(new Error('Escolha um arquivo de imagem.')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - side) / 2;
        const sy = (img.naturalHeight - side) / 2;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/png'));
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não foi possível ler essa imagem.')); };
    img.src = url;
  });
}

/** Transparência do vidro: 0 = bem transparente, 100 = colorido/sólido (como o controle do iOS 27). */
export function applyGlass(value) {
  const v = Math.max(0, Math.min(100, Number.isFinite(Number(value)) ? Number(value) : 55));
  document.documentElement.style.setProperty('--glass-alpha', (0.12 + (v / 100) * 0.68).toFixed(3));
}

/* ======================= Editor de ícone (enquadramento da logo) ======================= */

export function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Não foi possível ler essa imagem.'));
    img.src = src;
  });
}

/** Aplica zoom central a um ícone já salvo (usado para migrar logos antigas). */
export async function zoomDataUrl(src, factor = 1.12, size = 160) {
  const img = await loadImage(src);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  const d = size * factor;
  ctx.drawImage(img, (size - d) / 2, (size - d) / 2, d, d);
  return canvas.toDataURL('image/png');
}

/**
 * Abre o editor para enquadrar a imagem num quadrado (arrastar, pinça/zoom e cor de fundo).
 * `source` pode ser um File ou uma URL (data:). Resolve com o ícone PNG 160×160 ou null se cancelar.
 */
export function openLogoEditor(source) {
  return new Promise((resolve) => {
    const isFile = source instanceof Blob;
    const url = isFile ? URL.createObjectURL(source) : source;
    const OUT = 160;
    const st = { scale: 1, min: 1, max: 4, x: 0, y: 0, bg: 'transparent', w: 0, h: 0, S: 260 };

    const root = document.createElement('div');
    root.className = 'logo-editor';
    root.innerHTML = `
      <div class="le-backdrop"></div>
      <section class="le-panel glass" role="dialog" aria-modal="true" aria-label="Ajustar ícone">
        <header class="le-head">
          <button type="button" class="link" data-le="cancel">Cancelar</button>
          <strong>Ajustar ícone</strong>
          <button type="button" class="link strong" data-le="ok">Usar</button>
        </header>
        <div class="le-stage-wrap">
          <div class="le-stage" data-bg="transparent">
            <img class="le-img" alt="" draggable="false">
            <div class="le-mask" aria-hidden="true"></div>
          </div>
          <div class="le-side">
            <span class="label">Prévia</span>
            <canvas class="le-preview lg" width="88" height="88"></canvas>
            <canvas class="le-preview" width="56" height="56"></canvas>
          </div>
        </div>
        <p class="le-hint">Arraste para posicionar · use dois dedos ou o controle para o zoom</p>
        <div class="le-zoom">
          <span aria-hidden="true">−</span>
          <input type="range" class="range" min="0" max="1000" step="1" aria-label="Zoom">
          <span aria-hidden="true">+</span>
        </div>
        <div class="le-row">
          <span class="label">Fundo</span>
          <div class="segmented small">
            <button type="button" class="seg active" data-bg="transparent">Transparente</button>
            <button type="button" class="seg" data-bg="#ffffff">Branco</button>
            <button type="button" class="seg" data-bg="#000000">Preto</button>
          </div>
        </div>
        <div class="le-row actions">
          <button type="button" class="btn sm ghost" data-le="fit">Imagem inteira</button>
          <button type="button" class="btn sm ghost" data-le="fill">Preencher</button>
        </div>
      </section>`;
    document.body.appendChild(root);

    const stage = root.querySelector('.le-stage');
    const imgEl = root.querySelector('.le-img');
    const range = root.querySelector('input[type="range"]');
    const previews = [...root.querySelectorAll('.le-preview')];

    const toRange = (s) => Math.round((Math.log(s / st.min) / Math.log(st.max / st.min)) * 1000);
    const fromRange = (v) => st.min * Math.pow(st.max / st.min, v / 1000);
    const clamp = () => {
      const iw = st.w * st.scale;
      const ih = st.h * st.scale;
      const lx = Math.abs(iw - st.S) / 2;
      const ly = Math.abs(ih - st.S) / 2;
      st.x = Math.max(-lx, Math.min(lx, st.x));
      st.y = Math.max(-ly, Math.min(ly, st.y));
    };
    const draw = (ctx, size) => {
      const k = size / st.S;
      ctx.clearRect(0, 0, size, size);
      if (st.bg !== 'transparent') { ctx.fillStyle = st.bg; ctx.fillRect(0, 0, size, size); }
      const iw = st.w * st.scale * k;
      const ih = st.h * st.scale * k;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(imgEl, size / 2 + st.x * k - iw / 2, size / 2 + st.y * k - ih / 2, iw, ih);
    };
    const render = () => {
      clamp();
      imgEl.style.width = `${st.w * st.scale}px`;
      imgEl.style.height = `${st.h * st.scale}px`;
      imgEl.style.transform = `translate(calc(-50% + ${st.x}px), calc(-50% + ${st.y}px))`;
      stage.dataset.bg = st.bg;
      stage.style.setProperty('--le-bg', st.bg);
      previews.forEach((cv) => draw(cv.getContext('2d'), cv.width));
    };
    const setScale = (s, cx = 0, cy = 0) => {
      const ns = Math.max(st.min, Math.min(st.max, s));
      // Mantém o ponto sob os dedos no lugar ao dar zoom.
      st.x = cx - ((cx - st.x) * ns) / st.scale;
      st.y = cy - ((cy - st.y) * ns) / st.scale;
      st.scale = ns;
      range.value = String(toRange(ns));
      render();
    };

    imgEl.onload = () => {
      st.S = stage.clientWidth;
      st.w = imgEl.naturalWidth;
      st.h = imgEl.naturalHeight;
      const fit = st.S / Math.max(st.w, st.h);
      const fill = st.S / Math.min(st.w, st.h);
      st.min = fit * 0.5;
      st.max = fill * 5;
      st.fit = fit;
      st.fill = fill;
      // Imagens quase quadradas começam preenchendo o quadro; logos largas/altas começam inteiras.
      const ratio = st.w / st.h;
      st.scale = ratio > 0.8 && ratio < 1.25 ? fill : fit;
      range.value = String(toRange(st.scale));
      render();
    };
    imgEl.onerror = () => { close(null); toast('Não foi possível ler essa imagem.', 'error'); };
    imgEl.src = url;

    range.addEventListener('input', () => setScale(fromRange(Number(range.value))));

    /* Arrastar e pinça com Pointer Events */
    const pointers = new Map();
    let pinch = null;
    stage.addEventListener('pointerdown', (e) => {
      stage.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), scale: st.scale };
      }
    });
    stage.addEventListener('pointermove', (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const cur = { x: e.clientX, y: e.clientY };
      pointers.set(e.pointerId, cur);
      if (pointers.size === 2 && pinch) {
        const [a, b] = [...pointers.values()];
        const rect = stage.getBoundingClientRect();
        const cx = (a.x + b.x) / 2 - rect.left - rect.width / 2;
        const cy = (a.y + b.y) / 2 - rect.top - rect.height / 2;
        setScale(pinch.scale * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d), cx, cy);
      } else if (pointers.size === 1) {
        st.x += cur.x - prev.x;
        st.y += cur.y - prev.y;
        render();
      }
    });
    const up = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) pinch = null; };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      setScale(st.scale * (e.deltaY < 0 ? 1.06 : 1 / 1.06));
    }, { passive: false });

    const close = (result) => {
      if (isFile) URL.revokeObjectURL(url);
      root.classList.remove('open');
      setTimeout(() => root.remove(), 200);
      resolve(result);
    };
    root.addEventListener('click', (e) => {
      const bgBtn = e.target.closest('[data-bg]');
      if (bgBtn && bgBtn.classList.contains('seg')) {
        st.bg = bgBtn.dataset.bg;
        root.querySelectorAll('.seg[data-bg]').forEach((b) => b.classList.toggle('active', b === bgBtn));
        render();
        return;
      }
      const act = e.target.closest('[data-le]')?.dataset.le;
      if (act === 'cancel') close(null);
      else if (act === 'fit') { st.x = 0; st.y = 0; setScale(st.fit); }
      else if (act === 'fill') { st.x = 0; st.y = 0; setScale(st.fill); }
      else if (act === 'ok') {
        const cv = document.createElement('canvas');
        cv.width = OUT;
        cv.height = OUT;
        draw(cv.getContext('2d'), OUT);
        close(cv.toDataURL('image/png'));
      }
    });
    requestAnimationFrame(() => root.classList.add('open'));
  });
}
