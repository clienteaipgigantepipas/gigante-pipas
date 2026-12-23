/* Painel da Gigante Pipas — sem framework, roda direto no celular. */

const $ = (s) => document.querySelector(s);
const API = '/api/admin';
let editando = null;      // id do produto aberto no modal, ou null
let sugestaoIA = null;

/* ------------------------------------------------------------ utilidades */

async function chamar(caminho, opcoes = {}) {
  const r = await fetch(API + caminho, { credentials: 'same-origin', ...opcoes });
  if (r.status === 401) { mostrarLogin(); throw new Error('Sessão expirada.'); }
  const tipo = r.headers.get('content-type') ?? '';
  const corpo = tipo.includes('json') ? await r.json() : null;
  if (!r.ok) throw new Error(corpo?.erro ?? 'Algo deu errado.');
  return corpo;
}

let timerAviso;
function avisar(texto, tipo = 'ok') {
  const el = $('#aviso');
  el.textContent = texto;
  el.className = `aviso ${tipo}`;
  el.hidden = false;
  clearTimeout(timerAviso);
  timerAviso = setTimeout(() => (el.hidden = true), 3200);
}

const dinheiro = (v) =>
  v == null ? 'Consultar' : `R$ ${(v / 100).toFixed(2).replace('.', ',')}`;

/* ---------------------------------------------------------------- login */

function mostrarLogin() { $('#login').hidden = false; $('#app').hidden = true; }
function mostrarApp()   { $('#login').hidden = true;  $('#app').hidden = false; }

$('#form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const erro = $('#erro-login');
  erro.hidden = true;
  try {
    const r = await fetch(`${API}/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ senha: $('#senha').value }),
    });
    if (!r.ok) throw new Error((await r.json()).erro ?? 'Senha incorreta.');
    $('#senha').value = '';
    mostrarApp();
    iniciar();
  } catch (err) {
    erro.textContent = err.message;
    erro.hidden = false;
  }
});

$('#sair').addEventListener('click', async () => {
  await fetch(`${API}/logout`, { method: 'POST', credentials: 'same-origin' });
  mostrarLogin();
});

/* ----------------------------------------------------------------- abas */

document.querySelectorAll('.aba').forEach((botao) => {
  botao.addEventListener('click', () => {
    document.querySelectorAll('.aba').forEach((b) => b.classList.toggle('ativa', b === botao));
    for (const nome of ['produtos', 'identidade', 'contatos']) {
      $(`#painel-${nome}`).hidden = nome !== botao.dataset.aba;
    }
    const falhou = (e) => e.message !== 'Sessão expirada.' && avisar(e.message, 'ruim');
    if (botao.dataset.aba === 'contatos') carregarContatos().catch(falhou);
    if (botao.dataset.aba === 'contatos') ligarAutoPopup(); else desligarAutoPopup();
    if (botao.dataset.aba === 'identidade') carregarIdentidade().catch(falhou);
  });
});

/* ------------------------------------------------------------- produtos */

async function carregarProdutos() {
  const produtos = await chamar('/produtos');
  const lista = $('#lista-produtos');

  if (!produtos.length) {
    lista.innerHTML = '<p class="dica">Nenhum produto ainda. Clique em "Novo produto" para começar.</p>';
    return;
  }

  lista.innerHTML = '';
  for (const p of produtos) {
    const card = document.createElement('article');
    card.className = 'card';

    const img = document.createElement('img');
    img.src = p.imagens[0]?.url ?? '';
    img.alt = p.nome;
    img.loading = 'lazy';
    if (!p.imagens.length) img.style.visibility = 'hidden';

    const corpo = document.createElement('div');
    corpo.className = 'corpo';

    const nome = document.createElement('div');
    nome.className = 'nome';
    nome.textContent = p.nome;

    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = `${p.categoria} · ${dinheiro(p.preco_centavos)} · ${p.imagens.length} foto(s)`;

    const tags = document.createElement('div');
    if (!p.ativo) tags.append(etiqueta('oculto no site', 'oculto'));
    if (p.destaque) tags.append(etiqueta('destaque', 'destaque'));

    corpo.append(nome, meta, tags);

    const acoes = document.createElement('div');
    acoes.className = 'acoes';
    const editar = document.createElement('button');
    editar.textContent = 'Editar';
    editar.onclick = () => abrirModal(p);
    const apagar = document.createElement('button');
    apagar.textContent = 'Apagar';
    apagar.onclick = async () => {
      if (!confirm(`Apagar "${p.nome}"? Isso não volta.`)) return;
      await chamar(`/produtos/${p.id}`, { method: 'DELETE' });
      avisar('Produto apagado.');
      carregarProdutos();
    };
    acoes.append(editar, apagar);

    card.append(img, corpo, acoes);
    lista.append(card);
  }
}

