# Changelog — RackÓU

Todas as mudanças notáveis deste projeto serão documentadas neste arquivo.
O formato segue o padrão [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o versionamento segue `app.config.json`.

## [1.0.0] - 2026-12-06

### Adicionado
- Campanha completa Temporada 1 com **10 missões (M1–M10)** distribuídas em 5 Eras (Escritório → Empresa → CPD Corporativo → Cloud Regional → Data Center de IA).
- Catálogo com **24 equipamentos** (rede, servidores, GPU IA, energia A+B, guias de cabo e refrigeração líquida CDU).
- Simulador físico em 3 camadas (**REDE**, **ENERGIA**, **AR Q/F**) com validação educacional de topologia, redundância A+B, sobrecarga de PDU e temperatura.
- Sistema de avaliação com **5 Parafusos de Ouro**, notas **C / B / A / S**, modos **Zen**, **Padrão** e **Plantão (+50%)**, Cofre da Empresa, Museu de Relíquias e exportação de Cartão de Rack em PNG.
- Modo **Sandbox Livre** (6U a 26U, single ou dual-rack).
- Suporte bilíngue completo (**PT-BR** e **EN-US**) com zero emojis Unicode e trilha/SFX chiptune sintetizada offline.
- Monetização ética: anúncios recompensados **100% opt-in** (AdMob + UMP LGPD/GDPR) e compras únicas opcionais via **Google Play Billing 8+** (`RackouBillingPlugin.kt`).

### Corrigido na Auditoria Pré-Release
- Corrigida referência `CATALOG_LIST` no inventário do modo Sandbox (`src/ui/app.ts`).
- Alinhados os IDs das 6 conquistas entre `src/services/storage.ts` e `src/data/museum.ts`.
- Atualizada a ponte nativa de AdMob/UMP e `RackouBilling` para o padrão oficial do **Capacitor 8** (`registerPlugin` e `@capacitor-community/admob`).
- Adicionado tratamento do botão **Voltar** físico do Android, pausa automática da música ao minimizar o app e espaçamento de **Safe Area** para Android API 36 (Edge-to-Edge).
- Adicionado timeout de crise interativa (M8/M10), fixação da barra de navegação em telas pequenas (`360×740`) e limpeza de timers ao trocar de aba.
- Corrigida compatibilidade dos scripts e testes E2E no Windows e no CI.
