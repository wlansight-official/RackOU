# Como Coletar Logs de Erro no Android (`adb logcat`)

Se algum jogador relatar um travamento ou se você mesmo encontrar um bug no celular durante um teste, siga estes passos simples para capturar o log técnico e anexar na Issue do GitHub.

## 1. Ativar a Depuração USB no Celular
1. No celular Android, abra **Configurações → Sobre o telefone**.
2. Toque **7 vezes** seguidas em **Número da versão** (até aparecer *"Você agora é um desenvolvedor"*).
3. Volte em **Configurações → Sistema → Opções do desenvolvedor**.
4. Ative **Depuração USB**.
5. Conecte o celular no laptop com o cabo USB e toque em **Permitir** na janela que aparecer na tela do celular.

## 2. Capturar apenas os logs do RackÓU (Windows PowerShell)
Abra o terminal no laptop e rode:

```powershell
# 1. Confirma que o celular foi reconhecido
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" devices

# 2. Limpa logs antigos e grava apenas logs do Capacitor, RackouBilling e erros fatais
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" logcat -c
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" logcat -v time Capacitor:V RackouBilling:V AndroidRuntime:E *:S > rackou-log.txt
```

3. Reproduza o erro no celular.
4. Volte no terminal e aperte **`Ctrl + C`** para parar a gravação.
5. O arquivo `rackou-log.txt` estará salvo na pasta atual — abra ou anexe na Issue do GitHub!
