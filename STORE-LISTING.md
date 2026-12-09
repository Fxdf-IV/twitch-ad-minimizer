# Cópia pronta pra listagem na Chrome Web Store

Cole cada bloco no campo correspondente do Developer Dashboard.
Idioma padrão sugerido da listagem: **Português (Brasil)**.

---

## Nome (máx. 75 caracteres)

```
Mute & Minimize Ads for Twitch
```

> Por que não "AdBlock Minimizer": "AdBlock" e "Adblock Plus" são marcas
> registradas de terceiros e a política de Spam e Práticas Enganosas da loja
> derruba nomes que imitem marca. Além disso a extensão não bloqueia anúncio —
> prometer "block" no nome gera avaliação negativa de quem esperava bloqueio.
> O nome escolhido carrega os termos que as pessoas de fato buscam ("mute",
> "ads", "twitch") e usa o padrão "for Twitch", aceito pra marca de terceiro.

## Descrição curta (máx. 132 caracteres)

```
Muta o anúncio da Twitch e minimiza ele num canto do player. Quando dá, devolve a stream ao vivo pra área principal.
```

## Descrição detalhada

```
Anúncio na Twitch não precisa tomar a tela inteira e o seu áudio.

Assim que um anúncio começa, esta extensão faz duas coisas automaticamente:

• Muta o anúncio.
• Minimiza o anúncio num quadradinho no canto do player, liberando a tela.

Quando a Twitch mantém a transmissão rodando durante o intervalo (os anúncios
do tipo "picture-by-picture"), a extensão vai além e inverte o layout: a
stream ao vivo assume a área principal e só o anúncio fica no cantinho. Nos
anúncios em que a transmissão é realmente interrompida, a área principal
mostra um aviso de que a stream já volta.

Quando o anúncio acaba, tudo volta ao normal sozinho. Você não precisa clicar
em nada.

CONFIGURAÇÕES (clique no ícone da extensão)

• Liga/desliga geral.
• Canto onde o anúncio fica: superior ou inferior, esquerdo ou direito.
• Tamanho do anúncio minimizado: de 10% a 45% da largura do player.
• Opção de tirar o mudo da stream ao vivo durante o anúncio.

Clicar no quadradinho do anúncio devolve ele ao tamanho normal, caso você
queira ver o que está passando. Clicar de novo manda ele pro canto outra vez.

CONTINUAR VENDO A LIVE DURANTE O ANÚNCIO

Em alguns intervalos a Twitch interrompe a transmissão e não há o que mostrar.
Nesses casos a extensão abre o player oficial de embed da Twitch
(player.twitch.tv) do mesmo canal, atrás do anúncio, para que você continue
vendo a live. O anúncio segue tocando normalmente no quadradinho do canto.
Isso consome dados em dobro durante o intervalo, então é uma opção que pode
ser desligada nas configurações.

O QUE ESTA EXTENSÃO NÃO FAZ

Ela não bloqueia, pula nem encurta anúncios. O anúncio roda inteiro e
normalmente — ele só fica mutado e fora do seu caminho. Nenhuma receita de
anunciante ou de streamer é afetada.

PRIVACIDADE

Nenhum dado é coletado, nenhum dado sai do seu navegador e não há servidor
nenhum envolvido. Suas preferências ficam no armazenamento da própria extensão.
Código-fonte aberto: https://github.com/Fxdf-IV/twitch-ad-minimizer

Não é um produto oficial da Twitch e não tem qualquer vínculo com a Twitch
Interactive, Inc.
```

## Categoria

`Entertainment` (alternativa razoável: `Tools`)

## Single purpose (propósito único)

```
Mutar e minimizar o anúncio exibido no player da Twitch durante um intervalo
comercial, reposicionando-o em um canto do player enquanto o intervalo dura e
mantendo a transmissão ao vivo visível na área principal, seja pelo mini-player
da própria Twitch ou pelo player oficial de embed do mesmo canal. O anúncio
continua sendo reproduzido integralmente; a extensão não bloqueia, não pula e
não encurta anúncios.
```

## Justificativa das permissões

| Item | Justificativa pra colar |
| --- | --- |
| `storage` | `Armazena localmente as preferências do usuário (ligado/desligado, canto, tamanho do anúncio minimizado, se a stream deve ser desmutada e se o painel de diagnóstico aparece). Nenhum dado é enviado pra fora do navegador.` |
| `*://*.twitch.tv/*` | `A extensão precisa rodar dentro das páginas da Twitch para detectar quando um anúncio começa e para alterar o layout do player de vídeo. Ela não atua em nenhum outro site.` |
| `declarativeNetRequestWithHostAccess` | `Uma única regra estática remove os cabeçalhos X-Frame-Options e Content-Security-Policy das respostas de player.twitch.tv, e apenas quando elas são carregadas como iframe. Sem isso o player oficial de embed da própria Twitch se recusa a ser exibido dentro de twitch.tv, o que impede o recurso de continuar mostrando a transmissão ao vivo durante o intervalo comercial. A regra não se aplica a nenhum outro domínio nem a nenhum outro tipo de requisição, e a extensão não bloqueia, redireciona nem inspeciona tráfego.` |
| Código remoto | `Não. Todo o código está incluído no pacote.` |

## Práticas de privacidade (aba "Privacy")

Marque **nenhuma** categoria de coleta de dados e certifique as três
declarações finais. Política de privacidade:

```
https://github.com/Fxdf-IV/twitch-ad-minimizer/blob/main/PRIVACY.md
```

## Imagens que você precisa produzir

A Google exige pelo menos um screenshot, e o print tem que mostrar a extensão
funcionando de verdade — mockup ou arte inventada é motivo de rejeição. É a
única peça que eu não consigo gerar daqui, porque depende de capturar um
intervalo comercial real na sua conta.

| Peça | Tamanho | Obrigatória |
| --- | --- | --- |
| Screenshot | 1280x800 (ou 640x400) | Sim, mínimo 1, até 5 |
| Ícone da loja | 128x128 | Já incluído (`icons/icon-128.png`) |
| Small promo tile | 440x280 | Opcional |
| Marquee promo tile | 1400x560 | Opcional |

Sugestão dos prints: (1) player com o anúncio já minimizado no canto e a stream
grande — o print principal; (2) o popup de configurações aberto.

## Passo a passo do upload

1. Abra o [Developer Dashboard](https://chrome.google.com/webstore/devconsole/f0d92607-ffcc-4395-921d-484160c0b73f).
2. **Novo item** → envie `dist/chrome-1.0.0.zip`.
3. Preencha **Store listing** com os blocos acima e suba os screenshots.
4. Em **Privacy practices**, cole o propósito único e as justificativas.
5. Em **Distribution**, escolha **Public** e as regiões.
6. **Submit for review**. Público costuma levar de alguns dias a ~2 semanas.
