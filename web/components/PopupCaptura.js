'use client';

import { useEffect, useState } from 'react';
import FormCaptura, { CHAVE_ENVIADO } from '@/components/FormCaptura';

const CHAVE_FECHADO = 'gp_popup_fechado';

/**
 * Pop-up de captura que abre ao entrar no site.
 * Não volta a abrir para quem já deixou o contato, nem na mesma visita depois de fechado.
 */
export default function PopupCaptura({ cupom = {}, origem = null }) {
  const [aberto, setAberto] = useState(false);
  const [enviado, setEnviado] = useState(false);

  const ligado = !!cupom.ativo && cupom.popup !== false;

  useEffect(() => {
    if (!ligado) return;
    // ?popup na URL força abrir (para o lojista testar), ignorando o que o navegador lembra
    const forcar = new URLSearchParams(window.location.search).has('popup');
    if (!forcar) {
      try {
        if (localStorage.getItem(CHAVE_ENVIADO) || sessionStorage.getItem(CHAVE_FECHADO)) return;
      } catch {}
    }
    const atraso = Math.max(0, Number(cupom.popup_atraso) || 0) * 1000;
    const t = setTimeout(() => setAberto(true), atraso);
    return () => clearTimeout(t);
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
    try { sessionStorage.setItem(CHAVE_FECHADO, '1'); } catch {}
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
