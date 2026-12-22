'use client';

import { useId, useState } from 'react';
import { API } from '@/lib/api';

export const CHAVE_ENVIADO = 'gp_lead_ok';

const pontuar = (t) => {
  const limpo = (t ?? '').trim();
  return !limpo || /[.!?]$/.test(limpo) ? limpo : `${limpo}.`;
};

/** (11) 98888-7777 enquanto digita; a API guarda só os dígitos. */
function mascarar(valor) {
  const d = valor.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '').slice(0, 11);
  if (d.length <= 2) return d.length ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** Formulário de nome + WhatsApp, usado no pop-up e na seção da página. */
export default function FormCaptura({ cupom = {}, origem = null, Titulo = 'h2', autoFocus = false, aoEnviar }) {
  const id = useId();
  const [estado, setEstado] = useState('parado'); // parado | enviando | pronto | erro
  const [resposta, setResposta] = useState(null);
  const [zap, setZap] = useState('');

  async function enviar(evento) {
    evento.preventDefault();
    const dados = new FormData(evento.currentTarget);
    setEstado('enviando');

    try {
      const r = await fetch(`${API}/api/leads`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          nome: dados.get('nome'),
          whatsapp: dados.get('whatsapp'),
          armadilha: dados.get('empresa'), // campo isca para robô
          origem,
        }),
      });
      const corpo = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(corpo.erro ?? 'Não consegui enviar. Tente de novo.');
      setResposta(corpo);
      setEstado('pronto');
      try { localStorage.setItem(CHAVE_ENVIADO, String(Date.now())); } catch {}
      aoEnviar?.(corpo);
    } catch (e) {
      setResposta({ erro: e.message === 'Failed to fetch' ? 'Sem conexão. Tente de novo.' : e.message });
      setEstado('erro');
    }
  }

  return (
    <>
      <Titulo id={`${id}-titulo`}>{cupom.titulo || 'Fique por dentro das novidades'}</Titulo>
      <p>{[pontuar(cupom.texto), cupom.chamada || 'Deixa seu nome e WhatsApp.'].filter(Boolean).join(' ')}</p>

      {estado === 'pronto' ? (
        <div className="resposta" role="status">
          <p>
            {resposta?.sucesso ||
              (resposta?.codigo ? 'Pronto! Mostre esse código no balcão:' : 'Pronto! Recebemos seu contato.')}
          </p>
          {resposta?.codigo ? <span className="codigo">{resposta.codigo}</span> : null}
        </div>
      ) : (
        <>
          <form onSubmit={enviar}>
            {/* armadilha para robô: invisível para pessoas e leitores de tela */}
            <div className="escondido" aria-hidden="true">
              <input name="empresa" tabIndex={-1} autoComplete="off" />
            </div>

            <input
              name="nome"
              aria-label="Seu nome"
              placeholder="Seu nome"
              required
              minLength={2}
              maxLength={80}
              autoComplete="name"
              autoFocus={autoFocus}
            />
            <input
              name="whatsapp"
              type="tel"
              aria-label="WhatsApp com DDD"
              placeholder="WhatsApp com DDD"
              required
              inputMode="tel"
              autoComplete="tel"
              value={zap}
              onChange={(e) => setZap(mascarar(e.target.value))}
              pattern="\(\d{2}\) \d{4,5}-\d{4}"
              title="Número com DDD, ex: (11) 98888-7777"
            />
            <button type="submit" disabled={estado === 'enviando'}>
              {estado === 'enviando' ? 'Enviando...' : cupom.botao || 'Quero receber'}
            </button>
          </form>
          {estado === 'erro' ? (
            <p className="resposta erro" role="alert">{resposta?.erro}</p>
          ) : null}
          {cupom.consentimento ? <p className="consentimento">{cupom.consentimento}</p> : null}
        </>
      )}
    </>
  );
}