function etiqueta(texto, classe) {
  const s = document.createElement('span');
  s.className = `etiqueta ${classe}`;
  s.textContent = texto;
  return s;
}

/* ----------------------------------------------------- modal de produto */

const modal = $('#modal-produto');

function abrirModal(p = null) {
  editando = p?.id ?? null;
  sugestaoIA = null;
  $('#modal-titulo').textContent = p ? 'Editar produto' : 'Novo produto';
  $('#p-nome').value = p?.nome ?? '';
  $('#p-categoria').value = p?.categoria ?? 'pipa';
  $('#p-preco').value = p?.preco_centavos == null ? '' : (p.preco_centavos / 100).toFixed(2).replace('.', ',');
  $('#p-rascunho').value = p?.rascunho ?? '';
  $('#p-descricao').value = p?.descricao ?? '';
  $('#p-zap').value = p?.zap_mensagem ?? '';
  $('#p-destaque').checked = !!p?.destaque;
  $('#p-ativo').checked = p ? p.ativo : true;
  $('#p-fotos').value = '';
  $('#comparacao').hidden = true;
  $('#erro-produto').hidden = true;

  const previa = $('#previa-fotos');
  previa.innerHTML = '';
  for (const im of p?.imagens ?? []) {
    const i = document.createElement('img');
    i.src = im.url;
    i.alt = '';
    previa.append(i);
  }
  modal.showModal();
}

$('#novo-produto').addEventListener('click', () => abrirModal());
$('#cancelar').addEventListener('click', () => modal.close());

$('#p-fotos').addEventListener('change', (e) => {
  const previa = $('#previa-fotos');
  previa.innerHTML = '';
  for (const arquivo of [...e.target.files].slice(0, 3)) {
    const i = document.createElement('img');
    i.src = URL.createObjectURL(arquivo);
    i.alt = '';
    i.onload = () => URL.revokeObjectURL(i.src);
    previa.append(i);
  }
});

/* IA: sugere, nunca publica sozinha */
$('#btn-ia').addEventListener('click', async () => {
  const botao = $('#btn-ia');
  const rascunho = $('#p-rascunho').value.trim();
  if (rascunho.length < 5) return avisar('Escreva pelo menos uma frase no rascunho.', 'ruim');

  botao.disabled = true;
  botao.textContent = 'Pensando...';
  try {
    sugestaoIA = await chamar('/ia/otimizar', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        nome: $('#p-nome').value,
        categoria: $('#p-categoria').value,
        rascunho,
        preco: $('#p-preco').value.replace(',', '.') || null,
      }),
    });
    $('#lado-voce').textContent = rascunho;
    $('#ia-titulo').textContent = sugestaoIA.titulo;
    $('#ia-descricao').textContent = sugestaoIA.descricao;
    $('#ia-zap').textContent = sugestaoIA.zap_mensagem;
    $('#comparacao').hidden = false;
  } catch (e) {
    avisar(e.message, 'ruim');
  } finally {
    botao.disabled = false;
    botao.textContent = 'Melhorar o texto com IA';
  }
});

$('#aceitar-ia').addEventListener('click', () => {
  if (!sugestaoIA) return;
  if (sugestaoIA.titulo) $('#p-nome').value = sugestaoIA.titulo;
  $('#p-descricao').value = sugestaoIA.descricao;
  $('#p-zap').value = sugestaoIA.zap_mensagem;
  avisar('Texto aplicado. Revise e salve.');
});

