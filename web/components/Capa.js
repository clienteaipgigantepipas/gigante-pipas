import { imagemCheia } from '@/lib/api';

export default function Capa({ hero = {}, imagens = {}, temCaptura = true }) {
  const desktop = imagemCheia(imagens.hero);
  const mobile = imagemCheia(imagens.hero_mobile) ?? desktop;

  return (
    <section className="capa">
      {desktop ? (
        <picture className="fundo">
          <source media="(max-width: 760px)" srcSet={mobile} />
          <img src={desktop} alt="" fetchPriority="high" />
        </picture>
      ) : null}

      <div className="container texto">
        {hero.selo ? <span className="selo">{hero.selo}</span> : null}
        <h1>{hero.titulo || 'A loja das férias em Cotia'}</h1>
        {hero.subtitulo ? <p>{hero.subtitulo}</p> : null}
        <div className="botoes">
          <a className="btn principal" href="#catalogo">
            {hero.cta || 'Ver o catálogo'}
          </a>
          {temCaptura && hero.cta2 ? (
            <a className="btn contorno" href="#contato">
              {hero.cta2}
            </a>
          ) : null}
        </div>
      </div>
    </section>
  );
}
