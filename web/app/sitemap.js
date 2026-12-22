import { buscarSite } from '@/lib/api';

export const revalidate = 3600;

export default async function sitemap() {
  try {
    const { loja = {}, produtos = [] } = await buscarSite();
    const base = String(loja.url_site ?? '').replace(/\/$/, '');
    if (!/^https?:\/\//.test(base)) return [];
    return [
      { url: base, changeFrequency: 'daily', priority: 1 },
      ...produtos.map((p) => ({ url: `${base}/produto/${p.slug}`, changeFrequency: 'weekly', priority: 0.7 })),
    ];
  } catch {
    return [];
  }
}