$('#salvar-produto').addEventListener('click', async () => {
  const erro = $('#erro-produto');
  erro.hidden = true;

  const corpo = {
    nome: $('#p-nome').value.trim(),
    categoria: $('#p-categoria').value,
    preco: $('#p-preco').value.trim().replace(',', '.') || null,
    rascunho: $('#p-rascunho').value,
    descricao: $('#p-descricao').value,
    zap_mensagem: $('#p-zap').value,
    destaque: $('#p-destaque').checked,
    ativo: $('#p-ativo').checked,
  };

  const botaoSalvar = $('#salvar-produto');
  botaoSalvar.disabled = true;
  try {
    const salvo = editando
      ? await chamar(`/produtos/${editando}`, {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(corpo),
        })
      : await chamar('/produtos', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(corpo),
        });

    const arquivos = $('#p-fotos').files;
    if (arquivos.length) {
      const dados = new FormData();
      for (const a of [...arquivos].slice(0, 3)) dados.append('fotos', a);
      editando = salvo.id;
      await chamar(`/produtos/${salvo.id}/imagens`, { method: 'POST', body: dados });
    }

    modal.close();
    avisar('Produto salvo.');
    carregarProdutos();
  } catch (e) {
    erro.textContent = e.message;
    erro.hidden = false;
  } finally {
    botaoSalvar.disabled = false;
  }
});

/* ----------------------------------------------------------- identidade */

let config = {};

/** Mesma regra do site (web/lib/api.js → montarMensagem). */
function montarMensagem(cfgZap = {}, produto, url) {
  const preco = produto.preco == null ? 'a consultar'
    : `R$ ${Number(produto.preco).toFixed(2).replace('.', ',')}`;
  const valores = {
    mensagem: produto.zap_mensagem?.trim() || cfgZap.mensagem_padrao || 'Oi! Vi esse produto no site.',
    produto: produto.nome, preco, categoria: produto.categoria, link: url || '',
  };
  const modelo = cfgZap.modelo_produto || '{mensagem}';
  return modelo.replace(/\{(\w+)\}/g, (m, k) => (k in valores ? valores[k] : m))
    .replace(/\n{3,}/g, '\n\n').trim();
}

function atualizarPreviaZap() {
  const cfgZap = {
    modelo_produto: document.querySelector('[data-campo="whatsapp.modelo_produto"]').value,
    mensagem_padrao: document.querySelector('[data-campo="whatsapp.mensagem_padrao"]').value,
  };
  const site = (document.querySelector('[data-campo="loja.url_site"]').value || 'https://seusite.com.br').replace(/\/$/, '');
  $('#previa-zap').textContent = montarMensagem(
    cfgZap,
    { nome: 'Pipa Seda Média', preco: 12.9, categoria: 'pipa', zap_mensagem: '' },
    `${site}/produto/pipa-seda-media`,
  );
}
document.querySelectorAll('[data-campo^="whatsapp."], [data-campo="loja.url_site"]')
  .forEach((el) => el.addEventListener('input', atualizarPreviaZap));

function lerCampo(el) {
  if (el.type === 'checkbox') return el.checked;
  const v = el.value;
  if (el.dataset.tipo === 'digitos') return v.replace(/\D/g, '');
  if (el.dataset.tipo === 'maiusculo') return v.trim().toUpperCase();
  if (el.dataset.tipo === 'numero') return v === '' ? null : Number(v);
  return v;
}

