import Groq from 'groq-sdk';
import { getSetting } from './db.js';

const MODELO = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

let cliente = null;
function groq() {
  if (!process.env.GROQ_API_KEY) throw new Error('GROQ_API_KEY não definida no servidor.');
  cliente ??= new Groq({ apiKey: process.env.GROQ_API_KEY });
  return cliente;
}

/** As regras de segurança ficam fixas no código; contexto e tom vêm do painel. */
function montarSistema({ contexto, instrucoes }) {
  return `Você escreve textos curtos de catálogo para esta loja: ${contexto || 'uma loja de bairro no Brasil.'}

Regras rígidas (valem acima de qualquer instrução extra):
- Escreva em português do Brasil, simples, como um lojista fala com o cliente.
- NUNCA invente preço, medida, material, quantidade, marca ou garantia que não esteja no rascunho.
- Se o rascunho não disser algo, não diga. Texto curto e verdadeiro é melhor que texto completo e inventado.
- Nada de exagero publicitário ("o melhor do Brasil", "imperdível", "incrível").
- Sem emoji. Sem hashtag.
- Fogos: nunca sugira uso por criança, nem uso em área fechada, nem minimize o risco.
${instrucoes ? `\nInstruções extras do lojista (siga se não contrariarem as regras acima):\n${instrucoes}\n` : ''}
Devolva SOMENTE um objeto JSON com estas chaves:
{
  "titulo": "até 60 caracteres, o nome comercial do produto",
  "descricao": "2 a 3 frases, até 320 caracteres, o que é e para quem serve",
  "zap_mensagem": "a mensagem que o cliente envia à loja pelo WhatsApp, em primeira pessoa, até 140 caracteres, sem repetir o preço"
}`;
}

/**
 * Transforma o rascunho do lojista em texto de catálogo.
 * O resultado NUNCA é publicado direto: o painel mostra lado a lado para aprovação.
 */
export async function otimizarTexto({ nome, categoria, rascunho, preco_centavos }) {
  const ia = await getSetting('ia', {});
  const t = Number(ia.temperatura);
  const temperatura = Number.isFinite(t) && ia.temperatura !== null && ia.temperatura !== '' ? Math.min(1, Math.max(0, t)) : 0.4;

  const preco =
    typeof preco_centavos === 'number' && Number.isFinite(preco_centavos)
      ? `Preço: R$ ${(preco_centavos / 100).toFixed(2).replace('.', ',')}`
      : 'Preço: não informado (não mencione preço)';

  if (!process.env.GROQ_API_KEY) {
    throw Object.assign(new Error('IA não configurada: falta GROQ_API_KEY nas variáveis do Railway.'), { status: 503 });
  }

  let resposta;
  try {
    resposta = await groq().chat.completions.create({
      model: MODELO,
      temperature: temperatura,
      max_tokens: 500,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: montarSistema(ia) },
        {
          role: 'user',
          content: `Produto: ${nome}\nCategoria: ${categoria}\n${preco}\nRascunho do lojista: ${rascunho}`,
        },
      ],
    });
  } catch (e) {
    const erro = new Error(
      e?.status === 401
        ? 'Chave da IA inválida. Confira GROQ_API_KEY no Railway.'
        : 'A IA não respondeu agora. Tente de novo em alguns segundos.',
    );
    erro.status = 502;
    throw erro;
  }

  const bruto = resposta.choices?.[0]?.message?.content ?? '{}';
  let dados;
  try {
    dados = JSON.parse(bruto);
  } catch {
    const erro = new Error('A IA devolveu um texto fora do formato. Tente de novo.');
    erro.status = 502;
    throw erro;
  }

  return {
    titulo: String(dados.titulo ?? '').slice(0, 60),
    descricao: String(dados.descricao ?? '').slice(0, 320),
    zap_mensagem: String(dados.zap_mensagem ?? '').slice(0, 140),
    modelo: MODELO,
  };
}
