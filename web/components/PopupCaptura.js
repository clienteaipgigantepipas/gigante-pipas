'use client';

import { useEffect, useState } from 'react';
import FormCaptura from '@/components/FormCaptura';

/**
 * Pop-up de captura: abre em TODO carregamento da página (entrar, refresh, voltar pelo histórico).
 * Fechar só esconde até o próximo carregamento.
 */
export default function PopupCaptura({ cupom = {}, origem = null }) {
  const [aberto, setAberto] = useState(false);
  const [enviado, setEnviado] = useState(false);

  const ligado = !!cupom.ativo && cupom.popup !== false;

  useEffect(() => {
    if (!ligado) return;
    const atraso = Math.min(60, Math.max(0, Number(cupom.popup_atraso) || 0)) * 1000;
    let t;
    const abrir = () => {
      clearTimeout(t);
      t = setTimeout(() => { setEnviado(false); setAberto(true); }, atraso);
    };
    abrir();
    // Safari/Chrome do celular às vezes "restauram" a página do cache ao voltar ou recarregar,
    // sem rodar o código de novo: reabre também nesse caso
    const aoMostrar = (e) => e.persisted && abrir();
    window.addEventListener('pageshow', aoMostrar);
    return () => {
      clearTimeout(t);
      window.removeEventListener('pageshow', aoMostrar);
    };
  }, [ligado, cupom.popup_atraso]);

  useEffect(() => {
    if (!aberto) return;
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const tecla = (e) => e.key === 'Escape' && fechar();
    window.addEventListener('keydown', tecla);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener('keydown', tecla);
    };
  }, [aberto]);

  function fechar() {
    setAberto(false);
  }

  if (!ligado || !aberto) return null;

  return (
    <div className="popup-fundo" onMouseDown={(e) => e.target === e.currentTarget && fechar()}>
      <div className="popup cupom" role="dialog" aria-modal="true" aria-label={cupom.titulo || 'Cadastro'}>
        <button type="button" className="popup-fechar" onClick={fechar} aria-label="Fechar">
          ×
        </button>
        {/* foco automático só com mouse: no celular abriria o teclado por cima */}
        <FormCaptura cupom={cupom} origem={origem} autoFocus={window.matchMedia('(pointer: fine)').matches}
          aoEnviar={() => setEnviado(true)}
        />
        <button type="button" className="popup-agora-nao" onClick={fechar}>
          {enviado ? 'Fechar' : 'Agora não'}
        </button>
      </div>
    </div>
  );
}