async function carregarIdentidade() {
  const [slots, cfg] = await Promise.all([chamar('/slots'), chamar('/settings')]);
  config = cfg;

  document.querySelectorAll('[data-campo]').forEach((el) => {
    const [chave, campo] = el.dataset.campo.split('.');
    const v = cfg[chave]?.[campo];
    if (el.type === 'checkbox') el.checked = !!v;
    else el.value = v ?? '';
  });
  atualizarPreviaZap();
  document.querySelectorAll('input[type=range]').forEach((el) => el.dispatchEvent(new Event('input')));

  const nomes = {
    logo: 'Logo do topo',
    cabecalho: 'Fundo do cabeçalho (barra do topo)',
    hero: 'Capa (computador)',
    hero_mobile: 'Capa (celular)',
    faixa: 'Faixa do catálogo',
    fundo: 'Fundo geral do site (computador)',
    fundo_mobile: 'Fundo geral do site (celular)',
  };

  const area = $('#slots');
  area.innerHTML = '';
  for (const s of slots.filter((x) => x.chave !== 'produto')) {
    const div = document.createElement('div');
    div.className = 'slot';

    const atual = cfg.imagens?.[s.chave];
    if (atual) {
      const img = document.createElement('img');
      img.src = atual;
      img.alt = '';
      div.append(img);
    }

    const nome = document.createElement('div');
    nome.className = 'nome';
    nome.textContent = nomes[s.chave] ?? s.chave;

    const tam = document.createElement('div');
    tam.className = 'tam';
    tam.textContent = `${s.largura} x ${s.altura} px${s.aceita_gif ? ' · aceita GIF animado' : ''}`;

    const rec = document.createElement('p');
    rec.className = 'rec';
    rec.textContent = s.recomendado;

    const entrada = document.createElement('input');
    entrada.type = 'file';
    entrada.accept = s.aceita_gif ? 'image/jpeg,image/png,image/webp,image/gif' : 'image/jpeg,image/png,image/webp';
    entrada.onchange = async () => {
      if (!entrada.files[0]) return;
      const dados = new FormData();
      dados.append('foto', entrada.files[0]);
      entrada.disabled = true;
      avisar(entrada.files[0].type === 'image/gif' ? 'Convertendo a animação, pode levar alguns segundos...' : 'Enviando...');
      try {
        const r = await chamar(`/imagens/${s.chave}`, { method: 'POST', body: dados });
        avisar(r.animado ? 'Animação salva. Ela roda em loop no site.' : 'Imagem atualizada.');
        carregarIdentidade();
      } catch (e) {
        avisar(e.message, 'ruim');
        entrada.disabled = false;
        entrada.value = '';
      }
    };

    div.append(nome, tam, rec, entrada);

    if (atual) {
      const remover = document.createElement('button');
      remover.type = 'button';
      remover.className = 'texto';
      remover.textContent = 'Remover imagem';
      remover.onclick = async () => {
        if (!confirm('Tirar esta imagem do site?')) return;
        try {
          await chamar(`/imagens/${s.chave}`, { method: 'DELETE' });
          avisar('Imagem removida.');
          carregarIdentidade();
        } catch (e) {
          avisar(e.message, 'ruim');
        }
      };
      div.append(remover);
    }
    area.append(div);
  }
}

