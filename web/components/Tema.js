/** Injeta as cores escolhidas no painel como variáveis CSS. */
export default function Tema({ tema = {} }) {
  const seguro = (v, padrao) => (/^#[0-9a-fA-F]{3,8}$/.test(v ?? '') ? v : padrao);

  const pct = (v, padrao) => {
    const n = Number(v);
    return `${Number.isFinite(n) && v !== '' && v != null ? Math.min(95, Math.max(0, n)) : padrao}%`;
  };

  const css = `:root{
    --primaria:${seguro(tema.primaria, '#1c4fd8')};
    --secundaria:${seguro(tema.secundaria, '#f5c518')};
    --fundo:${seguro(tema.fundo, '#0e1116')};
    --escurecer-fundo:${pct(tema.escurecer_fundo, 75)};
    --escurecer-cabecalho:${pct(tema.escurecer_cabecalho, 55)};
  }`;

  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
