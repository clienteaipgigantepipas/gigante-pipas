import express from 'express';
import rateLimit from 'express-rate-limit';
import { q, getSetting } from '../db.js';
import { urlDaImagem } from '../images.js';

export const publico = express.Router();

const CATEGORIAS = ['pipa', 'linha', 'carretel', 'fogo', 'brinquedo', 'outro'];

function montarProduto(linha) {
  const imagens = (linha.imagens || [])
    .filter((im) => im && im.id)
    .map((im) => urlDaImagem(im.id, im.hash));

  return {
    slug: linha.slug,
    nome: linha.nome,
    categoria: linha.categoria,
    preco: linha.preco_centavos == null ? null : linha.preco_centavos / 100,
    descricao: linha.descricao,
    zap_mensagem: linha.zap_mensagem,
    destaque: linha.destaque,
    imagens,
  };
}

const SELECT_PRODUTO = `
  SELECT p.*,
         COALESCE(
           json_agg(json_build_object('id', i.id, 'hash', i.hash) ORDER BY pi.posicao)
             FILTER (WHERE i.id IS NOT NULL),
           '[]'
         ) AS imagens
  FROM products p
  LEFT JOIN product_images pi ON pi.product_id = p.id
  LEFT JOIN images i          ON i.id = pi.image_id
`;

function publicoDoCupom(c = {}) {
  const { codigo, ...resto } = c;
  return { ...resto, ativo: !!c.ativo, tem_codigo: !!String(codigo ?? '').trim() };
}

/** Tudo que o site precisa para desenhar a home: identidade + catálogo. */
publico.get('/site', async (_req, res, next) => {
  try {
    const [loja, hero, tema, cupom, imagens, textos, whatsapp] = await Promise.all([
      getSetting('loja', {}),
      getSetting('hero', {}),
      getSetting('tema', {}),
      getSetting('cupom', {}),
      getSetting('imagens', {}),
      getSetting('textos', {}),
      getSetting('whatsapp', {}),
    ]);

    const { rows } = await q(
      `${SELECT_PRODUTO} WHERE p.ativo = true GROUP BY p.id ORDER BY p.destaque DESC, p.ordem, p.nome`,
    );

    // sem cache: o que o painel salva aparece no próximo carregamento
    res.set('Cache-Control', 'no-store');
    res.json({
      loja,
      hero,
      tema,
      cupom: publicoDoCupom(cupom), // o código só sai depois do cadastro
      imagens,
      textos,
      whatsapp,
      categorias: CATEGORIAS,
      produtos: rows.map(montarProduto),
    });
  } catch (e) {
    next(e);
  }
});

publico.get('/produtos/:slug', async (req, res, next) => {
  try {
    const { rows } = await q(
      `${SELECT_PRODUTO} WHERE p.slug = $1 AND p.ativo = true GROUP BY p.id`,
      [req.params.slug],
    );
    if (!rows[0]) return res.status(404).json({ erro: 'Produto não encontrado.' });
    res.set('Cache-Control', 'no-store');
    res.json(montarProduto(rows[0]));
  } catch (e) {
    next(e);
  }
});

const limiteLeads = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { erro: 'Muitas tentativas. Tente de novo em alguns minutos.' },
});

/** Captura de contato. Dois campos só: nome e WhatsApp. */
publico.post('/leads', limiteLeads, async (req, res, next) => {
  try {
    const { nome, whatsapp, origem, armadilha } = req.body ?? {};

    // campo escondido no formulário: se veio preenchido, é robô
    if (armadilha) return res.json({ ok: true });

    const nomeLimpo = String(nome ?? '').trim().slice(0, 80);
    const digitos = String(whatsapp ?? '').replace(/\D/g, '');

    if (nomeLimpo.length < 2) return res.status(400).json({ erro: 'Escreva seu nome.' });
    if (digitos.length < 10 || digitos.length > 13) {
      return res.status(400).json({ erro: 'Confira o número do WhatsApp com DDD.' });
    }

    const cupom = await getSetting('cupom', {});
    if (!cupom.ativo) return res.status(400).json({ erro: 'O cadastro não está aberto no momento.' });
    const codigo = String(cupom.codigo ?? '').trim() || null;

    await q(
      `INSERT INTO leads (nome, whatsapp, origem, cupom, user_agent)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (whatsapp) DO UPDATE SET nome = EXCLUDED.nome, origem = COALESCE(leads.origem, EXCLUDED.origem)`,
      [nomeLimpo, digitos, String(origem ?? '').slice(0, 120) || null, codigo,
       String(req.get('user-agent') ?? '').slice(0, 200)],
    );

    res.json({
      ok: true,
      codigo,
      texto: cupom.texto ?? '',
      sucesso: (codigo ? cupom.sucesso : cupom.sucesso_sem_codigo) ?? '',
    });
  } catch (e) {
    next(e);
  }
});

// fechar o pop-up é barato e frequente: limite folgado, só para segurar robô
const limitePopup = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { erro: 'Muitas tentativas.' },
});
const JEITOS_DE_FECHAR = new Set(['x', 'agora_nao', 'fora']);

/** Conta quem fechou o pop-up de captura (sem guardar nada da pessoa). */
publico.post('/popup/fechou', limitePopup, async (req, res, next) => {
  try {
    const { como, enviado, origem } = req.body ?? {};
    if (!JEITOS_DE_FECHAR.has(como)) return res.status(400).json({ erro: 'Dados inválidos.' });
    await q('INSERT INTO popup_fechamentos (como, enviado, origem) VALUES ($1, $2, $3)', [
      como, enviado === true, String(origem ?? '').slice(0, 120) || null,
    ]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});
