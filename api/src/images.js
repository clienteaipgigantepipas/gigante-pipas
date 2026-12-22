import crypto from 'node:crypto';
import sharp from 'sharp';
import { q } from './db.js';

/**
 * Os slots de imagem do site. `recomendado` é o texto que o painel mostra
 * embaixo de cada campo de upload — é a resolução que o lojista deve mirar
 * ao fotografar. O sistema ainda assim redimensiona o que vier.
 */
export const SLOTS = {
  produto: {
    w: 1000, h: 1000, fit: 'cover',
    recomendado: '1000 x 1000 px (quadrado). Fundo liso e claro, produto no centro, luz uniforme.',
  },
  logo: {
    w: 512, h: 512, fit: 'contain',
    recomendado: '512 x 512 px (quadrado). PNG com fundo transparente de preferência.',
  },
  hero: {
    w: 1920, h: 1080, fit: 'cover',
    recomendado: '1920 x 1080 px (16:9). Deixe o assunto no centro — as bordas são cortadas.',
  },
  hero_mobile: {
    w: 1080, h: 1350, fit: 'cover',
    recomendado: '1080 x 1350 px (4:5). Tire uma foto em pé, não use a mesma do 16:9 cortada.',
  },
  faixa: {
    w: 1920, h: 600, fit: 'cover',
    recomendado: '1920 x 600 px (faixa larga). Imagem discreta — o texto fica por cima dela.',
  },
};

export const MAX_UPLOAD_BYTES = 12 * 1024 * 1024;

/** Converte para WebP no tamanho do slot e grava no banco. Devolve a linha. */
export async function processarEGravar(buffer, slot) {
  const spec = SLOTS[slot];
  if (!spec) throw new Error(`Slot de imagem desconhecido: ${slot}`);

  const base = sharp(buffer, { failOn: 'none' }).rotate(); // rotate() respeita o EXIF do celular

  const invalida = () =>
    Object.assign(new Error('Arquivo não parece ser uma imagem válida (use JPG, PNG ou WebP).'), { status: 400 });
  const meta = await base.metadata().catch(() => { throw invalida(); });
  if (!meta.width || !meta.height) throw invalida();

  const saida = await base
    .resize({
      width: spec.w,
      height: spec.h,
      fit: spec.fit,
      position: 'centre',
      background: { r: 255, g: 255, b: 255, alpha: 0 },
      withoutEnlargement: false,
    })
    .webp({ quality: 82, effort: 4 })
    .toBuffer();

  const hash = crypto.createHash('sha256').update(saida).digest('hex').slice(0, 16);

  const existente = await q('SELECT id, hash FROM images WHERE hash = $1 LIMIT 1', [hash]);
  if (existente.rows[0]) return existente.rows[0];

  const { rows } = await q(
    `INSERT INTO images (slot, mime, width, height, bytes, hash)
     VALUES ($1, 'image/webp', $2, $3, $4, $5) RETURNING id, hash`,
    [slot, spec.w, spec.h, saida, hash],
  );
  return rows[0];
}

export function urlDaImagem(id, hash) {
  return id ? `/img/${id}-${hash}.webp` : null;
}
