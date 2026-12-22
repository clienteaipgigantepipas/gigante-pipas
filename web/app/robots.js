import { buscarSite } from '@/lib/api';

export const revalidate = 3600;

export default async function robots() {
  const loja = await buscarSite().then((d) => d.loja ?? {}).catch(() => ({}));
  const base = String(loja.url_site ?? '').replace(/\/$/, '');
  return {
    rules: { userAgent: '*', allow: '/' },
    sitemap: /^https?:\/\//.test(base) ? `${base}/sitemap.xml` : undefined,
  };
}
