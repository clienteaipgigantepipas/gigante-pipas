import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL não definida. Veja o .env.example.');
}

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false },
  max: 5,
});

export const q = (text, params) => pool.query(text, params);

/** Cria as tabelas e os valores padrão de identidade visual. */
export async function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);

  // Mescla: chaves novas entram em bancos antigos sem apagar o que o lojista já editou.
  for (const [chave, valor] of Object.entries(PADROES)) {
    await pool.query(
      `INSERT INTO settings (chave, valor) VALUES ($1, $2)
       ON CONFLICT (chave) DO UPDATE SET valor = $2::jsonb || settings.valor`,
      [chave, JSON.stringify(valor)],
    );
  }
}

/** Tudo que o painel pode editar, com o valor inicial. */
export const PADROES = {
  loja: {
    nome: 'Gigante Pipas',
    whatsapp: '5511972488192',
    endereco: 'Rua Leon, 134 — Mirizola, Cotia - SP',
    instagram: '',
    horario: 'Seg a Sáb, 9h às 19h',
    url_site: '',
    aviso_rodape:
      'Fogos de artifício: venda proibida para menores de 18 anos. Use em área aberta, longe de casas, árvores e fios. Nunca deixe criança manusear.',
  },
  hero: {
    selo: 'Férias 2027',
    titulo: 'A loja das férias em Cotia',
    subtitulo: 'O fogo dura cinco segundos. A pipa dura as férias inteiras.',
    cta: 'Ver o catálogo',
    cta2: 'Pegar meu desconto',
  },
  textos: {
    seo_titulo: 'Gigante Pipas — pipas, linha e fogos em Cotia',
    seo_descricao: 'Pipas, linha, carretel e fogos de artifício em Mirizola, Cotia - SP.',
    catalogo_titulo: 'O que tem na loja',
    catalogo_sub: 'Escolha aqui e chegue na loja sabendo o que quer.',
    catalogo_vazio: 'Os produtos estão sendo cadastrados. Chame no WhatsApp que a gente te mostra o que tem.',
    botao_produto: 'Quero esse',
    botao_produto_pagina: 'Pedir pelo WhatsApp',
    botao_cabecalho: 'Chamar no WhatsApp',
    nota_produto: 'A mensagem já vai escrita com o nome do produto. Retirada na loja.',
    aviso_fogos:
      'Produto para maiores de 18 anos. Use em área aberta, longe de casas, árvores e fios. Nunca deixe criança manusear nem acender.',
  },
  tema: {
    primaria: '#1C4FD8',
    secundaria: '#F5C518',
    fundo: '#0E1116',
    escurecer_fundo: 75, // % de escurecimento sobre a imagem de fundo (texto legível)
    escurecer_cabecalho: 55,
  },
  cupom: {
    ativo: true,
    codigo: 'FERIAS10',
    texto: '10% de desconto na retirada em loja',
    titulo: 'Seu desconto na retirada',
    chamada: 'Deixa seu nome e WhatsApp que a gente te manda o código na hora. Só isso, sem cadastro.',
    botao: 'Quero o desconto',
    sucesso: 'Pronto! Mostre esse código no balcão:',
    sucesso_sem_codigo: 'Pronto! Recebemos seu contato. Logo a gente te chama no WhatsApp.',
    popup: true,
    popup_atraso: 0,
    consentimento: 'Ao enviar, você aceita receber novidades da loja pelo WhatsApp. Pode pedir para sair quando quiser.',
  },
  whatsapp: {
    // {mensagem} = texto do produto (ou o padrão abaixo) · {produto} · {preco} · {categoria} · {link}
    modelo_produto: '{mensagem}\n\n*Produto:* {produto}\n*Preço:* {preco}\n{link}',
    mensagem_padrao: 'Oi! Vi esse produto no site e queria saber mais.',
    mensagem_geral: 'Oi! Vi o site de vocês e queria saber o que tem na loja.',
  },
  ia: {
    contexto:
      'Loja de bairro em Cotia, São Paulo, que vende pipas, linha, carretel, brinquedos de rua e fogos de artifício.',
    instrucoes: '',
    temperatura: 0.4,
  },
};

/** Chaves que o painel pode gravar. */
export const CHAVES_EDITAVEIS = Object.keys(PADROES);

export async function getSetting(chave, fallback = null) {
  const { rows } = await q('SELECT valor FROM settings WHERE chave = $1', [chave]);
  return rows[0]?.valor ?? fallback;
}

export async function setSetting(chave, valor) {
  await q(
    `INSERT INTO settings (chave, valor) VALUES ($1, $2)
     ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor`,
    [chave, JSON.stringify(valor)],
  );
}
