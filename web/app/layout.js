import './globals.css';
import { buscarSite } from '@/lib/api';

export async function generateMetadata() {
  try {
    const { loja = {}, hero = {}, textos = {}, imagens = {} } = await buscarSite();
    const nome = loja.nome || 'Gigante Pipas';
    const titulo = textos.seo_titulo || nome;
    const descricao = textos.seo_descricao || hero.subtitulo || '';
    const base = /^https?:\/\//.test(loja.url_site ?? '') ? loja.url_site : undefined;
    const capa = imagens.hero ? `${process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '')}${imagens.hero}` : undefined;
    return {
      metadataBase: base ? new URL(base) : undefined,
      title: titulo,
      description: descricao,
      openGraph: {
        title: titulo,
        description: descricao,
        siteName: nome,
        locale: 'pt_BR',
        type: 'website',
        images: capa ? [{ url: capa, width: 1920, height: 1080 }] : undefined,
      },
    };
  } catch {
    return { title: 'Gigante Pipas' };
  }
}

export default function RootLayout({ children }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
