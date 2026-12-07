# Finanças — PWA de controle financeiro pessoal (iPhone)

App 100% offline: assinaturas recorrentes, lançamentos (únicos ou parcelados), dashboard e backup JSON/CSV.
Sem servidor, sem build, sem dependências: HTML + JavaScript (módulos ES) + CSS próprio, dados no IndexedDB do aparelho.

## Estrutura

```
financas-pwa/
├── index.html            # Shell do app, meta tags do iOS, barra de abas
├── manifest.json         # Metadados de instalação (nome, ícones, standalone)
├── sw.js                 # Service Worker: cache do app para uso offline
├── css/styles.css        # Tema escuro/claro, safe areas, componentes
├── icons/                # Ícones 180/192/512 (+ maskable)
└── js/
    ├── app.js            # Inicialização, rotas (#/inicio, #/gastos…), tema, SW
    ├── db.js             # Wrapper do IndexedDB
    ├── store.js          # Estado, regras de negócio e cálculos
    ├── utils.js          # Moeda BRL, datas, parsing
    ├── ui.js             # Bottom sheet, toast, chips, campo monetário
    ├── icons.js          # Ícones SVG em traço (consistentes)
    ├── forms.js          # Formulários de lançamento e assinatura
    ├── backup.js         # Exportar/importar JSON e CSV
    └── views/            # dashboard, transactions, subscriptions, settings
```

## Design (v2)

- Tokens em `css/styles.css` (seção 1): superfícies grafite em camadas (`--bg`, `--surface`, `--surface-2`, `--surface-3`), bordas de baixo contraste (`--line`), um único accent (`--accent`) e semânticas contidas (`--pos`, `--neg`, `--warn`).
- Layout em container de 480px; em telas ≥ 560px a barra de abas vira um dock flutuante e, em ≥ 768px, os formulários abrem como diálogo central.
- Todos os valores usam `tabular-nums`.

## Rodar localmente

```bash
cd financas-pwa
python3 -m http.server 8080      # Windows: py -m http.server 8080  ·  ou: npx serve .
```
Abra http://localhost:8080. (Não abra o index.html direto do disco: módulos ES e Service Worker exigem HTTP.)

## Publicar grátis (HTTPS é obrigatório para o modo offline no iPhone)

**GitHub Pages**
1. Crie um repositório e envie o conteúdo desta pasta para a raiz.
2. Settings → Pages → Source: *Deploy from a branch* → `main` / `(root)` → Save.
3. Acesse `https://SEU-USUARIO.github.io/NOME-DO-REPO/`.

**Vercel**: `npx vercel` dentro da pasta (sem framework, sem build) ou importe o repositório no painel.

**Netlify Drop**: arraste a pasta em https://app.netlify.com/drop.

> Rede local (http://IP-do-PC:8080) funciona para testar a interface, mas o iOS só ativa o Service Worker em HTTPS — então o modo offline não funciona assim.

## Instalar no iPhone

1. Abra a URL HTTPS no **Safari**.
2. Toque em **Compartilhar** → **Adicionar à Tela de Início** → **Adicionar**.
3. Abra pelo ícone (tela cheia). Depois da primeira abertura, funciona sem internet.

## Backup (importante)

O iOS pode apagar dados de sites não usados por muito tempo. Instalado na Tela de Início o risco cai bastante, mas:
- Ajustes → **Exportar backup completo (JSON)** → *Salvar em Arquivos* → iCloud Drive.
- Para restaurar: Ajustes → **Importar arquivo** → escolha o .json (substitui tudo).
- CSV (separador `;`, abre direto no Excel/Numbers) serve para planilhas e pode ser importado para acrescentar registros.
- O app avisa na tela inicial quando o último backup tem mais de 7 dias.

## Atualizar o app

Edite, faça commit/push (ou publique de novo). Com internet, o app já abre a versão nova na próxima vez — não precisa mudar `CACHE_VERSION` (só ao adicionar ou remover arquivos da lista `ASSETS` em `sw.js`).
