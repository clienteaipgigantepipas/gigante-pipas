/**
 * Animação feita com uma "folha" de quadros (imagem parada) + CSS.
 * Não depende de autoplay de vídeo nem de o navegador animar GIF/WebP,
 * por isso roda em qualquer celular, inclusive em modo de economia de bateria.
 * Enquadra como object-fit: cover, centralizado.
 */
export default function FolhaAnimada({ folha, src, className = '' }) {
  const { colunas, linhas, quadros, duracao_ms, largura, altura } = folha;
  const nome = `folha-${String(src).replace(/[^a-z0-9]/gi, '').slice(-16)}`;
  const pos = (i) => {
    const x = colunas > 1 ? ((i % colunas) / (colunas - 1)) * 100 : 0;
    const y = linhas > 1 ? (Math.floor(i / colunas) / (linhas - 1)) * 100 : 0;
    return `${x.toFixed(4)}% ${y.toFixed(4)}%`;
  };
  const passos = Array.from({ length: quadros }, (_, i) =>
    `${((i / quadros) * 100).toFixed(4)}%{background-position:${pos(i)}}`,
  ).join('');
  const razao = largura / altura;

  const css = `@keyframes ${nome}{${passos}100%{background-position:${pos(quadros - 1)}}}
.${nome}{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);
  width:max(100cqw,calc(100cqh * ${razao}));height:max(100cqh,calc(100cqw / ${razao}));
  background-image:url("${src}");background-repeat:no-repeat;
  background-size:${colunas * 100}% ${linhas * 100}%;background-position:0 0;
  animation:${nome} ${duracao_ms}ms step-end infinite}`;

  return (
    <div className={`folha-animada ${className}`} aria-hidden="true">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <div className={nome} />
    </div>
  );
}
