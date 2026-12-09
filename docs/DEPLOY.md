# Deploy automático na Chrome Web Store

O workflow [publish.yml](../.github/workflows/publish.yml) publica sozinho
quando a versão do `manifest.json` muda na `main`. Commits que não mexem na
versão não disparam nada — dá pra empurrar README e refactor à vontade sem
gastar uma submissão de review.

Fluxo de trabalho depois de configurado:

```sh
# edita o código, bumpa a versão
git commit -am "..." && git push
# o workflow empacota, sobe pra loja, publica, cria a tag e a release
```

A configuração abaixo é feita **uma vez**. Precisa da sua conta Google, então
é você quem executa — eu não tenho acesso a ela.

## 1. Projeto no Google Cloud e API ligada

1. Abra o [Google Cloud Console](https://console.cloud.google.com/) e crie um
   projeto (nome livre, ex. `cws-deploy`).
2. Ative a **Chrome Web Store API**:
   [console.cloud.google.com/apis/library/chromewebstore.googleapis.com](https://console.cloud.google.com/apis/library/chromewebstore.googleapis.com)

## 2. Tela de consentimento

Em **APIs e serviços → Tela de permissão OAuth**:

- Tipo: **Externo**.
- Preencha nome do app e e-mail de contato.
- Em **Usuários de teste**, adicione o seu próprio e-mail (o mesmo da conta de
  desenvolvedor da loja). Sem isso o passo 4 falha.
- Não precisa publicar a tela nem passar por verificação: ela só serve pra
  você autorizar a si mesmo.

## 3. Credencial OAuth

Em **APIs e serviços → Credenciais → Criar credenciais → ID do cliente OAuth**:

- Tipo de aplicativo: **App para computador**.
- Anote o **Client ID** e o **Client secret**.

## 4. Refresh token

Monte a URL abaixo com o seu Client ID e abra no navegador:

```
https://accounts.google.com/o/oauth2/auth?response_type=code&scope=https://www.googleapis.com/auth/chromewebstore&access_type=offline&prompt=consent&redirect_uri=urn:ietf:wg:oauth:2.0:oob&client_id=SEU_CLIENT_ID
```

Autorize com a conta de desenvolvedor da loja. A tela devolve um **código**.
Troque esse código pelo refresh token:

```sh
curl -X POST https://oauth2.googleapis.com/token \
  -d "client_id=SEU_CLIENT_ID" \
  -d "client_secret=SEU_CLIENT_SECRET" \
  -d "code=O_CODIGO_DA_TELA" \
  -d "grant_type=authorization_code" \
  -d "redirect_uri=urn:ietf:wg:oauth:2.0:oob"
```

A resposta traz `refresh_token`. Ele não expira enquanto você não revogar.

> Se o `redirect_uri` `oob` for recusado (a Google vem restringindo esse
> fluxo), crie a credencial como **App para Web** com
> `http://localhost` nos URIs de redirecionamento e troque `oob` por
> `http://localhost` nos dois passos. O código vem na query string da URL pra
> onde o navegador for redirecionado.

## 5. Secrets no GitHub

Em **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Valor |
| --- | --- |
| `CWS_CLIENT_ID` | do passo 3 |
| `CWS_CLIENT_SECRET` | do passo 3 |
| `CWS_REFRESH_TOKEN` | do passo 4 |

O ID da extensão (`mdhanedonhekjldfphofbonmgcaodipj`) está direto no workflow
como variável de ambiente — ele é público, não é segredo.

## 6. Testar

Rode o workflow manualmente em **Actions → publish → Run workflow**, marcando
**Publicar mesmo sem mudança de versão**. Se os três secrets estiverem certos,
ele sobe o pacote atual e publica.

## O que o deploy automático não faz

- **Não edita a listagem.** Descrição, prints, categoria e as justificativas de
  privacidade continuam sendo alterados à mão no dashboard. A API só troca o
  pacote.
- **Não pula o review.** Cada publicação entra na fila de análise da Google
  como qualquer outra; o workflow só automatiza o envio.
- **Não serve pro Firefox.** O AMO tem uma API própria (`web-ext sign`); se um
  dia publicarmos lá, é outro job.
