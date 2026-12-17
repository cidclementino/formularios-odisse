# formularios-odisse

Página pública dos formulários do Odisse, em **https://f.odisse.com.br** (GitHub Pages). Substitui o Zite.

Os formulários são montados e publicados no Universo (`universo.odisse.com.br/formularios/`, repo `universo-odisse`).
Nenhum conteúdo mora aqui: este repositório guarda só a página que desenha o formulário e o Worker que recebe as
respostas. Regras e estrutura de dados: `universo-odisse/dados/DECISOES.md › Formulários`.

## Endereços

| Endereço | O quê |
|---|---|
| `/<slug>/` | Formulário público. A casca (`<slug>/index.html`: título, descrição e o script) é criada pelo Universo ao publicar. |
| `/?f=<slug>` | O mesmo, antes de a casca existir. `404.html` também atende `/<slug>/` sem casca. |
| `/r/#<token>` | Link privado do cliente. O token fica depois do `#`: não chega a servidor nenhum. |
| `/previa/#<token>` | Prévia do rascunho, aberta pelo “Ver prévia” do editor. Link de 1 h; Enviar só confere e mostra o fim, sem gravar. |
| `?origem=…` | Registrada na resposta (ex.: `f.odisse.com.br/candidatura/?origem=contato`). `utm_source` também vale. |

## Perguntas

`assets/campos.js` desenha as perguntas; `assets/percepcao.js`, as de percepção (nuvens, régua, fichas, linha do dia…). Os dois também servem ao
preenchimento do estúdio, em Universo › Documentos. Formatos e regras vêm de `universo.odisse.com.br/worker/dados/formatos.js` e `percepcao.js`: mudou
lá, muda aqui. Por isso o Universo se publica antes deste repositório. As imagens passam pelo Worker (`…/imagem/:arq`).

## Respostas incompletas

Se o formulário tiver "Registrar respostas incompletas" ligado (Universo › Configurações), a página cria o rascunho na
primeira resposta (com o Turnstile, em silêncio) e salva o que a pessoa preenche 2,5 s depois de cada mudança e ao sair
da página. O envio usa o mesmo rascunho. O aviso está na política de privacidade do odisse.com.br.

## Medição

Com GA4 e/ou a conversão do Google Ads preenchidos no Universo (Configurações › Medição), a página pública carrega o
gtag e manda `formulario_iniciado`, `formulario_etapa` (`step_id` = a pergunta, na primeira vez que a pessoa mexe nela),
`formulario_enviado` e a conversão no envio. A prévia e o link do cliente não medem.

## Peças

- `assets/campos.js`: o desenho e a conferência das perguntas. O Universo importa este mesmo arquivo para os formulários do
  estúdio (Documentos › Novo formulário): mudou aqui, muda lá.
- `assets/formulario.js` e `assets/formulario.css`: a página. Os formatos (CPF, CNPJ, CEP, telefone, número, moeda, data,
  nome próprio) vêm de `universo.odisse.com.br/worker/dados/formatos.js`, o mesmo código que o servidor usa para conferir.
- Desenho das publicações: as cores, as fontes e os estilos de texto vêm da Marca (`v1/marca.css`), no esquema Branco ou
  Azul, escolhido no editor; o logo é o principal do Estúdio, achado pela atribuição.
- `worker/`: Worker `formularios-odisse`. Confere o Turnstile nas respostas novas e repassa ao hub pelo ponto de
  entrada `Formularios` (service binding). Publicado pelo workflow "Publicar API" a cada mudança em `worker/`.
- Turnstile: widget `formularios-odisse` (hostnames `f.odisse.com.br` e `localhost`); a site key pública está no
  `formulario.js`.

## Secrets do repositório

`CLOUDFLARE_API_TOKEN` (token `odisse-formularios`, Workers), `CLOUDFLARE_ACCOUNT_ID`, `TURNSTILE_SECRET`.

## Testar no computador

`python3 -m http.server 4000` na raiz e `npx wrangler dev` em `worker/` (porta 8787); abrir
`http://localhost:4000/?f=<slug>`. O Worker local fala com o hub publicado.
