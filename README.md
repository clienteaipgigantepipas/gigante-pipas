# Gigante Pipas — site + painel

Catálogo da loja com botão de WhatsApp por produto, captura de contato e painel
de administração. Dois serviços:

```
api/   Express + Postgres + Groq + painel admin   → Railway
web/   Next.js (site público)                     → Vercel
```

O banco pode ser Neon ou o Postgres do próprio Railway. As imagens ficam no banco,
já convertidas para WebP, e são servidas com URL contendo hash (cache eterno). Isso
evita um terceiro serviço de armazenamento; para um catálogo de bairro o volume é
pequeno (cerca de 150 KB por foto).

---

## Deploy passo a passo (Neon → Railway → Vercel)

A ordem importa: o site lê a API durante o build, então a API sobe antes.

### 0. Código no GitHub

```bash
cd SITE-gigante-pipas
git init
git add .
git commit -m "Gigante Pipas: site + painel"
# crie um repositório PRIVADO vazio no github.com e então:
git remote add origin https://github.com/SEU-USUARIO/gigante-pipas.git
git branch -M main
git push -u origin main
```

### 1. Banco no Neon

1. https://console.neon.tech → **New Project** → região **AWS São Paulo (sa-east-1)**.
2. **Connect** → copie a *connection string* (começa com `postgresql://`, termina com `?sslmode=require`).
3. Só isso. As tabelas são criadas sozinhas na primeira subida da API.

### 2. Gerar a senha do painel (no seu computador)

```bash
cd api
npm install
node src/hash-senha.js "uma-senha-forte-do-lojista"
```

Copie a linha que começa com `$2a$12$...`. Gere também um segredo de sessão:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Chave da IA: https://console.groq.com → **API Keys** → **Create**.

### 3. API no Railway

1. https://railway.com → **New Project** → **Deploy from GitHub repo** → escolha o repositório.
2. Clique no serviço → **Settings** → **Root Directory** = `api`.
3. **Variables** → adicione:

| Variável | Valor |
| --- | --- |
| `DATABASE_URL` | a connection string do Neon |
| `ADMIN_PASSWORD` | a senha do painel, direto (mais simples) **ou** use `ADMIN_PASSWORD_HASH` com a linha `$2a$12$...` |
| `SESSION_SECRET` | o segredo de 64 caracteres |
| `GROQ_API_KEY` | a chave do Groq |
| `NODE_ENV` | `production` |
| `CORS_ORIGINS` | deixe vazio por enquanto (preenche no passo 5) |

4. **Settings** → **Networking** → **Generate Domain**. Anote o endereço
   (ex: `https://gigante-pipas-api-production.up.railway.app`).
5. Teste: abra `SEU-DOMINIO/health` (deve mostrar `{"ok":true}`) e `SEU-DOMINIO/admin` (tela de senha).

### 4. Site no Vercel

1. https://vercel.com → **Add New → Project** → importe o mesmo repositório.
2. **Root Directory** = `web` (Framework: Next.js, detectado sozinho).
3. **Environment Variables**: `NEXT_PUBLIC_API_URL` = domínio do Railway, **sem barra no final**.
4. **Deploy**. Anote o endereço (ex: `https://gigante-pipas.vercel.app`).

### 5. Fechar a ligação

1. Railway → **Variables** → `CORS_ORIGINS` = endereço do Vercel (e o domínio próprio, se tiver),
   separados por vírgula, sem barra no final. O Railway reinicia sozinho.
   *Sem isso o formulário de contato do site não funciona.*
2. Abra o painel (`/admin` no Railway) → **Aparência → Dados da loja** → preencha
   **Endereço do site** com o endereço do Vercel. Isso liga o link do produto na mensagem do WhatsApp,
   o sitemap e a imagem de compartilhamento.

### 6. Conferir (5 minutos)

- [ ] Painel: cadastrar 1 produto com foto, testar **Melhorar o texto com IA**, aprovar e salvar.
- [ ] Site: em até 1 minuto o produto aparece; **Quero esse** abre o WhatsApp com a mensagem formatada.
- [ ] Site: enviar o formulário de contato → aparece em **Painel → Contatos** → **Baixar planilha**.
- [ ] Celular: abrir o site e o painel no telefone.

### Domínio próprio (opcional)

Vercel → **Settings → Domains** → adicione `seudominio.com.br` e siga o DNS indicado. Depois inclua
o domínio em `CORS_ORIGINS` no Railway e em **Endereço do site** no painel.

### Problemas comuns

| Sintoma | Causa |
| --- | --- |
| Site mostra "Site em manutenção" | `NEXT_PUBLIC_API_URL` errado ou API fora do ar. Corrija e faça **Redeploy** no Vercel. |
| Formulário dá erro de envio | Domínio do site não está em `CORS_ORIGINS`. |
| "IA não configurada" no painel | Falta `GROQ_API_KEY` no Railway. |
| Senha do painel não entra | Veja em **Deployments → View Logs** a linha que começa com `Painel:`. Mais fácil: crie `ADMIN_PASSWORD` com a senha. Na tela de login digite a senha, nunca o hash. Após 10 erros, espere 15 min. |
| Railway falha no healthcheck | `DATABASE_URL` errada; veja **Deployments → Logs**. |

## O que o painel configura

Tudo do site sai do painel, sem mexer em código:

