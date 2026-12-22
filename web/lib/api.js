export const API = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3333').replace(/\/$/, '');

/** Os dados da home. Revalida a cada minuto para o painel refletir rápido. */
export async function buscarSite() {
  const r = await fetch(`${API}/api/site`, { next: { revalidate: 60 } });
  if (!r.ok) throw new Error('Não consegui carregar o catálogo.');
  return r.json();
}

export async function buscarProduto(slug) {
  const r = await fetch(`${API}/api/produtos/${encodeURIComponent(slug)}`, {
    next: { revalidate: 60 },
  });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error('Não consegui carregar o produto.');
  return r.json();
}

export const imagemCheia = (caminho) =>
  !caminho ? null : caminho.startsWith('http') ? caminho : `${API}${caminho}`;

export const formatarPreco = (v) =>
  v == null ? 'Consultar' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Monta a mensagem do WhatsApp a partir do modelo do painel.
 * Mesma regra da prévia no painel (api/public/admin/admin.js → montarMensagem).
 */
export function montarMensagem(cfgZap = {}, produto, url) {
  if (!produto) return cfgZap.mensagem_geral?.trim() || 'Oi! Vi o site de vocês.';
  const valores = {
    mensagem:
      produto.zap_mensagem?.trim() || cfgZap.mensagem_padrao?.trim() || `Oi! Vi "${produto.nome}" no site e queria saber mais.`,
    produto: produto.nome,
    preco: produto.preco == null ? 'a consultar' : formatarPreco(produto.preco),
    categoria: NOMES_CATEGORIA[produto.categoria] ?? produto.categoria,
    link: url || '',
  };
  const modelo = cfgZap.modelo_produto?.trim() || '{mensagem}';
  return modelo
    .replace(/\{(\w+)\}/g, (m, k) => (k in valores ? valores[k] : m))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Link do WhatsApp já com a mensagem formatada. */
export function linkWhatsapp(numero, produto, cfgZap = {}, urlSite = '') {
  const base = String(urlSite ?? '').trim().replace(/\/$/, '');
  const url = produto && base ? `${base}/produto/${produto.slug}` : '';
  const texto = montarMensagem(cfgZap, produto, url);
  return `https://wa.me/${String(numero ?? '').replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`;
}

export const NOMES_CATEGORIA = {
  pipa: 'Pipas',
  linha: 'Linha',
  carretel: 'Carretel',
  fogo: 'Fogos',
  brinquedo: 'Brinquedos',
  outro: 'Outros',
};
