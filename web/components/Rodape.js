export default function Rodape({ loja = {} }) {
  return (
    <footer className="rodape">
      <div className="container linhas">
        <div>
          <strong>{loja.nome ?? 'Gigante Pipas'}</strong>
          {loja.endereco ?? 'Rua Leon, 134 — Mirizola, Cotia - SP'}
        </div>
        <div>
          <strong>Horário</strong>
          {loja.horario ?? 'Seg a Sáb, 9h às 19h'}
        </div>
        <div>
          <strong>WhatsApp</strong>
          {loja.whatsapp
            ? loja.whatsapp.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')
            : '(11) 97248-8192'}
        </div>
      </div>
      {loja.instagram ? (
        <div className="container" style={{ marginTop: '1rem' }}>
          <a
            href={`https://instagram.com/${loja.instagram.replace(/^@/, '')}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: 'inherit' }}
          >
            @{loja.instagram.replace(/^@/, '')}
          </a>
        </div>
      ) : null}
      {loja.aviso_rodape ? (
        <div className="container" style={{ marginTop: '1.4rem', fontSize: '.8rem' }}>
          {loja.aviso_rodape}
        </div>
      ) : null}
    </footer>
  );
}