- **Produtos**: nome, categoria, preço, até 3 fotos, descrição, mensagem do WhatsApp, destaque, visível.
- **IA**: transforma o rascunho em título + descrição + mensagem do WhatsApp; você aprova antes de publicar.
  Contexto da loja, tom e criatividade são editáveis; as regras de não inventar dados ficam fixas.
- **Imagens**: logo, capa computador/celular, faixa (com remover).
- **Capa**: selo, título, frase, dois botões.
- **Dados da loja**: nome, WhatsApp, endereço, horário, Instagram, endereço do site, aviso do rodapé.
- **Textos**: título e descrição para o Google, textos do catálogo, botões, aviso dos fogos.
- **Mensagem do WhatsApp**: modelo com `{mensagem}` `{produto}` `{preco}` `{categoria}` `{link}`, com prévia ao vivo.
- **Cores**: principal, destaque, fundo.
- **Captura de leads**: liga/desliga, cupom (opcional), título, chamada, botão, mensagens de sucesso, aviso LGPD.
- **Contatos**: lista, abrir conversa no WhatsApp, apagar, baixar CSV.

## Rodar local

```bash
# terminal 1
cd api && npm install && cp .env.example .env   # preencha o .env
npm run migrate && npm run dev                  # http://localhost:3333

# terminal 2
cd web && npm install
echo "NEXT_PUBLIC_API_URL=http://localhost:3333" > .env.local
npm run dev                                     # http://localhost:3000
```

---

## Slots de imagem

O painel mostra a resolução recomendada em cada campo. O sistema redimensiona e
converte para WebP de qualquer jeito, mas fotografar já na proporção certa evita
corte indesejado.

| Espaço | Resolução ideal | Proporção | GIF animado | Observação |
| --- | --- | --- | --- | --- |
| Logo do topo | 512 x 512 | 1:1 | sim (sai 256 x 256) | PNG com fundo transparente |
| Fundo do cabeçalho | 1920 x 160 | 12:1 | sim (sai 1440 x 120) | textura ou padrão, sem texto; fica escurecido |
| Capa (computador) | 1920 x 1080 | 16:9 | sim (sai 1280 x 720) | assunto no centro, as bordas são cortadas |
| Capa (celular) | 1080 x 1350 | 4:5 | sim (sai 720 x 900) | foto própria em pé, não a 16:9 cortada |
| Faixa do catálogo | 1920 x 600 | 16:5 | sim (sai 1280 x 400) | fica atrás do título do catálogo |
| Fundo geral (computador) | 1920 x 1080 | 16:9 | sim (sai 1280 x 720) | parado atrás do site todo, escurecido |
| Fundo geral (celular) | 1080 x 1920 | 9:16 | sim (sai 720 x 1280) | se vazio, usa o do computador cortado |
| Foto de produto (até 3) | 1000 x 1000 | 1:1 | não (vira o 1º quadro) | fundo liso e claro, produto centralizado |

**GIF animado:** vira WebP animado (bem mais leve que o GIF) e roda em loop infinito. Limites: 12 MB de
envio, até 200 quadros (cerca de 5 segundos) e 8 MB depois de convertido. O quanto o fundo geral e o
cabeçalho ficam escurecidos se ajusta no painel, em **Aparência → Cores**.

## Fluxo da IA

`Rascunho do lojista → POST /api/admin/ia/otimizar → Groq → sugestão`

A sugestão **não é gravada**. O painel mostra lado a lado o texto do lojista e o da
IA, e só o que ele aprovar vira um PATCH no produto. O prompt proíbe inventar preço,
medida, material ou marca que não esteja no rascunho — mas a revisão humana continua
sendo a garantia, não o prompt.

## Captura de contato

Dois campos: nome e WhatsApp, em troca de um cupom configurável no painel (ou sem cupom,
deixando o código vazio). Guarda
também o produto que a pessoa estava vendo, o que torna o contato futuro específico
em vez de genérico. Proteções: limite de 8 envios por IP a cada 10 minutos, campo
isca contra robô e um contato por número.

Exportação em `Painel → Contatos → Baixar planilha` (CSV com BOM, abre no Excel com
acento certo).

## Rotas

**Públicas**

| Método | Rota | O que faz |
| --- | --- | --- |
| GET | `/api/site` | identidade visual + catálogo completo |
| GET | `/api/produtos/:slug` | um produto |
| POST | `/api/leads` | captura de contato |
| GET | `/img/:id-:hash.webp` | imagem, cache de 1 ano |

**Admin** (exigem cookie de sessão, prefixo `/api/admin`)

`POST /login` · `POST /logout` · `GET /sessao` · `GET /slots` ·
`GET POST /produtos` · `PATCH DELETE /produtos/:id` · `POST /produtos/:id/imagens` ·
`POST /ia/otimizar` · `GET /settings` · `PUT /settings/:chave` ·
`POST DELETE /imagens/:slot` · `GET /leads` · `DELETE /leads/:id` · `GET /leads.csv`

## Quando crescer

As imagens no banco resolvem bem até uns 300 produtos. Passando disso, ou se o
Railway ficar lento servindo imagem, mova para um armazenamento de objetos (R2 ou
S3) e guarde só a URL na tabela `images` — o resto do código não muda, porque tudo
já passa por `urlDaImagem()`.
