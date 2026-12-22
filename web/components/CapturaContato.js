'use client';

import { useState } from 'react';
import { API } from '@/lib/api';

const pontuar = (t) => {
  const limpo = (t ?? '').trim();
  return !limpo || /[.!?]$/.test(limpo) ? limpo : `${limpo}.`;
};

export default function CapturaContato({ cupom = {}, origem = null }) {
  const [estado, setEstado] = useState('parado'); // parado | enviando | pronto | erro
  const [resposta, setResposta] = useState(null);

  if (!cupom.ativo) return null;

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
      const corpo = await r.json();
      if (!r.ok) throw new Error(corpo.erro ?? 'Não consegui enviar.');
      setResposta(corpo);
      setEstado('pronto');
    } catch (e) {
      setResposta({ erro: e.message });
      setEstado('erro');
    }
  }

  return (
    <section className="container" id="contato">
      <div className="cupom">
        <h2>{cupom.titulo || 'Fique por dentro das novidades'}</h2>
        <p>
          {[pontuar(cupom.texto), cupom.chamada || 'Deixa seu nome e WhatsApp.'].filter(Boolean).join(' ')}
        </p>

        {estado === 'pronto' ? (
          <div className="resposta">
            <p>
              {resposta?.sucesso ||
                (resposta?.codigo ? 'Pronto! Mostre esse código no balcão:' : 'Pronto! Recebemos seu contato.')}
            </p>
            {resposta?.codigo ? <span className="codigo">{resposta.codigo}</span> : null}
          </div>
        ) : (
          <>
            <form onSubmit={enviar}>
              <label className="escondido" htmlFor="empresa">Não preencha</label>
              <input className="escondido" id="empresa" name="empresa" tabIndex={-1} autoComplete="off" />

              <input name="nome" placeholder="Seu nome" required minLength={2} maxLength={80} autoComplete="name" />
              <input
                name="whatsapp"
                placeholder="WhatsApp com DDD"
                required
                inputMode="tel"
                autoComplete="tel"
              />
              <button type="submit" disabled={estado === 'enviando'}>
                {estado === 'enviando' ? 'Enviando...' : cupom.botao || 'Quero receber'}
              </button>
            </form>
            {cupom.consentimento ? <p className="consentimento">{cupom.consentimento}</p> : null}
            {estado === 'erro' ? (
              <p className="resposta" style={{ color: '#fca5a5' }}>{resposta?.erro}</p>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
