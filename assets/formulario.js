// Página dos formulários do Odisse (f.odisse.com.br).
//
// Endereços:
//   /<slug>/        formulário público (casca criada pelo Universo ao publicar; o slug vem de data-slug)
//   /?f=<slug>      o mesmo, antes de a casca existir
//   /r/#<token>     link privado do cliente (o token fica depois do #: não vai a servidor nenhum)
//   /previa/#<token> prévia do rascunho, aberta pelo editor do Universo (link de 1 h; nada é gravado)
// O formulário vem da API (Worker formularios-odisse); nada do conteúdo mora neste repositório.

import { el, paragrafos, montarCampos, SO_EXIBICAO } from './campos.js';

const API = ['localhost', '127.0.0.1'].includes(location.hostname)
  ? (new URLSearchParams(location.search).get('api') || 'http://localhost:8787')
  : 'https://formularios-odisse.reservaprojectbasework.workers.dev';
const TURNSTILE_SITE = '0x4AAAAAAGrwdp8b3DuI10qS';
// o logo principal do Estúdio, achado na marca pela atribuição; entra no próprio HTML (não como imagem) para tomar a cor do texto
const MARCA = 'https://marca.odisse.com.br/';
const LOGO = 'principal';
let logoSvg = null;
const carregarLogo = () => (logoSvg ||= fetch(MARCA + 'odisse.json').then((r) => r.json())
  .then((d) => fetch(MARCA + d.nucleos.find((n) => n.marca_mae).logos.find((l) => l.atribuicao === LOGO).arquivo))
  .then((r) => (r.ok ? r.text() : '')).then((t) => (/^\s*<svg[\s>]/.test(t) ? t.replace(/<script[\s\S]*?<\/script>/gi, '') : '')).catch(() => ''));

const raiz = document.getElementById('formulario');
const params = new URLSearchParams(location.search);
const caminho = location.pathname.replace(/\/+$/, '');
const token = caminho.endsWith('/r') ? location.hash.slice(1) : null;
const tokenPrevia = caminho.endsWith('/previa') ? location.hash.slice(1) : null;
// casca (data-slug) → ?f= → primeiro trecho do endereço (404.html, antes de a casca existir)
const doCaminho = (location.pathname.split('/').filter(Boolean)[0] || '').toLowerCase();
const slug = token !== null || tokenPrevia !== null ? null : (document.body.dataset.slug || params.get('f') || (/^[a-z0-9-]{2,60}$/.test(doCaminho) ? doCaminho : ''));
const origem = params.get('origem') || params.get('utm_source') || null;

// ---------------------------------------------------------------- utilidades

async function chamar(caminho, { metodo = 'GET', corpo, binario, tipo, aoProgredir } = {}) {
  if (binario) {
    // XHR para mostrar o progresso do envio
    return new Promise((ok, falha) => {
      const x = new XMLHttpRequest();
      x.open(metodo, API + caminho);
      x.setRequestHeader('Content-Type', tipo || 'application/octet-stream');
      x.upload.onprogress = (e) => e.lengthComputable && aoProgredir?.(e.loaded / e.total);
      x.onload = () => {
        let j = {};
        try { j = JSON.parse(x.responseText); } catch { /* vazio */ }
        x.status < 400 ? ok(j) : falha(Object.assign(new Error(j.erro || 'falhou'), { status: x.status, dados: j }));
      };
      x.onerror = () => falha(new Error('sem conexão'));
      x.send(binario);
    });
  }
  const r = await fetch(API + caminho, {
    method: metodo,
    headers: corpo ? { 'Content-Type': 'application/json' } : {},
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.erro || 'falhou'), { status: r.status, dados: j });
  return j;
}

// as imagens das perguntas de percepção: o servidor só entrega as que este formulário usa
const imagemDe = (base) => (arq, v) => `${base}/imagem/${arq}?variante=${v}`;

// ---------------------------------------------------------------- moldura

