# Guia Passo a Passo — Publicar e Monetizar o **RackÓU** na Google Play Store

Este guia foi escrito para você publicar o **RackÓU v1.0.0** na Google Play Store **sem precisar programar**, usando o botão de build automático do GitHub Actions já configurado no projeto.

---

## 1. Onde alterar seus dados antes da publicação (1 único arquivo)

Abra o arquivo **`app.config.json`** na raiz do projeto `rackou/`. Tudo está centralizado ali:
- `studioName`: `"WLAN Sight"` (ou o nome do seu novo estúdio/domínio)
- `supportEmail`: `"support@wlansight.com"`
- `packageId`: `"com.wlansight.rackou"` — **ATENÇÃO:** o `packageId` não pode ser alterado depois do primeiro envio à Play Store! Se for comprar um domínio novo, atualize aqui *antes* do primeiro upload.
- `admob.prodAppId` e `admob.prodRewardedUnitId`: cole seus IDs reais criados no [Google AdMob](https://admob.google.com) e mude `useProductionIds` para `true` apenas quando for gerar a versão final da loja (em testes, deixe `false` para usar os IDs oficiais de teste do Google e proteger sua conta AdMob!).

---

## 2. Gerar o `.apk` de teste e o `.aab` da Play Store com 1 clique (GitHub Actions)

1. Crie um repositório (pode ser **Privado**) no [GitHub](https://github.com) e suba a pasta `rackou/`.
2. Na aba **Actions** do seu repositório, clique em **"Build Android APK & Play Store AAB"** → **"Run workflow"**.
3. Em cerca de 4 minutos, baixe o artefato **`rackou-debug-apk`** na página da execução e instale no seu celular Android para testar!

### Para gerar o `.aab` assinado (obrigatório na Play Store)
1. Gere uma chave de assinatura (Keystore) uma única vez no terminal (guarde o arquivo `.keystore` e as senhas em local seguro — se perder, não conseguirá atualizar o app!):
   ```bash
   keytool -genkey -v -keystore rackou-release.keystore -alias rackou -keyalg RSA -keysize 2048 -validity 10000
   base64 -w 0 rackou-release.keystore > keystore_base64.txt
   ```
2. No GitHub, vá em **Settings → Secrets and variables → Actions → New repository secret** e crie 4 segredos:
   - `RACKOU_KEYSTORE_BASE64`: conteúdo inteiro de `keystore_base64.txt`
   - `RACKOU_KEYSTORE_PASSWORD`: senha da keystore
   - `RACKOU_KEY_ALIAS`: `rackou`
   - `RACKOU_KEY_PASSWORD`: senha da chave
3. Rode o workflow novamente — agora ele vai gerar automaticamente o arquivo **`rackou-playstore-aab`** (`app-release.aab`) pronto para subir na Google Play Console!

---

## 3. Hospedar Política de Privacidade e Termos (Grátis)

As páginas públicas já estão prontas em `docs/privacy-policy.html` e `docs/terms-of-service.html`.
1. No GitHub, vá em **Settings → Pages**.
2. Em *Branch*, escolha `main` e a pasta `/docs`, depois salve.
3. Suas URLs oficiais ficarão no ar automaticamente (ex.: `https://seuusuario.github.io/rackou/privacy-policy.html`) — cole essa URL na Google Play Console e em `app.config.json`.

---

## 4. Assets prontos para subir na Ficha da Loja (Google Play Console)

Todos os arquivos já foram corrigidos e validados na pasta **`store-assets/`**:
- **Ícone do App (512×512 full-bleed):** `store-assets/play-store-icon-512.png`
- **Gráfico de Recursos (Feature Graphic 1024×500):** `store-assets/feature-graphic-1024x500.png`
- **Ícones adaptativos Android (`mipmap-*`):** já instalados em `android/app/src/main/res/`!

---

## 5. Configurar Monetização (AdMob + Google Play Billing 8+)

### 5.1 Produtos de Compra Única (Play Console → Monetização → Produtos no app)
Crie exatamente estes **3 produtos não consumíveis** com os mesmos IDs do código:
1. **`rackou_sysadmin_pro`** — *SysAdmin Pro (Vitalício)* — Sugestão: `R\$ 19,90` / `US\$ 3.99`
2. **`rackou_pack_cables_neon`** — *Pacote Cabos Neon* — Sugestão: `R\$ 4,90` / `US\$ 0.99`
3. **`rackou_theme_retro`** — *Tema Retrô CRT & Âmbar* — Sugestão: `R\$ 9,90` / `US\$ 1.99`

### 5.2 Anúncios Recompensados (Google AdMob)
1. Crie o app Android no AdMob e crie **1 Bloco de Anúncios do tipo Premiado (Rewarded)**.
2. Copie o **ID do App** (`ca-app-pub-...~...`) e o **ID do Bloco Premiado** (`ca-app-pub-.../...`) para `app.config.json`.
3. No AdMob → **Privacidade e mensagens**, ative a mensagem de consentimento europeia/LGPD (**Google UMP**) — o app já tem o botão *Preferências de Anúncios (UMP)* nas Configurações.

---

## 6. Segurança dos Dados (Data Safety) — Respostas Prontas

Como a v1.0 usa **save 100% local offline** + **AdMob Rewarded** + **Play Billing**:
- **Coleta ou compartilha dados de usuário?** **Sim** (via SDKs do Google: AdMob/UMP e Play Billing).
- **Tipos declarados:**
  - *IDs do dispositivo ou outros IDs* (`AD_ID` — para publicidade/análise de fraude do AdMob).
  - *Histórico de compras* (gerenciado pelo Google Play Billing para restaurar compras).
  - *Interações com o app / Diagnósticos* (SDK AdMob).
- **Dados criptografados em trânsito?** **Sim** (HTTPS/TLS).
- **O app exige criação de conta?** **Não.**

---

## 7. Requisito Obrigatório da Conta Pessoal — Teste Fechado (12 testadores / 14 dias)

Como sua conta na Google Play Console é **Pessoal**, o Google exige antes de liberar para Produção:
1. Suba o `app-release.aab` na trilha **Teste fechado (Closed testing)**.
2. Crie uma lista de e-mails com **pelo menos 15 a 20 amigos/colegas de TI** (sempre convide acima de 12 para ter margem caso alguém desinstale!).
3. Envie o link oficial de adesão (*opt-in*) e peça que eles instalem o app e mantenham instalado por **14 dias contínuos** abrindo o jogo algumas vezes.
4. No 15º dia, o botão **Solicitar acesso à produção** é liberado na Play Console — responda o questionário curto sobre os feedbacks recebidos e publique oficialmente o **RackÓU**!
