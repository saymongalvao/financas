/* Ícones SVG em traço (24×24), consistentes em espessura e cantos. Usam currentColor. */
const wrap = (d, size = 20) =>
  `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

const PATHS = {
  home: '<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r=".6" fill="currentColor"/><circle cx="4" cy="12" r=".6" fill="currentColor"/><circle cx="4" cy="18" r=".6" fill="currentColor"/>',
  repeat: '<path d="M17 2.5 20.5 6 17 9.5"/><path d="M3.5 11.5V10a4 4 0 0 1 4-4h13"/><path d="M7 21.5 3.5 18 7 14.5"/><path d="M20.5 12.5V14a4 4 0 0 1-4 4h-13"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chevronLeft: '<path d="m14.5 6-6 6 6 6"/>',
  chevronRight: '<path d="m9.5 6 6 6-6 6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  pie: '<path d="M12 3.5a8.5 8.5 0 1 0 8.5 8.5H12z"/><path d="M15 3.8A8.5 8.5 0 0 1 20.2 9H15z"/>',
  bars: '<path d="M5 20V12M10 20V6M15 20v-9M20 20V9"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  wallet: '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16.5" height="11.5" rx="2.5"/><circle cx="16" cy="13.75" r="1.1" fill="currentColor"/>',
  receipt: '<path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z"/><path d="M9 8.5h6M9 12h6"/>',
  shield: '<path d="M12 3.5 5 6v5.5c0 4.3 3 7.6 7 9 4-1.4 7-4.7 7-9V6z"/><path d="m9 12 2 2 4-4"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 15.5V4.5M7 9l5-5 5 5M5 20h14"/>',
  alert: '<path d="M12 4 3 19.5h18z"/><path d="M12 10v4M12 17h.01"/>',
  trash: '<path d="M4.5 7h15M10 7V4.5h4V7M6.5 7l1 13h9l1-13"/>',
  pencil: '<path d="m15 5 4 4L8.5 19.5H4.5v-4z"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-.9.7-1.6 1.6-1.6h2.2a3.9 3.9 0 0 0 3.9-3.9c0-4-3.8-7.2-8.5-7.2z"/><circle cx="7.5" cy="11.5" r="1" fill="currentColor"/><circle cx="10.5" cy="7.5" r="1" fill="currentColor"/><circle cx="15" cy="8" r="1" fill="currentColor"/>',
  tag: '<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3-8.7 8.7z"/><circle cx="8" cy="8" r="1.3"/>',
  card: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/>',
  database: '<ellipse cx="12" cy="6" rx="7.5" ry="2.75"/><path d="M4.5 6v12c0 1.5 3.4 2.75 7.5 2.75s7.5-1.25 7.5-2.75V6M4.5 12c0 1.5 3.4 2.75 7.5 2.75s7.5-1.25 7.5-2.75"/>',
  moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  users: '<circle cx="9" cy="8" r="3.25"/><path d="M3 19.5c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5"/><path d="M16 4.9a3.25 3.25 0 0 1 0 6.2M18 14.3c1.8.7 3 2.6 3 5.2"/>',
  piggy: '<path d="M5 11a7 6 0 0 1 12.6-3.2L20 7v3.5l1 .5v3l-1.6.6A7 6 0 0 1 16 17.7V20h-3v-1.6a8 8 0 0 1-2 0V20H8v-2.6A6.2 6.2 0 0 1 5 11z"/><circle cx="15.5" cy="10.5" r=".9" fill="currentColor"/><path d="M9.5 7.5h3"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>'
};

export const icon = (name, size) => wrap(PATHS[name] || '', size);

/* Ícones de categoria (desenho próprio, genéricos) */
const CATEGORY_PATHS = {
  'cat-food': '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10"/><path d="M17 21V3c-2 1.5-3 4-3 7v3h3"/>',
  'cat-cart': '<circle cx="9" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/><path d="M3 4h2l2.2 11h10.6L20 7H6.2"/>',
  'cat-car': '<path d="M4.5 12.5 6.5 7h11l2 5.5"/><rect x="3" y="12" width="18" height="5" rx="1.5"/><path d="M6 17v2M18 17v2"/><circle cx="7" cy="14.5" r=".9" fill="currentColor"/><circle cx="17" cy="14.5" r=".9" fill="currentColor"/>',
  'cat-bus': '<rect x="5" y="3.5" width="14" height="14" rx="2.5"/><path d="M5 11h14M8 20.5v-3M16 20.5v-3"/><circle cx="8.5" cy="14.5" r=".9" fill="currentColor"/><circle cx="15.5" cy="14.5" r=".9" fill="currentColor"/>',
  'cat-fuel': '<path d="M5 20.5V5a1.5 1.5 0 0 1 1.5-1.5h6A1.5 1.5 0 0 1 14 5v15.5M3.5 20.5h12M5 10h9"/><path d="M14 8h2a1.5 1.5 0 0 1 1.5 1.5V16a1.5 1.5 0 0 0 3 0V8.5L18 6"/>',
  'cat-home': '<path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
  'cat-bolt': '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  'cat-tv': '<rect x="3" y="5" width="18" height="12" rx="2.5"/><path d="M8 21h8M10.5 9.2v4.6l4-2.3z"/>',
  'cat-health': '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.5 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/><path d="M7.5 12h2.5l1.2-2 1.8 4 1.2-2h2.3"/>',
  'cat-pill': '<rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="m10 10 4 4"/>',
  'cat-edu': '<path d="M2.5 9 12 4.5 21.5 9 12 13.5z"/><path d="M6.5 11v4.5c1.6 1.3 3.5 2 5.5 2s3.9-.7 5.5-2V11M21.5 9v5"/>',
  'cat-game': '<path d="M7 8h10a4 4 0 0 1 3.9 4.8l-.6 3A2.5 2.5 0 0 1 16 16.9L14.5 15h-5L8 16.9a2.5 2.5 0 0 1-4.3-1.1l-.6-3A4 4 0 0 1 7 8z"/><path d="M8 10.5v3M6.5 12h3"/><circle cx="16" cy="11" r=".9" fill="currentColor"/><circle cx="17.5" cy="13" r=".9" fill="currentColor"/>',
  'cat-drink': '<path d="M6 4h12l-1.5 7a4.5 4.5 0 0 1-9 0z"/><path d="M12 15.5V20M8.5 20h7"/>',
  'cat-coffee': '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3"/>',
  'cat-music': '<path d="M9 18V5.5l11-2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  'cat-bag': '<path d="M5 8h14l-1 12.5H6z"/><path d="M9 10V6.5a3 3 0 0 1 6 0V10"/>',
  'cat-shirt': '<path d="M8 4 3.5 6.5 5 11l2-1v10h10V10l2 1 1.5-4.5L16 4c-.8 1.5-2.2 2.3-4 2.3S8.8 5.5 8 4z"/>',
  'cat-gift': '<rect x="3.5" y="8" width="17" height="4" rx="1"/><path d="M5 12v8.5h14V12M12 8v12.5M12 8C10.5 5 7.5 4.5 7 6.5S9.5 8 12 8zm0 0c1.5-3 4.5-3.5 5-1.5S14.5 8 12 8z"/>',
  'cat-plane': '<path d="M21 4 3 11l7 2.5L12.5 21 21 4z"/><path d="m10 13.5 4.5-4.5"/>',
  'cat-paw': '<circle cx="6.5" cy="10.5" r="1.7"/><circle cx="17.5" cy="10.5" r="1.7"/><circle cx="9.5" cy="6.5" r="1.7"/><circle cx="14.5" cy="6.5" r="1.7"/><path d="M12 12c-3 0-5.5 3.5-5 6 .4 1.8 2.3 1.8 5 1.3 2.7.5 4.6.5 5-1.3.5-2.5-2-6-5-6z"/>',
  'cat-phone': '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  'cat-gym': '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  'cat-tool': '<path d="M14.5 6.5a4 4 0 0 0-5 5L4 17a2 2 0 0 0 3 3l5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z"/>',
  'cat-baby': '<circle cx="12" cy="9" r="5"/><path d="M10 9h.01M14 9h.01M10.5 11.2c.9.6 2.1.6 3 0M7 20c.8-2.5 2.8-4 5-4s4.2 1.5 5 4"/>',
  'cat-beauty': '<path d="M9 3h6v4H9zM10 7h4l1 3H9z"/><rect x="8" y="10" width="8" height="11" rx="1.5"/>',
  'cat-card': '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/>',
  'cat-tax': '<path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z"/><path d="M9 9l6 6M9.5 14.5h.01M14.5 9.5h.01"/>',
  'cat-other': '<circle cx="6" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18" cy="12" r="1.3" fill="currentColor"/>',
  'cat-salary': '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18"/>',
  'cat-laptop': '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M3 19h18l-1.5-4h-15z"/>',
  'cat-trend': '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  'cat-wallet': '<path d="M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3"/><rect x="4" y="8" width="16.5" height="11.5" rx="2.5"/><circle cx="16" cy="13.75" r="1.1" fill="currentColor"/>',
  'cat-plus': '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>'
};
Object.assign(PATHS, CATEGORY_PATHS);

/** Ícones oferecidos na galeria de categorias, com nome para acessibilidade. */
export const CATEGORY_ICONS = [
  ['cat-food', 'Refeição'], ['cat-cart', 'Mercado'], ['cat-coffee', 'Café'], ['cat-drink', 'Bebidas'],
  ['cat-car', 'Carro'], ['cat-bus', 'Ônibus'], ['cat-fuel', 'Combustível'], ['cat-plane', 'Viagem'],
  ['cat-home', 'Casa'], ['cat-bolt', 'Contas'], ['cat-phone', 'Celular'], ['cat-tool', 'Manutenção'],
  ['cat-tv', 'Assinaturas'], ['cat-music', 'Música'], ['cat-game', 'Lazer'], ['cat-gym', 'Academia'],
  ['cat-health', 'Saúde'], ['cat-pill', 'Farmácia'], ['cat-beauty', 'Beleza'], ['cat-baby', 'Filhos'],
  ['cat-edu', 'Educação'], ['cat-bag', 'Compras'], ['cat-shirt', 'Roupas'], ['cat-gift', 'Presentes'],
  ['cat-paw', 'Pets'], ['cat-card', 'Cartão'], ['cat-tax', 'Impostos'], ['cat-other', 'Outros'],
  ['cat-salary', 'Salário'], ['cat-laptop', 'Trabalho extra'], ['cat-trend', 'Rendimentos'], ['cat-wallet', 'Carteira'],
  ['cat-plus', 'Outras receitas']
];

/** Sugere um ícone pelo nome da categoria. */
export function guessCategoryIcon(name, kind = 'expense') {
  const n = String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const rules = [
    [/salari|pagamento|holerite/, 'cat-salary'], [/freela|extra|bico|servico/, 'cat-laptop'],
    [/rend|invest|juro|dividend/, 'cat-trend'], [/mercad|feira|hortifruti|atacad/, 'cat-cart'],
    [/aliment|comida|restaur|ifood|lanche|almoco|jantar|delivery/, 'cat-food'], [/cafe|padaria/, 'cat-coffee'],
    [/bar|bebida|cerveja|balada|festa/, 'cat-drink'], [/combust|gasolina|posto|etanol/, 'cat-fuel'],
    [/onibus|metro|passagem/, 'cat-bus'], [/uber|transporte|carro|moto|estacion|99/, 'cat-car'],
    [/viage|hotel|ferias|aereo/, 'cat-plane'], [/aluguel|casa|morad|condominio|apartamento/, 'cat-home'],
    [/luz|energia|agua|internet|gas|conta/, 'cat-bolt'], [/celular|telefone|plano/, 'cat-phone'],
    [/assinatura|streaming|netflix|spotify/, 'cat-tv'], [/music/, 'cat-music'],
    [/academia|gym|esporte|treino/, 'cat-gym'], [/farmac|remedio/, 'cat-pill'], [/saude|medic|dentista|exame|plano de saude/, 'cat-health'],
    [/beleza|cabelo|salao|barbe|cosmet/, 'cat-beauty'], [/filho|crianca|bebe|escola infantil/, 'cat-baby'],
    [/educa|curso|faculdade|escola|livro|estudo/, 'cat-edu'], [/lazer|jogo|game|cinema|show/, 'cat-game'],
    [/roupa|vestu|sapato|tenis/, 'cat-shirt'], [/presente|doacao/, 'cat-gift'], [/pet|cachorro|gato|veterin|racao/, 'cat-paw'],
    [/manuten|conserto|reforma/, 'cat-tool'], [/imposto|taxa|iptu|ipva|tarifa/, 'cat-tax'], [/compra|loja|shopping/, 'cat-bag'],
    [/cartao|fatura/, 'cat-card']
  ];
  const hit = rules.find(([re]) => re.test(n));
  return hit ? hit[1] : kind === 'income' ? 'cat-plus' : 'cat-other';
}
