# Mute & Minimize Ads for Twitch

Quando um anúncio começa na Twitch, a extensão **muta o AD** e **manda ele pro
quadradinho no canto do player**. Quando o ad acaba, tudo volta sozinho ao
normal.

São dois modos, escolhidos automaticamente conforme o tipo de ad:

| Modo | Quando | O que acontece |
| --- | --- | --- |
| `swap` | A Twitch mantém a stream rodando num mini-player *picture-by-picture* | A stream ao vivo assume a área principal e só o AD fica no canto |
| `minimize` | A Twitch interrompe a stream (ad server-side) | Abre o player oficial de embed do mesmo canal por trás do AD, pra live continuar rodando. Se o embed não subir, mostra um aviso |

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

O deploy é automático: quando a versão do `manifest.json` muda na `main`, o
workflow [publish.yml](.github/workflows/publish.yml) empacota, sobe pra Chrome
Web Store, publica e cria a release. A configuração dos secrets está em
[docs/DEPLOY.md](docs/DEPLOY.md).

A cópia da listagem (nome, descrições, justificativa de permissões, propósito
único) está em [STORE-LISTING.md](STORE-LISTING.md) — essa parte continua sendo
editada à mão no dashboard, a API só troca o pacote. Política de privacidade em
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

Pra investigar quando algo não funciona, ligue o modo debug no console da aba
da Twitch e recarregue:

```js
localStorage.setItem("tam-debug", "1");
```

A cada ad detectado o console passa a mostrar qual seletor casou, quantos
`<video>` existem no player, se o mini-player da stream foi encontrado e qual
modo foi escolhido.

Dois limites importantes:

1. **O modo `swap` só é possível quando a Twitch mantém a stream rodando**
   durante o ad. Em ads server-side a transmissão é realmente interrompida e
   não existe vídeo ao vivo pra promover — daí o modo `minimize`.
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
