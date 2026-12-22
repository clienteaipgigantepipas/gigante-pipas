import Link from 'next/link';
import { imagemCheia, linkWhatsapp } from '@/lib/api';

export default function Cabecalho({ loja = {}, imagens = {}, textos = {}, whatsapp = {} }) {
  const logo = imagemCheia(imagens.logo);
  const fundo = imagemCheia(imagens.cabecalho);

  return (
    <header className={fundo ? 'cabecalho com-imagem' : 'cabecalho'}>
      {fundo ? <img className="cabecalho-fundo" src={fundo} alt="" aria-hidden="true" /> : null}
      <div className="container interno">
        <Link href="/" className="marca">
          {logo ? <img src={logo} alt="" width={38} height={38} /> : null}
          <span>{loja.nome ?? 'Gigante Pipas'}</span>
        </Link>
        <a
          className="btn-zap"
          href={linkWhatsapp(loja.whatsapp, null, whatsapp)}
          target="_blank"
          rel="noopener noreferrer"
        >
          {textos.botao_cabecalho || 'Chamar no WhatsApp'}
        </a>
      </div>
    </header>
  );
}
