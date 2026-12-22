/** Injeta as cores escolhidas no painel como variáveis CSS. */
export default function Tema({ tema = {} }) {
  const seguro = (v, padrao) => (/^#[0-9a-fA-F]{3,8}$/.test(v ?? '') ? v : padrao);

  const css = `:root{
    --primaria:${seguro(tema.primaria, '#1c4fd8')};
    --secundaria:${seguro(tema.secundaria, '#f5c518')};
    --fundo:${seguro(tema.fundo, '#0e1116')};
  }`;

  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
