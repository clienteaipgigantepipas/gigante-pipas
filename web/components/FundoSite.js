import { imagemCheia } from '@/lib/api';

/** Imagem (ou GIF animado) fixa atrás do site inteiro, escurecida pelo valor do painel. */
export default function FundoSite({ imagens = {} }) {
  const pc = imagemCheia(imagens.fundo);
  const celular = imagemCheia(imagens.fundo_mobile) ?? pc;
  if (!pc && !celular) return null;

  return (
    <div className="fundo-site" aria-hidden="true">
      <picture>
        {celular && pc ? <source media="(max-width: 760px)" srcSet={celular} /> : null}
        <img src={pc ?? celular} alt="" decoding="async" />
      </picture>
    </div>
  );
}
