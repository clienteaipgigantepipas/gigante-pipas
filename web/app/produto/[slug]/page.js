import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  buscarSite, buscarProduto, imagemCheia, formatarPreco, linkWhatsapp, NOMES_CATEGORIA,
} from '@/lib/api';
import Tema from '@/components/Tema';
import Cabecalho from '@/components/Cabecalho';
import CapturaContato from '@/components/CapturaContato';
import PopupCaptura from '@/components/PopupCaptura';
import FundoSite from '@/components/FundoSite';
import Rodape from '@/components/Rodape';

// sempre busca na hora: o que o painel salva aparece no próximo carregamento
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const [p, site] = await Promise.all([
    buscarProduto(slug).catch(() => null),
    buscarSite().catch(() => ({})),
  ]);
  if (!p) return { title: 'Produto não encontrado' };
  const nome = site.loja?.nome || 'Gigante Pipas';
  const foto = imagemCheia(p.imagens?.[0]);
  return {
    title: `${p.nome} — ${nome}`,
    description: p.descricao,
    openGraph: {
      title: p.nome,
      description: p.descricao,
      siteName: nome,
      images: foto ? [{ url: foto, width: 1000, height: 1000 }] : undefined,
    },
  };
}

export default async function Produto({ params }) {
  const { slug } = await params;
  const [produto, site] = await Promise.all([
    buscarProduto(slug).catch(() => null),
    buscarSite().catch(() => ({})),
  ]);

  if (!produto) notFound();

  const { loja = {}, tema = {}, cupom = {}, imagens = {}, textos = {}, whatsapp = {} } = site;
  const fotos = produto.imagens.map(imagemCheia);

  return (
    <>
      <Tema tema={tema} />
      <FundoSite imagens={imagens} />
      <Cabecalho loja={loja} imagens={imagens} textos={textos} whatsapp={whatsapp} />

      <main className="container">
        <Link href="/#catalogo" className="voltar">&larr; Voltar ao catálogo</Link>

        <div className="produto-pagina">
          <div className="galeria">
            <div className="principal">
              {fotos[0] ? <img src={fotos[0]} alt={produto.nome} /> : null}
            </div>
            {fotos.length > 1 ? (
              <div className="tiras">
                {fotos.slice(1).map((f) => (
                  <img key={f} src={f} alt="" loading="lazy" />
                ))}
              </div>
            ) : null}
          </div>

          <div>
            <span className="selo">{NOMES_CATEGORIA[produto.categoria] ?? produto.categoria}</span>
            <h1>{produto.nome}</h1>
            {produto.descricao ? <p>{produto.descricao}</p> : null}

            <div className="preco-grande">{formatarPreco(produto.preco)}</div>

            <a
              className="zap-grande"
              href={linkWhatsapp(loja.whatsapp, produto, whatsapp, loja.url_site)}
              target="_blank"
              rel="noopener noreferrer"
            >
              {textos.botao_produto_pagina || 'Pedir pelo WhatsApp'}
            </a>
            <p style={{ color: 'var(--fraco)', fontSize: '.85rem', margin: 0 }}>
              {textos.nota_produto || 'A mensagem já vai escrita com o nome do produto.'}
              {loja.endereco ? ` ${loja.endereco}.` : ''}
            </p>

            {produto.categoria === 'fogo' && textos.aviso_fogos !== '' ? (
              <p className="aviso-seg">
                {textos.aviso_fogos ||
                  'Produto para maiores de 18 anos. Use em área aberta, longe de casas, árvores e fios. Nunca deixe criança manusear nem acender.'}
              </p>
            ) : null}
          </div>
        </div>

        <CapturaContato cupom={cupom} origem={produto.slug} />
      </main>

      <Rodape loja={loja} />
      <PopupCaptura cupom={cupom} origem={produto.slug} />
    </>
  );
}
