'use client';

import { useEffect, useRef, useState } from 'react';
import FormCaptura from '@/components/FormCaptura';
import { API } from '@/lib/api';

/** Avisa a API de como o pop-up foi fechado. Não guarda nada da pessoa; se falhar, ignora. */
function contarFechamento(como, enviado, origem) {
  try {
    fetch(`${API}/api/popup/fechou`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ como, enviado, origem }),
      keepalive: true, // chega mesmo se a pessoa sair da página logo em seguida
    }).catch(() => {});
  } catch { /* navegador sem fetch: só não conta */ }
}

/**
 * Pop-up de captura: abre em TODO carregamento da página (entrar, refresh, voltar pelo histórico).
 * Fechar só esconde até o próximo carregamento. Cada fechamento é contado no painel
 * (x, "Agora não" ou fora/Esc).
 */
export default function PopupCaptura({ cupom = {}, origem = null }) {
  const [aberto, setAberto] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const enviadoRef = useRef(false); // o Esc lê o valor atual, não o de quando abriu

  const ligado = !!cupom.ativo && cupom.popup !== false;

  useEffect(() => {
    if (!ligado) return;
    const atraso = Math.min(60, Math.max(0, Number(cupom.popup_atraso) || 0)) * 1000;
    let t;
    const abrir = () => {
      clearTimeout(t);
      t = setTimeout(() => { setEnviado(false); enviadoRef.current = false; setAberto(true); }, atraso);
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
    const tecla = (e) => e.key === 'Escape' && fechar('fora');
    window.addEventListener('keydown', tecla);
    return () => {
      document.body.style.overflow = anterior;
      window.removeEventListener('keydown', tecla);
    };
  }, [aberto]);

  function fechar(como) {
    setAberto(false);
    contarFechamento(como, enviadoRef.current, origem);
  }

  if (!ligado || !aberto) return null;

  return (
    <div className="popup-fundo" onMouseDown={(e) => e.target === e.currentTarget && fechar('fora')}>
      <div className="popup cupom" role="dialog" aria-modal="true" aria-label={cupom.titulo || 'Cadastro'}>
        <button type="button" className="popup-fechar" onClick={() => fechar('x')} aria-label="Fechar">
          ×
        </button>
        {/* foco automático só com mouse: no celular abriria o teclado por cima */}
        <FormCaptura cupom={cupom} origem={origem} autoFocus={window.matchMedia('(pointer: fine)').matches}
          aoEnviar={() => { setEnviado(true); enviadoRef.current = true; }}
        />
        <button type="button" className="popup-agora-nao" onClick={() => fechar('agora_nao')}>
          {enviado ? 'Fechar' : 'Agora não'}
        </button>
      </div>
    </div>
  );
}
