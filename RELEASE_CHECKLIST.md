# Checklist de Release — RackÓU

Use este passo a passo sempre que for lançar uma nova atualização do **RackÓU** na Google Play Store.

## 1. Atualizar versão em 1 único lugar
1. Abra o arquivo `app.config.json` na raiz do projeto.
2. Aumente o **`versionCode`** em `+1` (ex.: de `1` para `2` — obrigatório na Play Store para cada novo envio!).
3. Atualize o **`versionName`** (ex.: `"1.0.1"` para correções, `"1.1.0"` para novidades).
4. Se for gerar a versão final da loja, confira se `admob.useProductionIds` está `true` com seus IDs reais do AdMob.

## 2. Sincronizar configurações
No terminal (dentro da pasta do projeto), rode:
```powershell
npm.cmd run sync:config
```
Isso atualiza automaticamente `package.json`, `capacitor.config.ts`, `index.html`, `android/app/build.gradle`, `strings.xml` e `AndroidManifest.xml`.

## 3. Rodar todos os testes antes de subir
```powershell
npm.cmd run build
npm.cmd run test:unit
node --experimental-strip-types scripts/verify-engine-offline.mjs
npm.cmd run test:e2e
```

## 4. Documentar e enviar para o GitHub
1. Atualize o `CHANGELOG.md` listando o que entrou na nova versão.
2. Envie as alterações para a branch `main` no GitHub (`git add .`, `git commit -m "chore: release vX.Y.Z"`, `git push`).
3. O **GitHub Actions** (`.github/workflows/android-release.yml`) vai rodar automaticamente e gerar:
   - `rackou-debug-apk` (para testar no celular antes de publicar)
   - `rackou-playstore-aab` (arquivo `.aab` assinado para subir na Google Play Console)
