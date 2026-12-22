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
const DICA_GIF = 'GIF animado: até 5 segundos e 8 MB; ele roda em loop infinito.';

export const SLOTS = {
  produto: {
    w: 1000, h: 1000, fit: 'cover',
    recomendado: '1000 x 1000 px (quadrado 1:1). Fundo liso e claro, produto no centro, luz uniforme.',
  },
  logo: {
    w: 512, h: 512, fit: 'contain', animado: { w: 256, h: 256 },
    recomendado: `512 x 512 px (quadrado 1:1). PNG com fundo transparente. ${DICA_GIF}`,
  },
  cabecalho: {
    w: 1920, h: 160, fit: 'cover', animado: { w: 1440, h: 120 },
    recomendado: `1920 x 160 px (faixa bem fina, 12:1). Fica atrás do nome e do botão do topo, escurecida. Use textura ou padrão, sem texto. ${DICA_GIF}`,
  },
  hero: {
    w: 1920, h: 1080, fit: 'cover', animado: { w: 1280, h: 720 },
    recomendado: `1920 x 1080 px (16:9). Assunto no centro, as bordas podem ser cortadas. ${DICA_GIF}`,
  },
  hero_mobile: {
    w: 1080, h: 1350, fit: 'cover', animado: { w: 720, h: 900 },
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

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;
const MAX_SAIDA_ANIMADA = 8 * 1024 * 1024;
const MAX_QUADROS = 200;

const erro = (msg, status = 400) => Object.assign(new Error(msg), { status });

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
  if (animar && quadros > MAX_QUADROS) {
    throw erro(`GIF com ${quadros} quadros é longo demais (máximo ${MAX_QUADROS}). Corte para até 5 segundos.`);
  }

  const { w, h } = animar ? spec.animado : spec;
  const base = animar
    ? sharp(buffer, { failOn: 'none', animated: true, limitInputPixels: false })
    : sharp(buffer, { failOn: 'none' }).rotate(); // rotate() respeita o EXIF do celular; GIF em slot de foto vira o 1º quadro

  const saida = await base
    .resize({
      width: w,
      height: h,
      fit: spec.fit,
      position: 'centre',
      background: { r: 255, g: 255, b: 255, alpha: 0 },
      withoutEnlargement: false,
    })
    .webp(
      animar
        ? { quality: 72, effort: 4, loop: 0, ...(meta.delay ? { delay: meta.delay } : {}) }
        : { quality: 82, effort: 4 },
    )
    .toBuffer()
    .catch(() => { throw erro('Não consegui processar essa imagem. Tente salvar de novo como JPG, PNG ou GIF.'); });

  if (animar && saida.length > MAX_SAIDA_ANIMADA) {
    throw erro('A animação ficou pesada demais para o site. Use um GIF mais curto ou com menos movimento.', 413);
  }

  const hash = crypto.createHash('sha256').update(saida).digest('hex').slice(0, 16);

  const existente = await q('SELECT id, hash FROM images WHERE hash = $1 LIMIT 1', [hash]);
  if (existente.rows[0]) return { ...existente.rows[0], animado: animar };

  const { rows } = await q(
    `INSERT INTO images (slot, mime, width, height, bytes, hash)
     VALUES ($1, 'image/webp', $2, $3, $4, $5) RETURNING id, hash`,
    [slot, w, h, saida, hash],
  );
  return { ...rows[0], animado: animar };
}

export function urlDaImagem(id, hash) {
  return id ? `/img/${id}-${hash}.webp` : null;
}
