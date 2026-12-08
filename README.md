# Mute & Minimize Ads for Twitch

Quando um anúncio começa na Twitch, a extensão **muta o AD** e **inverte o
layout do player**: a stream ao vivo (aquele mini-player que a Twitch joga no
canto durante o ad) assume a área principal, e o **AD vira o quadradinho no
canto superior**, em cima do chat.

Quando o ad acaba, o layout volta sozinho ao normal.

Ela **não bloqueia, não pula e não encurta** anúncio nenhum — o ad roda inteiro,
só que mutado e fora do caminho.

## Instalar

### Brave / Chrome / Edge

1. Abra `brave://extensions` (ou `chrome://extensions`).
2. Ligue o **Modo de desenvolvedor** (canto superior direito).
3. **Carregar sem compactação** → selecione esta pasta.

Depois de editar qualquer arquivo, clique no botão de recarregar do card da
extensão e dê F5 na aba da Twitch.

### Firefox

1. Abra `about:debugging#/runtime/this-firefox`.
2. **Carregar extensão temporária** → selecione o `manifest.json`.

Instalação temporária some ao fechar o Firefox. Pra ficar permanente é preciso
assinar o pacote no addons.mozilla.org.

## Popup

- **Liga/desliga** geral.
- **Canto do AD**: superior/inferior × esquerdo/direito.
- **Tamanho do AD**: 10% a 45% da largura do player.
- **Tirar o mudo da stream durante o AD**: desligado por padrão. O AD fica
  sempre mutado e não há restauração automática de volume.

Clicar no quadradinho do AD devolve ele ao tamanho normal; clicar de novo manda
de volta pro canto.

## Build

```sh
node scripts/make-icons.mjs   # regera os PNGs de icone (so quando mudar a arte)
node scripts/build.mjs        # gera dist/chrome-<versao>.zip e dist/firefox-<versao>.zip
```

Não há dependências: só Node. O `build.mjs` remove a chave
`browser_specific_settings` do pacote do Chrome e mantém no do Firefox. O zip é
escrito por [scripts/zip.mjs](scripts/zip.mjs) em vez do `Compress-Archive`,
que no Windows PowerShell 5.1 grava `\` nos nomes das entradas e faz a Chrome
Web Store rejeitar o pacote.

## Publicar

A cópia completa da listagem (nome, descrições, justificativa de permissões,
propósito único, passo a passo do upload) está em
[STORE-LISTING.md](STORE-LISTING.md). Política de privacidade em
[PRIVACY.md](PRIVACY.md).

## Como funciona (e os limites disso)

| Arquivo | Papel |
| --- | --- |
| [manifest.json](manifest.json) | MV3, serve Chromium e Firefox a partir da mesma fonte |
| [content/content.js](content/content.js) | detecção do ad, mute e troca de layout |
| [content/content.css](content/content.css) | o layout invertido em si |
| [popup/](popup/popup.html) | tela de configuração |
| [scripts/](scripts/build.mjs) | geração de ícones e empacotamento |

A detecção procura, a cada mutação do DOM (e num tick de 1s como rede de
segurança), os marcadores de anúncio da Twitch e o mini-player
*picture-by-picture*. A troca de layout é feita com classes CSS e `!important`,
porque o player aplica estilo inline próprio.

Dois limites importantes:

1. **A troca só é possível quando a Twitch mantém a stream rodando durante o
   ad** (ads de *picture-by-picture*). Em ads em que a stream é realmente
   interrompida não existe vídeo ao vivo pra promover — nesses casos o AD é
   mutado, mas o layout fica como a Twitch deixou.
2. **Os seletores do player quebram quando a Twitch mexe no DOM.** Eles estão
   concentrados nas listas `AD_SIGNAL_SELECTORS` e `PBYP_SELECTORS` no topo do
   [content.js](content/content.js) — quando parar de funcionar, é só
   acrescentar o seletor novo na lista certa.

Nota sobre o Brave: o Brave Shields já derruba parte dos ads da Twitch por
conta própria. Quando ele derruba, não há ad e a extensão não faz nada — que é
o resultado desejado.

## Licença

[MIT](LICENSE). Não é um produto oficial da Twitch e não tem vínculo com a
Twitch Interactive, Inc.
