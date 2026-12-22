import crypto from 'node:crypto';
import sharp from 'sharp';
import { q } from './db.js';

/**
 * Os slots de imagem do site. `recomendado` é o texto que o painel mostra
 * embaixo de cada campo de upload — é a resolução que o lojista deve mirar.
 * O sistema redimensiona e converte para WebP de qualquer jeito.
 *
 * `animado`: aceita GIF animado (vira WebP animado, em loop infinito, bem mais leve).
 * Animação sai num tamanho menor que a foto parada, para o site não ficar pesado.
 */
const DICA_GIF = 'GIF animado: até 33 MB; ele roda em loop infinito. GIF longo é aliviado automaticamente (mantém a duração).';

export const SLOTS = {
  produto: {
    w: 1000, h: 1000, fit: 'cover',
    recomendado: '1000 x 1000 px (quadrado 1:1). Fundo liso e claro, produto no centro, luz uniforme.',
  },
  logo: {
    // sem vídeo: MP4 não tem fundo transparente
    w: 512, h: 512, fit: 'contain', animado: { w: 256, h: 256 },
    recomendado: `512 x 512 px (quadrado 1:1). PNG com fundo transparente. ${DICA_GIF}`,
  },
  cabecalho: {
    w: 1920, h: 160, fit: 'cover', animado: { w: 1440, h: 120 },
    // folha de quadros: anima por CSS, então roda em qualquer celular (ver gerarFolha)
    folha: { w: 1440, h: 120, maxQuadros: 80 },
    recomendado: `1920 x 160 px (faixa bem fina, 12:1). Fica atrás do logo e do botão do topo, sem escurecer. No celular aparece só o meio: deixe o desenho principal no centro. ${DICA_GIF}`,
  },
  hero: {
    w: 1920, h: 1080, fit: 'cover', animado: { w: 1280, h: 720 },
    // folha menor que a animação: a folha inteira fica aberta na memória do celular
    folha: { w: 800, h: 450, maxQuadros: 48 },
    recomendado: `1920 x 1080 px (16:9). Assunto no centro, as bordas podem ser cortadas. ${DICA_GIF}`,
  },
  hero_mobile: {
    w: 1080, h: 1350, fit: 'cover', animado: { w: 720, h: 900 },
    folha: { w: 480, h: 600, maxQuadros: 48 },
    recomendado: `1080 x 1350 px (4:5, em pé). Tire uma foto em pé, não use a 16:9 cortada. ${DICA_GIF}`,
  },
  faixa: {
    w: 1920, h: 600, fit: 'cover', animado: { w: 1280, h: 400 },
    recomendado: `1920 x 600 px (16:5). Aparece atrás do título do catálogo. Imagem discreta, o texto fica por cima. ${DICA_GIF}`,
  },
  fundo: {
    w: 1920, h: 1080, fit: 'cover', animado: { w: 1280, h: 720 },
    recomendado: `1920 x 1080 px (16:9). Fundo do site inteiro no computador, fica parado atrás de tudo e escurecido. Prefira textura ou imagem calma. ${DICA_GIF}`,
  },
  fundo_mobile: {
    w: 1080, h: 1920, fit: 'cover', animado: { w: 720, h: 1280 },
    recomendado: `1080 x 1920 px (9:16, em pé). Fundo do site no celular. Se ficar vazio, usa o do computador cortado. ${DICA_GIF}`,
  },
};

export const MAX_UPLOAD_BYTES = 33 * 1024 * 1024;
const MAX_SAIDA_ANIMADA = 12 * 1024 * 1024;
// Animação no site: no máximo 150 quadros e ~50 milhões de pixels somados (protege a memória
// do servidor com GIF grande). Acima disso, pulamos quadros por igual e somamos os tempos,
// então a duração e a velocidade continuam as do GIF original.
const MAX_QUADROS_SAIDA = 150;
const ORCAMENTO_PIXELS = 50_000_000;
// quantos quadros do GIF abrimos por vez (o GIF inteiro nunca fica aberto na memória)
const LOTE = 24;

