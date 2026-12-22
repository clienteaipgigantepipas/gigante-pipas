'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { imagemCheia, formatarPreco, linkWhatsapp, NOMES_CATEGORIA } from '@/lib/api';

export default function Catalogo({ produtos = [], loja = {}, textos = {}, whatsapp = {}, imagens = {} }) {
  const faixa = imagemCheia(imagens.faixa);
  const [filtro, setFiltro] = useState('todos');

  const categorias = useMemo(() => {
    const usadas = [...new Set(produtos.map((p) => p.categoria))];
    return ['todos', ...usadas];
  }, [produtos]);

  const visiveis = filtro === 'todos' ? produtos : produtos.filter((p) => p.categoria === filtro);

  if (!produtos.length) {
    return (
      <section className="container secao" id="catalogo">
        <h2>{textos.catalogo_titulo || 'Catálogo'}</h2>
        <p className="vazio">
          {textos.catalogo_vazio || 'Os produtos estão sendo cadastrados. Chame no WhatsApp que a gente te mostra o que tem.'}
        </p>
      </section>
    );
  }

  return (
    <section className="container secao" id="catalogo">
      <div className={faixa ? 'titulo-catalogo com-faixa' : 'titulo-catalogo'}>
        {faixa ? <img className="faixa-fundo" src={faixa} alt="" aria-hidden="true" loading="lazy" /> : null}
        <h2>{textos.catalogo_titulo || 'O que tem na loja'}</h2>
        {textos.catalogo_sub ? <p className="sub">{textos.catalogo_sub}</p> : null}
      </div>

      <div className="filtros" role="group" aria-label="Filtrar por tipo">
        {categorias.map((c) => (
          <button
            key={c}
            className="filtro"
            aria-pressed={filtro === c}
            onClick={() => setFiltro(c)}
          >
            {c === 'todos' ? 'Tudo' : (NOMES_CATEGORIA[c] ?? c)}
          </button>
        ))}
      </div>

      <div className="produtos" style={{ marginTop: '1rem' }}>
        {visiveis.map((p) => (
          <article className="produto" key={p.slug}>
            <Link href={`/produto/${p.slug}`} className="foto">
              {p.imagens[0] ? (
                <img src={imagemCheia(p.imagens[0])} alt={p.nome} loading="lazy" />
              ) : (
                <div className="sem-foto">sem foto</div>
              )}
              {p.destaque ? <span className="marca-destaque">destaque</span> : null}
            </Link>

            <div className="info">
              <h3>
                <Link href={`/produto/${p.slug}`}>{p.nome}</Link>
              </h3>
              {p.descricao ? <p className="desc">{p.descricao}</p> : null}
              <div className="preco">{formatarPreco(p.preco)}</div>
            </div>

            <a
              className="zap"
              href={linkWhatsapp(loja.whatsapp, p, whatsapp, loja.url_site)}
              target="_blank"
              rel="noopener noreferrer"
            >
              {textos.botao_produto || 'Quero esse'}
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}