document.querySelectorAll('[data-salvar]').forEach((botao) => {
  botao.addEventListener('click', async () => {
    const chave = botao.dataset.salvar;
    const corpo = {};
    document.querySelectorAll(`[data-campo^="${chave}."]`).forEach((el) => {
      corpo[el.dataset.campo.split('.')[1]] = lerCampo(el);
    });

    if (chave === 'loja' && corpo.whatsapp && !/^55\d{10,11}$/.test(corpo.whatsapp)) {
      return avisar('WhatsApp deve ter 55 + DDD + número, ex: 5511999998888.', 'ruim');
    }
    if (chave === 'loja' && corpo.url_site && !/^https?:\/\//.test(corpo.url_site)) {
      return avisar('O endereço do site deve começar com https://', 'ruim');
    }

    botao.disabled = true;
    try {
      await chamar(`/settings/${chave}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(corpo),
      });
      avisar('Salvo. O site atualiza em até um minuto.');
    } catch (e) {
      avisar(e.message, 'ruim');
    } finally {
      botao.disabled = false;
    }
  });
});

/* ------------------------------------------------------------- contatos */

async function carregarContatos() {
  const leads = await chamar('/leads');
  const area = $('#lista-contatos');
  $('#total-contatos').textContent = leads.length ? `${leads.length} contato(s).` : '';

  if (!leads.length) {
    area.innerHTML = '<p class="dica" style="padding:1rem">Nenhum contato capturado ainda.</p>';
    return;
  }

  const tabela = document.createElement('table');
  tabela.innerHTML =
    '<thead><tr><th>Nome</th><th>WhatsApp</th><th>Produto que via</th><th>Quando</th><th></th></tr></thead>';
  const corpo = document.createElement('tbody');

  for (const l of leads) {
    const tr = document.createElement('tr');
    const celula = (conteudo) => {
      const td = document.createElement('td');
      if (typeof conteudo === 'string') td.textContent = conteudo;
      else td.append(conteudo);
      tr.append(td);
    };

    celula(l.nome);

    const numero = l.whatsapp.length <= 11 ? `55${l.whatsapp}` : l.whatsapp;
    const link = document.createElement('a');
    link.href = `https://wa.me/${numero}?text=${encodeURIComponent(`Oi, ${l.nome.split(' ')[0]}! Aqui é da loja.`)}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = l.whatsapp;
    celula(link);

    celula(l.origem ?? '—');
    celula(new Date(l.created_at).toLocaleString('pt-BR', {
      day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit',
    }));

    const apagar = document.createElement('button');
    apagar.className = 'texto';
    apagar.textContent = 'Apagar';
    apagar.onclick = async () => {
      if (!confirm(`Apagar o contato de ${l.nome}?`)) return;
      try {
        await chamar(`/leads/${l.id}`, { method: 'DELETE' });
        carregarContatos();
      } catch (e) {
        avisar(e.message, 'ruim');
      }
    };
    celula(apagar);

    corpo.append(tr);
  }
  tabela.append(corpo);
  area.replaceChildren(tabela);
}

/* ------------------------------------------------------ pop-up fechado */

const SEGUNDOS_AUTO = 15;
const avisarFalha = (e) => e.message !== 'Sessão expirada.' && avisar(e.message, 'ruim');
let timerPopup = null;

async function carregarPopup() {
  const dias = $('#popup-dias').value;
  const { linhas, totais, atualizado_em } = await chamar(`/popup/fechamentos?dias=${dias}`);
  $('#popup-atualizado').textContent = `Última atualização: ${new Date(atualizado_em).toLocaleTimeString('pt-BR')}.`;

  const area = $('#tabela-popup');
  if (!linhas.length) {
    area.innerHTML = '<p class="dica" style="padding:1rem">Ninguém fechou o pop-up nesse período.</p>';
    return;
  }

  const tabela = document.createElement('table');
  tabela.innerHTML =
    '<thead><tr><th>Dia</th><th>No X</th><th>"Agora não"</th><th>Fora / Esc</th>' +
    '<th>Já tinham se cadastrado</th><th>Total</th></tr></thead>';
  const corpo = document.createElement('tbody');
  const linha = (rotulo, r, forte = false) => {
    const tr = document.createElement('tr');
    for (const v of [rotulo, r.x, r.agora_nao, r.fora, r.depois_de_cadastrar, r.total]) {
      const td = document.createElement('td');
      td.textContent = String(v);
      if (forte) td.style.fontWeight = '700';
      tr.append(td);
    }
    corpo.append(tr);
  };
  for (const r of linhas) {
    const [a, m, d] = r.dia.split('-');
    linha(`${d}/${m}/${a.slice(2)}`, r);
  }
  linha(`Total (${dias} dias)`, totais, true);
  tabela.append(corpo);
  area.replaceChildren(tabela);
}

// só atualiza com a aba Contatos aberta e a página visível (não gasta banco à toa)
function ligarAutoPopup() {
  desligarAutoPopup();
  const tick = () => {
    if (document.visibilityState === 'visible' && !$('#painel-contatos').hidden) {
      carregarPopup().catch(() => {}); // falha passageira: tenta de novo no próximo tick
    }
  };
  carregarPopup().catch(avisarFalha);
  timerPopup = setInterval(tick, SEGUNDOS_AUTO * 1000);
}
function desligarAutoPopup() {
  clearInterval(timerPopup);
  timerPopup = null;
}
$('#popup-dias').addEventListener('change', () => carregarPopup().catch(avisarFalha));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && timerPopup) carregarPopup().catch(() => {});
});

/* ---------------------------------------------------------------- start */

async function iniciar() {
  try {
    await carregarProdutos();
  } catch (e) {
    if (e.message !== 'Sessão expirada.') avisar(e.message, 'ruim');
  }
}

fetch(`${API}/sessao`, { credentials: 'same-origin' })
  .then((r) => (r.ok ? (mostrarApp(), iniciar()) : mostrarLogin()))
  .catch(mostrarLogin);
