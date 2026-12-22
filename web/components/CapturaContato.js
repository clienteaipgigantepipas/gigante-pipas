'use client';

import FormCaptura from '@/components/FormCaptura';

/** Seção fixa de captura no fim da página (o pop-up usa o mesmo formulário). */
export default function CapturaContato({ cupom = {}, origem = null }) {
  if (!cupom.ativo) return null;

  return (
    <section className="container" id="contato">
      <div className="cupom">
        <FormCaptura cupom={cupom} origem={origem} />
      </div>
    </section>
  );
}