const tempos = (meta, total) => {
  const d = Array.isArray(meta.delay) && meta.delay.length === total ? meta.delay : Array(total).fill(100);
  return d.map((x) => (x > 10 ? x : 100)); // navegador trata atraso ≤ 10ms como 100ms
};

/** Índices de n quadros espaçados por igual, e quanto tempo cada um fica na tela. */
function escolherQuadros(total, n, atrasos) {
  const idx = Array.from({ length: n }, (_, i) => Math.floor((i * total) / n));
  const dur = idx.map((ini, i) => {
    const fim = i + 1 < n ? idx[i + 1] : total;
    let s = 0;
    for (let k = ini; k < fim; k++) s += atrasos[k];
    return Math.max(20, Math.round(s));
  });
  return { idx, dur };
}

/**
 * Lê só os quadros pedidos, já redimensionados, em lotes, e copia cada um direto
 * para um único buffer RGBA (quadros empilhados na ordem de `indices`).
 */
async function extrairQuadros(buffer, total, indices, { w, h, fit }) {
  const fundo = { r: 255, g: 255, b: 255, alpha: 0 };
  const tamQuadro = w * h * 4;
  const destino = Buffer.alloc(tamQuadro * indices.length);
  const posicoes = new Map(); // índice do quadro no GIF -> posições no destino
  indices.forEach((q, i) => posicoes.set(q, [...(posicoes.get(q) ?? []), i]));
  const quer = posicoes;
  for (let ini = 0; ini < total; ini += LOTE) {
    const qtd = Math.min(LOTE, total - ini);
    let precisa = false;
    for (let k = ini; k < ini + qtd; k++) if (quer.has(k)) { precisa = true; break; }
    if (!precisa) continue;

    const { data, info } = await sharp(buffer, { failOn: 'none', page: ini, pages: qtd, limitInputPixels: false })
      .resize({ width: w, height: h, fit, position: 'centre', background: fundo })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    if (info.width !== w || (info.pageHeight ?? info.height / qtd) !== h) {
      throw new Error(`quadro saiu ${info.width}x${info.pageHeight}, esperado ${w}x${h}`);
    }
    for (let k = 0; k < qtd; k++) {
      for (const i of posicoes.get(ini + k) ?? []) {
        data.copy(destino, i * tamQuadro, k * tamQuadro, (k + 1) * tamQuadro);
      }
    }
  }
  return destino;
}

const erro = (msg, status = 400) => Object.assign(new Error(msg), { status });

/**
 * Monta uma "folha" com os quadros da animação lado a lado, numa imagem parada.
 * O site troca o quadro por animação CSS. Motivo: Safari/Brave no celular podem
 * não animar WebP/GIF e bloqueiam vídeo automático (economia de bateria, dados);
 * animação CSS roda sempre.
 */
export async function gerarFolha(buffer, { w, h, maxQuadros }, meta) {
  const total = meta.pages ?? 1;
  const atrasos = tempos(meta, total);
  const duracao = atrasos.reduce((s, d) => s + d, 0);

  // quadros espaçados por igual no tempo
  const n = Math.min(total, maxQuadros);
  const { idx } = escolherQuadros(total, n, atrasos);
  const todos = await extrairQuadros(buffer, total, idx, { w, h, fit: 'cover' });
  const quadros = idx.map((_, i) => todos.subarray(i * w * h * 4, (i + 1) * w * h * 4));

  const colunas = Math.max(1, Math.min(Math.floor(16000 / w), Math.ceil(Math.sqrt((n * h) / w))));
  const linhas = Math.ceil(n / colunas);
  const bytes = await sharp({
    create: { width: colunas * w, height: linhas * h, channels: 4, background: '#000000' },
    limitInputPixels: false,
  })
    .composite(quadros.map((input, i) => ({
      input,
      raw: { width: w, height: h, channels: 4 },
      left: (i % colunas) * w,
      top: Math.floor(i / colunas) * h,
    })))
    .webp({ quality: 74, effort: 4 })
    .toBuffer();

  return { bytes, colunas, linhas, quadros: n, duracao_ms: Math.round(duracao), largura: w, altura: h };
}

