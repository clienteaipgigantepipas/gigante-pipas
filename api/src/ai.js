import Groq from 'groq-sdk';
import { getSetting } from './db.js';

const MODELO = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

// muda sozinho se a Groq desativar o MODELO (ver modeloDisponivel)
let modeloAtual = MODELO;
// preferidos, na ordem, caso o configurado deixe de existir
const RESERVAS = ['llama-3.3-70b-versatile', 'openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant'];

const detalhe = (e) => e?.error?.error?.message || e?.error?.message || e?.message || String(e);
const erroDeModelo = (e) =>
  (e?.status === 404 || e?.status === 400) && /model|decommission/i.test(detalhe(e)) && !/json/i.test(detalhe(e));

function mensagemDeErro(e) {
  if (e?.status === 401) return 'Chave da IA inválida. Confira GROQ_API_KEY no Railway.';
  if (e?.status === 403) return 'A conta da Groq bloqueou o acesso. Confira a chave e a conta em console.groq.com.';
  if (e?.status === 429) return 'Limite de uso da IA atingido. Espere um minuto e tente de novo.';
  if (erroDeModelo(e)) return 'O modelo de IA configurado não existe mais na Groq. Troque GROQ_MODEL no Railway.';
  if (e?.status === 400) return 'A IA recusou o pedido. Tente reescrever o rascunho e gerar de novo.';
  return 'A IA não respondeu agora. Tente de novo em alguns segundos.';
}

/** Um modelo de texto ativo na conta, de preferência um dos RESERVAS. */
async function modeloDisponivel(evitar) {
  try {
    const { data = [] } = await groq().models.list();
    const ids = data.filter((m) => m.active !== false).map((m) => m.id).filter((id) => id !== evitar);
    return (
      RESERVAS.find((id) => ids.includes(id)) ||
      ids.find((id) => !/whisper|guard|tts|playai|orpheus|distil|compound/i.test(id)) ||
      null
    );
  } catch (e) {
    console.error('[ia] não consegui listar os modelos:', detalhe(e));
    return null;
  }
}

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

  const pedir = (model) =>
    groq().chat.completions.create({
      model,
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

  let resposta;
  let usado = modeloAtual;
  try {
    try {
      resposta = await pedir(usado);
    } catch (e) {
      if (!erroDeModelo(e)) throw e;
      // modelo desativado ou inexistente na Groq: escolhe outro disponível e tenta de novo
      console.error(`[ia] modelo "${usado}" indisponível (${detalhe(e)}), procurando outro`);
      const outro = await modeloDisponivel(usado);
      if (!outro) throw e;
      usado = outro;
      resposta = await pedir(usado);
      modeloAtual = usado;
      console.error(`[ia] usando o modelo "${usado}". Para fixar, defina GROQ_MODEL=${usado} no Railway.`);
    }
  } catch (e) {
    console.error('[ia] falhou:', e?.status, detalhe(e));
    const erro = new Error(mensagemDeErro(e));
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
    modelo: usado,
  };
}
