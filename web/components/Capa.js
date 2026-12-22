import { imagemCheia } from '@/lib/api';
import FolhaAnimada from '@/components/FolhaAnimada';

const urlFolha = (f) => (f?.url ? imagemCheia(f.url) : null);

/** Uma camada da capa: folha de quadros (GIF, anima por CSS em qualquer celular) ou imagem parada. */
function Camada({ src, folha, className }) {
  const url = urlFolha(folha);
  if (url) return <FolhaAnimada className={`capa-camada ${className}`} folha={folha} src={url} />;
  return <img className={`capa-camada ${className}`} src={src} alt="" fetchPriority="high" width={1920} height={1080} />;
}

/** Arte da capa inteira, sem nada por cima; o texto vem logo abaixo dela. */
export default function Capa({ hero = {}, imagens = {}, temCaptura = true }) {
  const desktop = imagemCheia(imagens.hero);
  const mobileProprio = imagemCheia(imagens.hero_mobile);
  const folhaPc = imagens.hero_folha;
  const folhaCel = mobileProprio ? imagens.hero_mobile_folha : folhaPc;
  const mobile = mobileProprio ?? desktop;
  const temFolha = !!(urlFolha(folhaPc) || urlFolha(folhaCel));

  let arte = null;
  if (desktop && !temFolha) {
    arte = (
      <picture className="capa-arte">
        <source media="(max-width: 760px)" srcSet={mobile} />
        <img src={desktop} alt="" fetchPriority="high" width={1920} height={1080} />
      </picture>
    );
  } else if (desktop) {
    arte = (
      <div className="capa-arte com-folha" aria-hidden="true">
        {mobileProprio ? (
          <>
            <Camada src={desktop} folha={folhaPc} className="so-pc" />
            <Camada src={mobile} folha={folhaCel} className="so-celular" />
          </>
        ) : (
          <Camada src={desktop} folha={folhaPc} className="" />
        )}
      </div>
    );
  }

  return (
    <section className="capa">
      {arte}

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