/** WebP animado no tamanho do slot, com no máximo os quadros que cabem no orçamento. */
export async function gerarAnimacao(buffer, { w, h }, fit, meta) {
  const total = meta.pages ?? 1;
  const n = Math.max(2, Math.min(total, MAX_QUADROS_SAIDA, Math.floor(ORCAMENTO_PIXELS / (w * h))));
  const { idx, dur } = escolherQuadros(total, n, tempos(meta, total));
  const quadros = await extrairQuadros(buffer, total, idx, { w, h, fit });
  return sharp(quadros, {
    raw: { width: w, height: h * n, channels: 4, pageHeight: h },
    limitInputPixels: false,
  })
    .webp({ quality: 72, effort: 4, loop: 0, delay: dur })
    .toBuffer();
}

async function gravar(slot, mime, w, h, bytes) {
  const hash = crypto.createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const existente = await q('SELECT id, hash FROM images WHERE hash = $1 LIMIT 1', [hash]);
  if (existente.rows[0]) return existente.rows[0];
  const { rows } = await q(
    `INSERT INTO images (slot, mime, width, height, bytes, hash)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, hash`,
    [slot, mime, w, h, bytes, hash],
  );
  return rows[0];
}

/** Converte para WebP no tamanho do slot e grava no banco. Devolve a linha. */
export async function processarEGravar(buffer, slot) {
  const spec = SLOTS[slot];
  if (!spec) throw new Error(`Slot de imagem desconhecido: ${slot}`);

  const invalida = () => erro('Arquivo não parece ser uma imagem válida (use JPG, PNG, WebP ou GIF).');
  const meta = await sharp(buffer, { failOn: 'none', pages: -1, limitInputPixels: false })
    .metadata()
    .catch(() => { throw invalida(); });
  if (!meta.width || !meta.height) throw invalida();

  const quadros = meta.pages ?? 1;
  const animar = quadros > 1 && !!spec.animado;
  const { w, h } = animar ? spec.animado : spec;
  const falhou = () => { throw erro('Não consegui processar essa imagem. Tente salvar de novo como JPG, PNG ou GIF.'); };

  const saida = animar
    ? await gerarAnimacao(buffer, spec.animado, spec.fit, meta).catch((e) => {
        console.error('[animacao]', e.message);
        falhou();
      })
    : await sharp(buffer, { failOn: 'none' })
    .rotate() // respeita o EXIF do celular; GIF em slot de foto vira o 1º quadro
    .resize({
      width: w,
      height: h,
      fit: spec.fit,
      position: 'centre',
      background: { r: 255, g: 255, b: 255, alpha: 0 },
      withoutEnlargement: false,
    })
    .webp({ quality: 82, effort: 4 })
    .toBuffer()
    .catch(falhou);

  if (animar && saida.length > MAX_SAIDA_ANIMADA) {
    throw erro('A animação ficou pesada demais para o site (mais de 12 MB mesmo depois de reduzida). Use um GIF com menos movimento.', 413);
  }

  const img = await gravar(slot, 'image/webp', w, h, saida);

  let folha = null;
  if (animar && spec.folha) {
    const f = await gerarFolha(buffer, spec.folha, meta).catch((e) => {
      console.error('[folha] falhou, fica só a animação WebP:', e.message);
      return null;
    });
    if (f) {
      const { bytes, ...dados } = f;
      const gravada = await gravar(slot, 'image/webp', dados.colunas * dados.largura, dados.linhas * dados.altura, bytes);
      folha = { ...dados, url: urlDaImagem(gravada.id, gravada.hash) };
    }
  }
  return { ...img, animado: animar, folha };
}

export function urlDaImagem(id, hash) {
  return id ? `/img/${id}-${hash}.webp` : null;
}
