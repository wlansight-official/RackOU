# RackÓU v1.0.0 — Como Rodar Localmente no Laptop

Projeto completo do **RackÓU** (Web + TypeScript + Capacitor 8 Android API 36 + Assets Play Store + Testes).

## Pré-requisitos
- **Node.js 22+** instalado no seu laptop ([nodejs.org](https://nodejs.org))

---

## Opção 1 — Modo Completo com Vite (Recomendado no Laptop)

Abra a pasta `rackou` no Antigravity / terminal e rode:

```bash
npm install
npm run dev
```

Depois abra no navegador o endereço mostrado no terminal (padrão: `http://127.0.0.1:5173`).
*(Dica: no navegador, aperte `F12` → ícone de celular para testar em formato mobile `390×844`!)*

### Outros comandos úteis
- **Rodar testes do motor (sem internet):**
  ```bash
  node --experimental-strip-types scripts/verify-engine-offline.mjs
  ```
- **Gerar build de produção web (`dist/`):**
  ```bash
  npm run build
  ```
- **Sincronizar `app.config.json` (nome, e-mail, package ID, AdMob):**
  ```bash
  npm run sync:config
  ```
- **Gerar projeto Android (quando quiser abrir no Android Studio):**
  ```bash
  npm run build
  npx cap sync android
  npx cap open android
  ```

---

## Opção 2 — Rodar Instantaneamente SEM `npm install` (Node 22 puro)

Se quiser abrir imediatamente sem baixar nada:

```bash
node scripts/offline-preview-server.mjs
```

E abra no navegador: `http://127.0.0.1:4173`

---

## Estrutura Principal de Arquivos
- `app.config.json` — Configuração única (estúdio, e-mail, package ID, versão, AdMob e SKUs).
- `src/data/` — 24 peças (`catalog.ts`), 10 missões (`missions.ts`), Cofre (`vaultShop.ts`), Museu (`museum.ts`) e traduções PT-BR/EN-US (`i18n/`).
- `src/engine/simulation.ts` — Motor de simulação (espaço U, peso, rede, energia A+B, temperatura, Liquid Cooling e 5 Parafusos de Ouro).
- `src/services/` — Save offline/JSON (`storage.ts`), música/SFX chiptune (`audio.ts`), monetização (`monetization.ts`) e Cartão de Rack PNG (`rackCard.ts`).
- `src/ui/` — Interface mobile pixel art (`app.ts`) e ícones/sprites SVG (`icons.ts`).
- `public/` e `store-assets/` — Logo oficial, ícones remediados e Feature Graphic `1024×500`.
- `android/` — Projeto Capacitor 8 (API 36) + plugin nativo `RackouBillingPlugin.kt` (Google Play Billing 8+).
- `docs/` — Política de Privacidade e Termos de Serviço em HTML.
- `PLAY_STORE_GUIDE.md` — Guia passo a passo para quando decidir publicar na Google Play Store.