let notaTopo = null; // na prévia: uma linha discreta ao lado do logotipo
function moldura(form, ...conteudo) {
  document.body.dataset.esquema = form?.fundo === 'azul' ? 'azul' : 'branco'; // o fundo escolhido no editor
  document.body.dataset.estilo = 'corpo';
  const logo = el('a', { href: 'https://www.odisse.com.br', class: 'fo-logo', 'aria-label': 'Odisse' }, 'ODISSE');
  carregarLogo().then((svg) => { if (svg) { logo.innerHTML = svg; logo.querySelector('svg')?.setAttribute('aria-hidden', 'true'); } });
  raiz.replaceChildren(
    el('header', { class: 'fo-topo' }, logo, notaTopo ? el('span', { class: 'fo-nota' }, notaTopo) : null),
    el('div', { class: 'fo-corpo' }, ...conteudo),
    el('footer', { class: 'fo-base' },
      el('span', {}, 'Odisse, Estúdio de Arquitetura e Design'),
      el('a', { href: 'https://www.odisse.com.br/privacidade', target: '_blank', rel: 'noopener' }, 'Privacidade')),
  );
}

function aviso(titulo, texto, form) {
  moldura(form, el('section', { class: 'fo-aviso' }, el('h1', {}, titulo), ...paragrafos(texto, 'introducao')));
}

const MOTIVOS = {
  nao_encontrado: ['Formulário não encontrado', 'Confira o endereço ou fale com o Odisse.'],
  fechado: ['Formulário fechado', 'Este formulário não está recebendo respostas agora.'],
  encerrado: ['Formulário encerrado', 'As respostas para este formulário foram encerradas. Obrigado pelo interesse.'],
  ainda_nao_abriu: ['Ainda não abriu', 'Este formulário abre em breve.'],
  expirado: ['Link expirado', 'Este link não vale mais. Peça um novo ao Odisse.'],
  concluida: ['Resposta concluída', 'O Odisse já recebeu e concluiu esta resposta. Obrigado.'],
};

// ---------------------------------------------------------------- Turnstile (proteção contra spam)
// O widget fica escondido e só aparece se a Cloudflare precisar que a pessoa confirme. O token chega pelo callback;
// se na hora de enviar ainda não chegou, a página espera e, se preciso, mostra o quadro e diz o que fazer.

let turnstileId = null;
let turnstileToken = null;
let caixaTurnstile = null;
function carregarTurnstile(alvo) {
  caixaTurnstile = alvo;
  return new Promise((ok) => {
    const desenhar = () => {
      turnstileId = window.turnstile.render(alvo, {
        sitekey: TURNSTILE_SITE, language: 'pt-br', theme: document.body.dataset.esquema === 'azul' ? 'dark' : 'light', appearance: 'interaction-only',
        callback: (t) => { turnstileToken = t; alvo.querySelector('.fo-turnstile__msg')?.remove(); },
        'expired-callback': () => { turnstileToken = null; },
        'error-callback': () => { turnstileToken = null; },
      });
      ok();
    };
    if (window.turnstile) return desenhar();
    window.__aoTurnstile = desenhar;
    document.head.append(el('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=__aoTurnstile&render=explicit', async: true, defer: true }));
  });
}
// quieto: para salvar aos poucos; espera um pouco sem mexer na tela e desiste (tenta de novo na próxima mudança)
async function tokenTurnstile({ quieto = false } = {}) {
  if (turnstileToken) return turnstileToken;
  if (quieto) {
    for (let i = 0; i < 40 && !turnstileToken; i++) await new Promise((r) => setTimeout(r, 250));
    return turnstileToken;
  }
  if (caixaTurnstile && !caixaTurnstile.querySelector('.fo-turnstile__msg')) caixaTurnstile.prepend(el('p', { class: 'fo-turnstile__msg' }, 'Conferindo que você não é um robô…'));
  for (let i = 0; i < 120 && !turnstileToken; i++) await new Promise((r) => setTimeout(r, 250));
  if (turnstileToken) return turnstileToken;
  const msg = caixaTurnstile?.querySelector('.fo-turnstile__msg');
  if (msg) msg.textContent = 'Confirme no quadro abaixo que você não é um robô e envie de novo.';
  caixaTurnstile?.scrollIntoView({ block: 'center' });
  throw Object.assign(new Error('Falta a verificação contra robôs, logo acima do botão Enviar.'), { turnstile: true });
}
const reiniciarTurnstile = () => { turnstileToken = null; try { window.turnstile?.reset(turnstileId); } catch { /* nada */ } };

