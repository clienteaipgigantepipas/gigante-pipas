import { buscarSite } from '@/lib/api';
import Tema from '@/components/Tema';
import Cabecalho from '@/components/Cabecalho';
import Capa from '@/components/Capa';
import Catalogo from '@/components/Catalogo';
import CapturaContato from '@/components/CapturaContato';
import PopupCaptura from '@/components/PopupCaptura';
import FundoSite from '@/components/FundoSite';
import Rodape from '@/components/Rodape';

// sempre busca na hora: o que o painel salva aparece no próximo carregamento
export const dynamic = 'force-dynamic';

// usado só se a API estiver fora do ar
const ZAP_RESERVA = (process.env.NEXT_PUBLIC_WHATSAPP_RESERVA ?? '5511972488192').replace(/\D/g, '');

export default async function Home() {
  let dados;
  try {
    dados = await buscarSite();
  } catch {
    return (
      <main className="container" style={{ padding: '4rem 0' }}>
        <h1>Site em manutenção</h1>
        <p>
          Chame no{' '}
          <a href={`https://wa.me/${ZAP_RESERVA}`} style={{ color: 'inherit' }}>WhatsApp</a>{' '}
          que a gente te atende na hora.
        </p>
      </main>
    );
  }

  const { loja = {}, hero = {}, tema = {}, cupom = {}, imagens = {}, produtos = [], textos = {}, whatsapp = {} } = dados;

  return (
    <>
      <Tema tema={tema} />
      <FundoSite imagens={imagens} />
      <Cabecalho loja={loja} imagens={imagens} textos={textos} whatsapp={whatsapp} />
      <main>
        <Capa hero={hero} imagens={imagens} temCaptura={!!cupom.ativo} />
        <Catalogo produtos={produtos} loja={loja} textos={textos} whatsapp={whatsapp} imagens={imagens} />
        <CapturaContato cupom={cupom} />
      </main>
      <Rodape loja={loja} />
      <PopupCaptura cupom={cupom} />
    </>
  );
}
