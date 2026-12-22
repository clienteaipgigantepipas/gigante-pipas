import Groq from 'groq-sdk';
import { getSetting } from './db.js';

const MODELO = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

// muda sozinho se a Groq desativar o MODELO (ver modeloDisponivel)
let modeloAtual = MODELO;
// preferidos, na ordem, caso o configurado deixe de existir (os menores gastam menos do plano gratuito)
const RESERVAS = ['llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant', 'openai/gpt-oss-120b'];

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

/** JSON puro, ou o primeiro {...} dentro do texto (com ou sem ```json). */
function lerJson(texto) {
  const t = String(texto ?? '').trim();
  for (const tentativa of [t, t.match(/\{[\s\S]*\}/)?.[0]]) {
    if (!tentativa) continue;
    try {
      const v = JSON.parse(tentativa);
      if (v && typeof v === 'object') return v;
    } catch { /* tenta a próxima */ }
  }
  return null;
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

  const mensagens = [
    { role: 'system', content: montarSistema(ia) },
    {
      role: 'user',
      content: `Produto: ${nome}\nCategoria: ${categoria}\n${preco}\nRascunho do lojista: ${rascunho}`,
    },
  ];
  // Plano gratuito da Groq: max_tokens conta no limite por minuto, então começa baixo.
  // Modelos que "pensam" (gpt-oss, qwen...) gastam tokens raciocinando antes do JSON,
  // por isso pedem raciocínio curto e um pouco mais de folga. Só se a resposta vier
  // cortada (ou o JSON quebrar) é que tenta UMA vez com o limite maior.
  const pensa = (model) => /gpt-oss|qwen|deepseek|r1/i.test(model);
  const limites = (model) => (pensa(model) ? [700, 1400] : [450, 800]);
  const pedir = (model, max_tokens, jsonEstrito) =>
    groq().chat.completions.create({
      model,
      temperature: temperatura,
      max_tokens,
      ...(/gpt-oss/i.test(model) ? { reasoning_effort: 'low' } : {}),
      ...(jsonEstrito ? { response_format: { type: 'json_object' } } : {}),
      messages: mensagens,
    });
  const pedirComFolga = async (model) => {
    const [baixo, alto] = limites(model);
    let r;
    try {
      r = await pedir(model, baixo, true);
    } catch (e) {
      // o modo JSON estrito da Groq recusou (em geral resposta cortada): mais folga, sem o modo estrito
      if (!(e?.status === 400 && /json/i.test(detalhe(e)))) throw e;
      console.error(`[ia] "${model}" falhou no JSON com ${baixo} tokens (${detalhe(e)}), tentando com ${alto}`);
      return pedir(model, alto, false);
    }
    if (r.choices?.[0]?.finish_reason === 'length' && !lerJson(r.choices?.[0]?.message?.content)) {
      console.error(`[ia] "${model}" cortou a resposta em ${baixo} tokens, tentando com ${alto}`);
      return pedir(model, alto, true);
    }
    return r;
  };

  let resposta;
  let usado = modeloAtual;
  try {
    try {
      resposta = await pedirComFolga(usado);
    } catch (e) {
      if (!erroDeModelo(e)) throw e;
      // modelo desativado ou inexistente na Groq: escolhe outro disponível e tenta de novo
      console.error(`[ia] modelo "${usado}" indisponível (${detalhe(e)}), procurando outro`);
      const outro = await modeloDisponivel(usado);
      if (!outro) throw e;
      usado = outro;
      console.error(`[ia] tentando o modelo "${usado}"`);
      resposta = await pedirComFolga(usado);
      modeloAtual = usado;
      console.error(`[ia] usando o modelo "${usado}". Para fixar, defina GROQ_MODEL=${usado} no Railway.`);
    }
  } catch (e) {
    console.error('[ia] falhou com', `"${usado}":`, e?.status, detalhe(e));
    const erro = new Error(mensagemDeErro(e));
    erro.status = 502;
    throw erro;
  }

  const dados = lerJson(resposta.choices?.[0]?.message?.content);
  if (!dados) {
    console.error('[ia] resposta fora do formato:', String(resposta.choices?.[0]?.message?.content).slice(0, 300));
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