// ---------------------------------------------------------------- medição (GA4 e Google Ads)
// Só no formulário público e só quando o Universo diz os IDs (Configurações › Medição). Os mesmos eventos que o
// Fillout mandava, para os relatórios do GA4 continuarem: formulario_iniciado, formulario_etapa (step_id = a
// pergunta, na primeira vez que a pessoa mexe nela) e, no envio, formulario_enviado + a conversão do Google Ads.
function medir(form, campos) {
  const m = form.medicao;
  if (!m || (!m.ga4 && !m.ads)) return { enviado: () => {} };
  window.dataLayer = window.dataLayer || [];
  const gtag = function () { window.dataLayer.push(arguments); };
  window.gtag = window.gtag || gtag;
  const conta = m.ads ? m.ads.split('/')[0] : null;
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(m.ga4 || conta)}`;
  document.head.append(s);
  gtag('js', new Date());
  // quem chega da landing page traz o _gl no link: assim o clique do anúncio (gclid) continua valendo aqui
  gtag('set', 'linker', { domains: ['servicos.odisse.com.br', 'odisse.com.br', 'f.odisse.com.br'], accept_incoming: true });
  if (m.ga4) gtag('config', m.ga4);
  if (conta) gtag('config', conta);
  const nomeForm = form.slug;
  gtag('event', 'formulario_iniciado', { form_name: nomeForm });
  const ordem = new Map(form.campos.filter((c) => !SO_EXIBICAO.includes(c.tipo)).map((c, i) => [c.id, i + 1]));
  const vistas = new Set();
  const etapa = (ev) => {
    const b = ev.target.closest?.('[data-campo]');
    const id = b?.dataset.campo;
    if (!id || vistas.has(id) || !ordem.has(id)) return;
    vistas.add(id);
    gtag('event', 'formulario_etapa', { form_name: nomeForm, step_id: id, etapa: ordem.get(id) });
  };
  for (const tipo of ['focusin', 'pointerdown', 'change']) campos.no.addEventListener(tipo, etapa);
  return {
    enviado: (r) => {
      gtag('event', 'formulario_enviado', { form_name: nomeForm });
      if (m.ads) gtag('event', 'conversion', { send_to: m.ads, transaction_id: r?.id || undefined });
    },
  };
}

// ---------------------------------------------------------------- formulário público

async function publico() {
  if (!slug) return aviso('Formulários do Odisse', 'Para responder um formulário, use o link que você recebeu.');
  let d;
  try {
    d = await chamar(`/f/${encodeURIComponent(slug)}`);
  } catch (e) {
    const [t, x] = MOTIVOS[e.dados?.erro] || MOTIVOS.nao_encontrado;
    return aviso(t, x);
  }
  const form = d.formulario;
  document.title = `${form.titulo} · Odisse`;
  if (!d.aberto) {
    const [t, x] = MOTIVOS[d.motivo] || MOTIVOS.fechado;
    return aviso(t, d.motivo === 'ainda_nao_abriu' && d.abre_em ? `Este formulário abre em ${new Date(d.abre_em).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' })}.` : x, form);
  }

  // rascunho { id, chave }: criado no primeiro arquivo ou, se o formulário registra incompletas, na primeira resposta
  let rascunho = null;
  let criando = null;
  const garantirRascunho = (quieto = false) => {
    if (rascunho) return Promise.resolve(rascunho);
    criando ||= (async () => {
      const t = await tokenTurnstile({ quieto });
      if (!t) return null;
      try {
        rascunho = await chamar(`/f/${encodeURIComponent(slug)}/respostas`, { metodo: 'POST', corpo: { enviar: false, origem, turnstile: t } });
        return rascunho;
      } finally { reiniciarTurnstile(); }
    })().finally(() => { criando = null; });
    return criando;
  };
  // respostas incompletas: o que a pessoa preenche fica salvo aos poucos (aviso na política de privacidade)
  const salvaAosPoucos = !!d.incompletas;
  let salvarDepois = null;
  let salvando = Promise.resolve();
  const temAlgo = (v) => Object.values(v).some((x) => x !== undefined && x !== null && x !== '' && x !== false && !(Array.isArray(x) && !x.length));
  const salvarAgora = () => {
    clearTimeout(salvarDepois);
    salvarDepois = null;
    salvando = salvando.then(async () => {
      const dados = campos.valores();
      if (!temAlgo(dados)) return;
      const r = await garantirRascunho(true);
      if (r) await chamar(`/f/${encodeURIComponent(slug)}/respostas/${r.id}/salvar`, { metodo: 'POST', corpo: { chave: r.chave, dados } });
    }).catch(() => { /* fica para a próxima mudança */ });
    return salvando;
  };
  if (salvaAosPoucos) {
    // ao sair da página, o último trecho vai junto (se o rascunho já existe)
    addEventListener('pagehide', () => {
      if (!rascunho || !salvarDepois) return;
      clearTimeout(salvarDepois);
      fetch(`${API}/f/${encodeURIComponent(slug)}/respostas/${rascunho.id}/salvar`, { method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chave: rascunho.chave, dados: campos.valores() }) }).catch(() => {});
    });
  }
  const ctx = {
    automaticos: d.automaticos || {},
    imagem: imagemDe(`${API}/f/${encodeURIComponent(slug)}`),
    mudou: () => {
      campos.aplicarCondicoes();
      if (salvaAosPoucos) { clearTimeout(salvarDepois); salvarDepois = setTimeout(salvarAgora, 2500); }
    },
    enviarArquivo: async (campo, f, aoProgredir) => {
      await garantirRascunho();
      return chamar(`/f/${encodeURIComponent(slug)}/respostas/${rascunho.id}/arquivos/${campo}?chave=${rascunho.chave}&nome=${encodeURIComponent(f.name)}`,
        { metodo: 'PUT', binario: f, tipo: f.type, aoProgredir });
    },
  };
  const campos = montarCampos(form.campos, {}, ctx);
  const medicao = medir(form, campos);
  const erroGeral = el('div', { class: 'fo-erro-geral', role: 'alert', hidden: true });
  const caixaTs = el('div', { class: 'fo-turnstile' });
  const enviar = el('button', { type: 'submit', class: 'fo-botao' }, 'Enviar');
  const f = el('form', { class: 'fo-form', novalidate: true, onsubmit: async (ev) => {
    ev.preventDefault();
    erroGeral.hidden = true;
    if (!campos.conferir()) return;
    enviar.disabled = true;
    enviar.textContent = 'Enviando…';
    clearTimeout(salvarDepois);
    salvarDepois = null;
    await salvando;
    try {
      await campos.prepararEnvio();
      const dados = campos.valores();
      let r;
      if (rascunho) {
        r = await chamar(`/f/${encodeURIComponent(slug)}/respostas/${rascunho.id}/enviar`, { metodo: 'POST', corpo: { chave: rascunho.chave, dados, origem } });
      } else {
        const t = await tokenTurnstile();
        r = await chamar(`/f/${encodeURIComponent(slug)}/respostas`, { metodo: 'POST', corpo: { dados, origem, turnstile: t } });
      }
      medicao.enviado(r);
      aviso('Resposta enviada', r.texto_final || 'Recebemos sua resposta. Obrigado.', form);
      window.scrollTo({ top: 0 });
    } catch (e) {
      reiniciarTurnstile();
      const sobra = campos.mostrarErros(e.dados?.erros);
      const msg = e.status === 410 ? 'Este formulário acabou de ser encerrado.' : e.dados?.turnstile ? 'A verificação contra robôs expirou. Envie de novo.'
        : (sobra.length ? sobra.join(' · ') : (e.dados?.erros ? 'Confira os campos marcados.' : e.message));
      erroGeral.textContent = msg === 'falhou' || msg === 'sem conexão' ? 'Não foi possível enviar. Confira a conexão e tente de novo.' : msg;
      erroGeral.hidden = false;
      enviar.disabled = false;
      enviar.textContent = 'Enviar';
    }
  } }, campos.no, caixaTs, erroGeral, el('div', { class: 'fo-acoes' }, enviar));

  moldura(form,
    el('section', { class: 'fo-abertura' }, el('h1', {}, form.titulo), ...paragrafos(form.descricao, 'introducao'),
      form.fecha_em ? el('p', { class: 'fo-prazo' }, `Recebe respostas até ${new Date(form.fecha_em).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' })}.`) : null),
    f);
  carregarTurnstile(caixaTs);
}

