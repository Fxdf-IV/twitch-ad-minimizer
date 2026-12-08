# Política de privacidade — Mute & Minimize Ads for Twitch

Última atualização: 8 de dezembro de 2026.

## Resumo

Esta extensão **não coleta, não transmite e não vende nenhum dado**. Não existe
servidor, backend, analytics, telemetria ou rede envolvida de qualquer forma.

## Dados armazenados

A extensão guarda apenas as suas preferências de uso:

- se ela está ligada ou desligada;
- o canto do player onde o anúncio minimizado aparece;
- o tamanho do anúncio minimizado;
- se a stream ao vivo deve ficar sem mudo durante o anúncio.

Esses valores ficam no armazenamento da própria extensão (`chrome.storage.sync`)
e, se você tiver a sincronização do navegador ativada, são sincronizados pelo
seu navegador entre os seus dispositivos — pelo mecanismo do navegador, nunca
por um servidor desta extensão. Desinstalar a extensão apaga esses valores.

## Acesso a páginas

A extensão roda exclusivamente em páginas de `twitch.tv`, declarado no manifesto
como `*://*.twitch.tv/*`. Nessas páginas ela apenas lê a estrutura do player pra
saber se um anúncio está em exibição e altera o posicionamento e o áudio do
vídeo. Ela não lê o seu chat, não lê suas credenciais, não lê cookies e não
acessa nenhum outro site.

## Código remoto

Nenhum. Todo o código executado está dentro do pacote da extensão e pode ser
auditado em https://github.com/Fxdf-IV/twitch-ad-minimizer

## Contato

Abra uma issue em https://github.com/Fxdf-IV/twitch-ad-minimizer/issues
