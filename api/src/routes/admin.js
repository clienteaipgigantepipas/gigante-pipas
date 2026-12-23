import express from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { q, getSetting, setSetting, CHAVES_EDITAVEIS } from '../db.js';
import { SLOTS, MAX_UPLOAD_BYTES, processarEGravar, urlDaImagem } from '../images.js';
import { senhaConfere, abrirSessao, fecharSessao, exigeAdmin } from '../auth.js';
import { otimizarTexto } from '../ai.js';

export const admin = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 3 },
});

const CATEGORIAS = ['pipa', 'linha', 'carretel', 'fogo', 'brinquedo', 'outro'];

/** '12,90' | '12.90' | 12.9 → 1290; vazio → null; inválido → NaN */
function paraCentavos(preco) {
  if (preco === '' || preco == null) return null;
  const n = Number(String(preco).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
}

function gerarSlug(texto) {
  return String(texto)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    .slice(0, 60) || `produto-${Date.now()}`;
}

/* ---------------------------------------------------------------- login */

const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true, // só tentativas erradas contam
  message: { erro: 'Muitas tentativas erradas. Espere 15 minutos e tente de novo.' },
});

admin.post('/login', limiteLogin, async (req, res, next) => {
  try {
    if (!(await senhaConfere(req.body?.senha))) {
      return res.status(401).json({ erro: 'Senha incorreta.' });
    }
    abrirSessao(res);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

admin.post('/logout', (_req, res) => {
  fecharSessao(res);
  res.json({ ok: true });
});

admin.get('/sessao', exigeAdmin, (_req, res) => res.json({ ok: true }));

/* --------------------------------------------------------------- slots */

admin.get('/slots', exigeAdmin, (_req, res) => {
  res.json(
    Object.entries(SLOTS).map(([chave, s]) => ({
      chave, largura: s.w, altura: s.h, recomendado: s.recomendado, aceita_gif: !!s.animado,
    })),
  );
});

/* ------------------------------------------------------------ produtos */

admin.get('/produtos', exigeAdmin, async (_req, res, next) => {
  try {
    const { rows } = await q(
      `SELECT p.*,
              COALESCE(json_agg(json_build_object('id', i.id, 'hash', i.hash, 'posicao', pi.posicao)
                       ORDER BY pi.posicao) FILTER (WHERE i.id IS NOT NULL), '[]') AS imagens
       FROM products p
       LEFT JOIN product_images pi ON pi.product_id = p.id
       LEFT JOIN images i ON i.id = pi.image_id
       GROUP BY p.id ORDER BY p.ordem, p.created_at DESC`,
    );
    res.json(
      rows.map((r) => ({
        ...r,
        imagens: r.imagens.map((im) => ({ ...im, url: urlDaImagem(im.id, im.hash) })),
      })),
    );
  } catch (e) {
    next(e);
  }
});

admin.post('/produtos', exigeAdmin, async (req, res, next) => {
  try {
    const { nome, categoria, preco, rascunho, descricao, zap_mensagem, destaque, ativo } = req.body ?? {};

    const nomeLimpo = String(nome ?? '').trim();
    if (nomeLimpo.length < 2) return res.status(400).json({ erro: 'Dê um nome ao produto.' });
    if (!CATEGORIAS.includes(categoria)) return res.status(400).json({ erro: 'Categoria inválida.' });

    let slug = gerarSlug(nomeLimpo);
    const colide = await q('SELECT 1 FROM products WHERE slug = $1', [slug]);
    if (colide.rowCount) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;

    const centavos = paraCentavos(preco);
    if (Number.isNaN(centavos)) return res.status(400).json({ erro: 'Preço inválido.' });

    const { rows } = await q(
      `INSERT INTO products (slug, nome, categoria, preco_centavos, rascunho, descricao, zap_mensagem, destaque, ativo)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [slug, nomeLimpo, categoria, centavos, String(rascunho ?? ''), String(descricao ?? ''),
       String(zap_mensagem ?? ''), !!destaque, ativo !== false],
    );
    res.status(201).json(rows[0]);
  } catch (e) {
    next(e);
  }
});

admin.patch('/produtos/:id', exigeAdmin, async (req, res, next) => {
  try {
    const campos = [];
    const valores = [];
    const permitido = {
      nome: 'nome', categoria: 'categoria', rascunho: 'rascunho', descricao: 'descricao',
      zap_mensagem: 'zap_mensagem', destaque: 'destaque', ativo: 'ativo', ordem: 'ordem',
    };

    for (const [chave, coluna] of Object.entries(permitido)) {
      if (chave in (req.body ?? {})) {
        let valor = req.body[chave];
        if (chave === 'categoria' && !CATEGORIAS.includes(valor)) {
          return res.status(400).json({ erro: 'Categoria inválida.' });
        }
        if (chave === 'nome') {
          valor = String(valor ?? '').trim();
          if (valor.length < 2) return res.status(400).json({ erro: 'Dê um nome ao produto.' });
        }
        if (['rascunho', 'descricao', 'zap_mensagem'].includes(chave)) valor = String(valor ?? '');
        if (['destaque', 'ativo'].includes(chave)) valor = !!valor;
        if (chave === 'ordem') valor = Number.parseInt(valor, 10) || 0;
        valores.push(valor);
        campos.push(`${coluna} = $${valores.length}`);
      }
    }
    if ('preco' in (req.body ?? {})) {
      const centavos = paraCentavos(req.body.preco);
      if (Number.isNaN(centavos)) return res.status(400).json({ erro: 'Preço inválido.' });
      valores.push(centavos);
      campos.push(`preco_centavos = $${valores.length}`);
    }
    if (!campos.length) return res.status(400).json({ erro: 'Nada para alterar.' });

    valores.push(req.params.id);
    const { rows } = await q(
      `UPDATE products SET ${campos.join(', ')}, updated_at = now()
       WHERE id = $${valores.length} RETURNING *`,
      valores,
    );
    if (!rows[0]) return res.status(404).json({ erro: 'Produto não encontrado.' });
    res.json(rows[0]);
  } catch (e) {
    next(e);
  }
});

admin.delete('/produtos/:id', exigeAdmin, async (req, res, next) => {
  try {
    const { rowCount } = await q('DELETE FROM products WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ erro: 'Produto não encontrado.' });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

/** Até três fotos por produto. Substitui as que existirem. */
admin.post('/produtos/:id/imagens', exigeAdmin, upload.array('fotos', 3), async (req, res, next) => {
  try {
    const existe = await q('SELECT id FROM products WHERE id = $1', [req.params.id]);
    if (!existe.rowCount) return res.status(404).json({ erro: 'Produto não encontrado.' });
    if (!req.files?.length) return res.status(400).json({ erro: 'Nenhuma foto enviada.' });

    await q('DELETE FROM product_images WHERE product_id = $1', [req.params.id]);

    const urls = [];
    for (const [i, arquivo] of req.files.slice(0, 3).entries()) {
      const img = await processarEGravar(arquivo.buffer, 'produto');
      await q(
        'INSERT INTO product_images (product_id, image_id, posicao) VALUES ($1,$2,$3)',
        [req.params.id, img.id, i],
      );
      urls.push(urlDaImagem(img.id, img.hash));
    }
    res.json({ ok: true, imagens: urls });
  } catch (e) {
    next(e);
  }
});

/* ------------------------------------------------------------------ IA */

const limiteIA = rateLimit({ windowMs: 60 * 1000, max: 20 });

/**
 * Devolve a sugestão da IA. NÃO grava nada: o painel mostra lado a lado
 * e só o que o lojista aprovar vira PATCH no produto.
 */
admin.post('/ia/otimizar', exigeAdmin, limiteIA, async (req, res, next) => {
  try {
    const { nome, categoria, rascunho, preco } = req.body ?? {};
    if (String(rascunho ?? '').trim().length < 5) {
      return res.status(400).json({ erro: 'Escreva pelo menos uma frase no rascunho.' });
    }
    const sugestao = await otimizarTexto({
      nome: String(nome ?? ''),
      categoria: String(categoria ?? 'outro'),
      rascunho: String(rascunho),
      preco_centavos: paraCentavos(preco),
    });
    res.json(sugestao);
  } catch (e) {
    next(e);
  }
});

/* ------------------------------------------------- identidade do site */

admin.get('/settings', exigeAdmin, async (_req, res, next) => {
  try {
    const { rows } = await q('SELECT chave, valor FROM settings');
    res.json(Object.fromEntries(rows.map((r) => [r.chave, r.valor])));
  } catch (e) {
    next(e);
  }
});

admin.put('/settings/:chave', exigeAdmin, async (req, res, next) => {
  if (!CHAVES_EDITAVEIS.includes(req.params.chave)) {
    return res.status(400).json({ erro: 'Chave desconhecida.' });
  }
  try {
    const corpo = req.body;
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) {
      return res.status(400).json({ erro: 'Formato inválido.' });
    }
    const atual = await getSetting(req.params.chave, {});
    await setSetting(req.params.chave, { ...atual, ...corpo });
    res.json({ ok: true, valor: await getSetting(req.params.chave) });
  } catch (e) {
    next(e);
  }
});

/** Upload de logo, hero, hero_mobile ou faixa. */
admin.post('/imagens/:slot', exigeAdmin, upload.single('foto'), async (req, res, next) => {
  try {
    const slot = req.params.slot;
    if (!SLOTS[slot] || slot === 'produto') {
      return res.status(400).json({ erro: 'Slot inválido.' });
    }
    if (!req.file) return res.status(400).json({ erro: 'Nenhuma imagem enviada.' });

    const img = await processarEGravar(req.file.buffer, slot);
    const url = urlDaImagem(img.id, img.hash);
    const atual = await getSetting('imagens', {});
    const novo = { ...atual, [slot]: url };
    if (img.folha) novo[`${slot}_folha`] = img.folha;
    else delete novo[`${slot}_folha`];
    await setSetting('imagens', novo);
    res.json({ ok: true, slot, url, animado: img.animado });
  } catch (e) {
    next(e);
  }
});

admin.delete('/imagens/:slot', exigeAdmin, async (req, res, next) => {
  try {
    const atual = await getSetting('imagens', {});
    delete atual[req.params.slot];
    delete atual[`${req.params.slot}_folha`];
    await setSetting('imagens', atual);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

/* ------------------------------------------------------ pop-up fechado */

/** Quantas pessoas fecharam o pop-up, por dia (horário de Brasília), nos últimos `dias`. */
admin.get('/popup/fechamentos', exigeAdmin, async (req, res, next) => {
  try {
    const dias = Math.min(90, Math.max(1, Number.parseInt(req.query.dias, 10) || 14));
    const { rows } = await q(
      `SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'America/Sao_Paulo'), 'YYYY-MM-DD') AS dia,
              count(*) FILTER (WHERE como = 'x')::int         AS x,
              count(*) FILTER (WHERE como = 'agora_nao')::int AS agora_nao,
              count(*) FILTER (WHERE como = 'fora')::int      AS fora,
              count(*) FILTER (WHERE enviado)::int            AS depois_de_cadastrar,
              count(*)::int                                   AS total
         FROM popup_fechamentos
        WHERE created_at >= (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') - ($1::int - 1) * interval '1 day')
                            AT TIME ZONE 'America/Sao_Paulo'
        GROUP BY 1
        ORDER BY 1 DESC`,
      [dias],
    );
    const soma = (k) => rows.reduce((s, r) => s + r[k], 0);
    res.set('Cache-Control', 'no-store');
    res.json({
      dias,
      linhas: rows,
      totais: { x: soma('x'), agora_nao: soma('agora_nao'), fora: soma('fora'),
        depois_de_cadastrar: soma('depois_de_cadastrar'), total: soma('total') },
      atualizado_em: new Date().toISOString(),
    });
  } catch (e) {
    next(e);
  }
});

/* -------------------------------------------------------------- leads */

admin.get('/leads', exigeAdmin, async (_req, res, next) => {
  try {
    const { rows } = await q('SELECT * FROM leads ORDER BY created_at DESC LIMIT 2000');
    res.json(rows);
  } catch (e) {
    next(e);
  }
});

admin.delete('/leads/:id', exigeAdmin, async (req, res, next) => {
  try {
    const { rowCount } = await q('DELETE FROM leads WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ erro: 'Contato não encontrado.' });
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

admin.get('/leads.csv', exigeAdmin, async (_req, res, next) => {
  try {
    const { rows } = await q('SELECT nome, whatsapp, origem, cupom, created_at FROM leads ORDER BY created_at DESC');
    const escapar = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [
      'nome,whatsapp,produto_que_via,cupom,data',
      ...rows.map((r) =>
        [r.nome, r.whatsapp, r.origem, r.cupom, r.created_at.toISOString()].map(escapar).join(','),
      ),
    ].join('\n');

    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', 'attachment; filename="contatos-gigante-pipas.csv"');
    res.send('\ufeff' + csv); // BOM para o Excel abrir com acento certo
  } catch (e) {
    next(e);
  }
});