// ---------------------------------------------------------------- link do cliente

async function cliente() {
  if (!/^[a-z0-9]{20,64}$/.test(token || '')) return aviso(...MOTIVOS.nao_encontrado);
  let d;
  try {
    d = await chamar(`/r/${token}`);
  } catch (e) {
    const [t, x] = MOTIVOS[e.dados?.erro] || MOTIVOS.nao_encontrado;
    return aviso(t, x);
  }
  const form = d.formulario;
  const resp = d.resposta;
  document.title = `${form.titulo} · Odisse`;
  if (resp?.estado === 'concluida') return aviso(...MOTIVOS.concluida, form);

  const estado = el('p', { class: 'fo-estado', 'aria-live': 'polite' });
  let salvarDepois = null;
  let salvando = Promise.resolve();
  const salvar = () => {
    clearTimeout(salvarDepois);
    salvarDepois = setTimeout(() => {
      estado.textContent = 'Salvando…';
      salvando = chamar(`/r/${token}`, { metodo: 'POST', corpo: { dados: campos.valores() } })
        .then(() => { estado.textContent = `Salvo às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`; })
        .catch((e) => { estado.textContent = e.status === 409 ? 'Esta resposta já foi concluída pelo Odisse.' : 'Não salvou. Confira a conexão.'; });
    }, 1200);
  };
  const ctx = {
    automaticos: d.automaticos || {},
    imagem: imagemDe(`${API}/r/${token}`),
    arquivosIniciais: resp?.arquivos || [],
    mudou: () => { campos.aplicarCondicoes(); salvar(); },
    enviarArquivo: (campo, f, aoProgredir) => chamar(`/r/${token}/arquivos/${campo}?nome=${encodeURIComponent(f.name)}`,
      { metodo: 'PUT', binario: f, tipo: f.type, aoProgredir }),
  };
  const campos = montarCampos(form.campos, resp?.dados || {}, ctx);
  const erroGeral = el('div', { class: 'fo-erro-geral', role: 'alert', hidden: true });
  const jaEnviada = resp?.estado === 'enviada';
  const enviar = el('button', { type: 'submit', class: 'fo-botao' }, jaEnviada ? 'Enviar alterações' : 'Enviar');
  const f = el('form', { class: 'fo-form', novalidate: true, onsubmit: async (ev) => {
    ev.preventDefault();
    erroGeral.hidden = true;
    if (!campos.conferir()) return;
    clearTimeout(salvarDepois);
    await salvando;
    enviar.disabled = true;
    enviar.textContent = 'Enviando…';
    try {
      await campos.prepararEnvio();
      const r = await chamar(`/r/${token}`, { metodo: 'POST', corpo: { dados: campos.valores(), enviar: true } });
      aviso('Resposta enviada', r.texto_final || 'O Odisse recebeu sua resposta. Se precisar mudar algo, é só abrir este link de novo.', form);
      window.scrollTo({ top: 0 });
    } catch (e) {
      const sobra = campos.mostrarErros(e.dados?.erros);
      erroGeral.textContent = sobra.length ? sobra.join(' · ') : (e.dados?.erros ? 'Confira os campos marcados.' : 'Não foi possível enviar. Tente de novo.');
      erroGeral.hidden = false;
      enviar.disabled = false;
      enviar.textContent = jaEnviada ? 'Enviar alterações' : 'Enviar';
    }
  } }, campos.no, erroGeral, el('div', { class: 'fo-acoes' }, enviar, estado));

  const nome = d.destinatario_nome ? d.destinatario_nome.split(' ')[0] : null;
  moldura(form,
    el('section', { class: 'fo-abertura' },
      el('h1', {}, form.titulo),
      nome ? el('p', { class: 'fo-ola' }, `Olá, ${nome}.`) : null,
      ...paragrafos(form.descricao, 'introducao'),
      el('p', { class: 'fo-prazo' }, 'O que você preencher fica salvo neste link. Pode voltar quando quiser.')),
    resp?.estado === 'reaberta' && resp.pedido_ajuste
      ? el('div', { class: 'fo-pedido' }, el('strong', {}, 'O Odisse pediu um ajuste'), ...paragrafos(resp.pedido_ajuste)) : null,
    jaEnviada ? el('div', { class: 'fo-pedido fo-pedido-leve' }, el('p', {}, 'Você já enviou esta resposta. Pode alterar e enviar de novo.')) : null,
    f);
}

// ---------------------------------------------------------------- prévia do rascunho
// O mesmo desenho e as mesmas regras; Enviar confere as respostas e mostra o fim, sem gravar nada. Arquivos e
// assinatura ficam só no navegador.

async function previa() {
  if (!/^frm_[\w-]+\.\d+\.[\w-]+$/.test(tokenPrevia || '')) return aviso('Prévia indisponível', 'Abra a prévia pelo botão “Ver prévia” no editor do formulário.');
  let d;
  try {
    d = await chamar(`/p/${tokenPrevia}`);
  } catch (e) {
    return aviso('Prévia indisponível', e.status === 410 || e.dados?.erro === 'previa_expirada'
      ? 'Este link de prévia vale por uma hora e já expirou. Abra de novo pelo botão “Ver prévia” no editor.'
      : 'Abra a prévia pelo botão “Ver prévia” no editor do formulário.');
  }
  const form = d.formulario;
  document.title = `Prévia · ${form.titulo} · Odisse`;
  const hora = d.previa?.salvo_em ? new Date(d.previa.salvo_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : null;
  notaTopo = `Prévia do rascunho${hora ? ` · salvo às ${hora}` : ''} · nada é gravado`;
  let n = 0;
  const ctx = {
    automaticos: d.automaticos || {},
    imagem: imagemDe(`${API}/p/${tokenPrevia}`),
    mudou: () => campos.aplicarCondicoes(),
    enviarArquivo: async (_campo, f, aoProgredir) => { aoProgredir?.(1); return { arquivo: { id: `previa-${++n}`, nome: f.name, tamanho: f.size } }; },
  };
  const campos = montarCampos(form.campos, {}, ctx);
  const enviar = el('button', { type: 'submit', class: 'fo-botao' }, 'Enviar');
  const f = el('form', { class: 'fo-form', novalidate: true, onsubmit: async (ev) => {
    ev.preventDefault();
    if (!campos.conferir()) return;
    await campos.prepararEnvio();
    aviso('Resposta enviada', form.texto_final || (form.acesso === 'cliente'
      ? 'O Odisse recebeu sua resposta. Se precisar mudar algo, é só abrir este link de novo.' : 'Recebemos sua resposta. Obrigado.'), form);
    raiz.querySelector('.fo-aviso')?.append(el('p', { class: 'fo-prazo' }, 'Na prévia, nada foi gravado. ', el('a', { href: location.href, onclick: (e) => { e.preventDefault(); location.reload(); } }, 'Responder de novo')));
    window.scrollTo({ top: 0 });
  } }, campos.no, el('div', { class: 'fo-acoes' }, enviar));
  moldura(form,
    el('section', { class: 'fo-abertura' }, el('h1', {}, form.titulo), ...paragrafos(form.descricao, 'introducao'),
      form.fecha_em ? el('p', { class: 'fo-prazo' }, `Recebe respostas até ${new Date(form.fecha_em).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' })}.`) : null),
    f);
}

(tokenPrevia !== null ? previa() : token !== null ? cliente() : publico()).catch((e) => {
  console.error(e);
  aviso('Algo deu errado', 'Não foi possível abrir o formulário agora. Tente de novo em instantes.');
});
