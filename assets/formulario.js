// Página dos formulários do Odisse (f.odisse.com.br).
//
// Endereços:
//   /<slug>/        formulário público (casca criada pelo Universo ao publicar; o slug vem de data-slug)
//   /?f=<slug>      o mesmo, antes de a casca existir
//   /r/#<token>     link privado do cliente (o token fica depois do #: não vai a servidor nenhum)
// O formulário vem da API (Worker formularios-odisse); nada do conteúdo mora neste repositório.

const API = ['localhost', '127.0.0.1'].includes(location.hostname)
  ? (new URLSearchParams(location.search).get('api') || 'http://localhost:8787')
  : 'https://formularios-odisse.reservaprojectbasework.workers.dev';
const TURNSTILE_SITE = '0x4AAAAAAGrwdp8b3DuI10qS';
// o logotipo da Marca entra no próprio HTML (não como imagem) para tomar a cor da tinta: escuro no Papel, claro no Azul
const LOGO = 'https://marca.odisse.com.br/logos/logotipo-odisse.svg';
let logoSvg = null;
const carregarLogo = () => (logoSvg ||= fetch(LOGO).then((r) => (r.ok ? r.text() : '')).then((t) => (/^\s*<svg[\s>]/.test(t) ? t.replace(/<script[\s\S]*?<\/script>/gi, '') : '')).catch(() => ''));
const SO_EXIBICAO = ['secao', 'paragrafo', 'automatico'];

const raiz = document.getElementById('formulario');
const params = new URLSearchParams(location.search);
const token = location.pathname.replace(/\/+$/, '').endsWith('/r') ? location.hash.slice(1) : null;
// casca (data-slug) → ?f= → primeiro trecho do endereço (404.html, antes de a casca existir)
const doCaminho = (location.pathname.split('/').filter(Boolean)[0] || '').toLowerCase();
const slug = token ? null : (document.body.dataset.slug || params.get('f') || (/^[a-z0-9-]{2,60}$/.test(doCaminho) ? doCaminho : ''));
const origem = params.get('origem') || params.get('utm_source') || null;

// ---------------------------------------------------------------- utilidades

const el = (tag, attrs = {}, ...filhos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) if (f !== null && f !== undefined && f !== false) e.append(f.nodeType ? f : document.createTextNode(f));
  return e;
};
// texto com quebras de linha e links simples (sem HTML vindo da API)
function paragrafos(texto) {
  return String(texto || '').split(/\n{2,}/).map((bloco) => {
    const p = el('p');
    bloco.split('\n').forEach((linha, i) => {
      if (i) p.append(el('br'));
      linha.split(/(https?:\/\/[^\s]+)/g).forEach((parte, j) => {
        p.append(j % 2 ? el('a', { href: parte, target: '_blank', rel: 'noopener' }, parte) : parte);
      });
    });
    return p;
  });
}
const tamanho = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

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

// ---------------------------------------------------------------- moldura

function moldura(form, ...conteudo) {
  document.body.dataset.fundo = form?.fundo === 'azul' ? 'azul' : 'claro';
  const logo = el('a', { href: 'https://www.odisse.com.br', class: 'fo-logo', 'aria-label': 'Odisse' }, 'ODISSE');
  carregarLogo().then((svg) => { if (svg) { logo.innerHTML = svg; logo.querySelector('svg')?.setAttribute('aria-hidden', 'true'); } });
  raiz.replaceChildren(
    el('header', { class: 'fo-topo' }, logo),
    el('div', { class: 'fo-corpo' }, ...conteudo),
    el('footer', { class: 'fo-base' },
      el('span', {}, 'Odisse, Estúdio de Arquitetura e Design'),
      el('a', { href: 'https://www.odisse.com.br/privacidade', target: '_blank', rel: 'noopener' }, 'Privacidade')),
  );
}

function aviso(titulo, texto, form) {
  moldura(form, el('section', { class: 'fo-aviso' }, el('h1', {}, titulo), ...paragrafos(texto)));
}

const MOTIVOS = {
  nao_encontrado: ['Formulário não encontrado', 'Confira o endereço ou fale com o Odisse.'],
  fechado: ['Formulário fechado', 'Este formulário não está recebendo respostas agora.'],
  encerrado: ['Formulário encerrado', 'As respostas para este formulário foram encerradas. Obrigado pelo interesse.'],
  ainda_nao_abriu: ['Ainda não abriu', 'Este formulário abre em breve.'],
  expirado: ['Link expirado', 'Este link não vale mais. Peça um novo ao Odisse.'],
  concluida: ['Resposta concluída', 'O Odisse já recebeu e concluiu esta resposta. Obrigado.'],
};

// ---------------------------------------------------------------- campos

function condicaoBate(c, valores) {
  if (!c.se) return true;
  const atual = valores[c.se.campo];
  if (typeof c.se.valor === 'boolean') return !!atual === c.se.valor;
  const quer = Array.isArray(c.se.valor) ? c.se.valor : [c.se.valor];
  const tem = Array.isArray(atual) ? atual : atual === undefined || atual === null || atual === '' ? [] : [String(atual)];
  return quer.some((v) => tem.includes(String(v)));
}

// Monta o formulário. Devolve { no, valores(), mostrarErros(lista), arquivos }.
function montarCampos(campos, iniciais = {}, ctx) {
  const blocos = [];
  const leitores = {};
  const arquivos = {}; // campo -> [{ id, nome, tamanho }]
  const lista = el('div', { class: 'fo-campos' });

  for (const c of campos) {
    if (c.tipo === 'automatico') continue;
    const id = `c-${c.id}`;
    let bloco;
    const rotulo = c.rotulo ? el('label', { for: id, class: 'fo-rotulo' }, c.rotulo, c.obrig ? el('span', { class: 'fo-obrig', 'aria-hidden': 'true' }, ' *') : null) : null;
    const ajuda = c.ajuda ? el('p', { class: 'fo-ajuda', id: `${id}-ajuda` }, c.ajuda) : null;
    const erro = el('p', { class: 'fo-erro', id: `${id}-erro`, role: 'alert' });
    const ini = iniciais[c.id];
    const comum = { id, name: c.id, 'aria-describedby': c.ajuda ? `${id}-ajuda` : null, required: c.obrig || null, oninput: () => ctx.mudou() };

    if (c.tipo === 'secao') {
      bloco = el('div', { class: 'fo-secao' }, el('h2', {}, c.rotulo), ajuda);
    } else if (c.tipo === 'paragrafo') {
      bloco = el('div', { class: 'fo-paragrafo' }, ...paragrafos(c.texto));
    } else if (['texto', 'email', 'telefone', 'data', 'numero', 'link', 'assinatura'].includes(c.tipo)) {
      const tipo = { texto: 'text', email: 'email', telefone: 'tel', data: 'date', numero: 'number', link: 'url', assinatura: 'text' }[c.tipo];
      const inp = el('input', {
        ...comum, type: tipo, value: ini ?? '', maxlength: c.tipo === 'texto' ? c.max || 300 : null,
        min: c.min ?? null, max: c.max_valor ?? null, step: c.tipo === 'numero' ? 'any' : null,
        autocomplete: c.tipo === 'email' ? 'email' : c.tipo === 'telefone' ? 'tel' : /^nome/.test(c.id) ? 'name' : null,
        inputmode: c.tipo === 'telefone' ? 'tel' : null, placeholder: c.tipo === 'assinatura' ? 'Digite seu nome completo' : null,
      });
      leitores[c.id] = () => (c.tipo === 'numero' && inp.value !== '' ? Number(inp.value) : inp.value.trim());
      bloco = el('div', { class: 'fo-campo' }, rotulo, ajuda, inp, erro);
    } else if (c.tipo === 'texto_longo') {
      const ta = el('textarea', { ...comum, rows: 5, maxlength: c.max || 6000 }, ini ?? '');
      leitores[c.id] = () => ta.value.trim();
      bloco = el('div', { class: 'fo-campo' }, rotulo, ajuda, ta, erro);
    } else if (c.tipo === 'escolha' || (c.tipo === 'marcar' && c.opcoes?.length)) {
      const multipla = c.tipo === 'marcar' || c.multipla;
      const marcados = new Set(Array.isArray(ini) ? ini : ini ? [ini] : []);
      const ops = c.opcoes.map((o, i) => el('label', { class: 'fo-opcao' },
        el('input', { type: multipla ? 'checkbox' : 'radio', name: c.id, value: o, id: `${id}-${i}`, checked: marcados.has(o) || null, onchange: () => ctx.mudou() }),
        el('span', {}, o)));
      leitores[c.id] = () => {
        const v = [...bloco.querySelectorAll('input:checked')].map((x) => x.value);
        return multipla ? v : v[0] ?? '';
      };
      bloco = el('fieldset', { class: 'fo-campo fo-grupo' },
        el('legend', { class: 'fo-rotulo' }, c.rotulo, c.obrig ? el('span', { class: 'fo-obrig', 'aria-hidden': 'true' }, ' *') : null),
        ajuda, el('div', { class: 'fo-opcoes' }, ops), erro);
    } else if (c.tipo === 'marcar' || c.tipo === 'consentimento') {
      const cb = el('input', { type: 'checkbox', id, name: c.id, checked: ini ? true : null, onchange: () => ctx.mudou() });
      leitores[c.id] = () => cb.checked;
      const texto = c.tipo === 'consentimento' && c.texto ? el('div', { class: 'fo-termo' }, ...paragrafos(c.texto)) : null;
      bloco = el('div', { class: 'fo-campo' }, texto,
        el('label', { class: 'fo-opcao', for: id }, cb, el('span', {}, c.rotulo, c.obrig ? el('span', { class: 'fo-obrig', 'aria-hidden': 'true' }, ' *') : null)),
        ajuda, erro);
    } else if (c.tipo === 'arquivo') {
      arquivos[c.id] = (ctx.arquivosIniciais || []).filter((a) => (Array.isArray(ini) ? ini : []).includes(a.id));
      const listaArq = el('ul', { class: 'fo-arquivos' });
      const max = c.max || 1;
      const aceitos = c.tipos_arquivo?.length ? c.tipos_arquivo.map((t) => '.' + t).join(',') : null;
      const inp = el('input', { type: 'file', id, accept: aceitos, multiple: max > 1 || null, class: 'fo-arquivo-input' });
      const botao = el('label', { for: id, class: 'fo-botao fo-botao-leve' }, 'Escolher arquivo');
      const desenhar = () => {
        listaArq.replaceChildren(...arquivos[c.id].map((a) => el('li', {},
          el('span', {}, a.nome, a.tamanho ? ` · ${tamanho(a.tamanho)}` : ''),
          el('button', { type: 'button', class: 'fo-tirar', 'aria-label': `Tirar ${a.nome}`, onclick: () => {
            arquivos[c.id] = arquivos[c.id].filter((x) => x !== a); desenhar(); ctx.mudou();
          } }, '×'))));
        botao.style.display = arquivos[c.id].length >= max ? 'none' : '';
      };
      inp.addEventListener('change', async () => {
        const escolhidos = [...inp.files].slice(0, max - arquivos[c.id].length);
        inp.value = '';
        erro.textContent = '';
        for (const f of escolhidos) {
          const ext = (f.name.toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
          if (c.tipos_arquivo?.length && !c.tipos_arquivo.includes(ext)) { erro.textContent = `Só ${c.tipos_arquivo.map((t) => t.toUpperCase()).join(', ')}.`; continue; }
          if (f.size > (c.max_mb || 20) * 1048576) { erro.textContent = `No máximo ${c.max_mb || 20} MB por arquivo.`; continue; }
          const item = el('li', { class: 'fo-enviando' }, el('span', {}, f.name), el('progress', { max: 1, value: 0 }));
          listaArq.append(item);
          try {
            const r = await ctx.enviarArquivo(c.id, f, (p) => { item.querySelector('progress').value = p; });
            arquivos[c.id].push({ id: r.arquivo.id, nome: f.name, tamanho: f.size });
          } catch (e) {
            erro.textContent = e.message === 'falhou' ? 'Não foi possível enviar o arquivo. Tente de novo.' : e.message;
          }
          item.remove();
          desenhar();
          ctx.mudou();
        }
      });
      leitores[c.id] = () => arquivos[c.id].map((a) => a.id);
      bloco = el('div', { class: 'fo-campo' }, el('span', { class: 'fo-rotulo' }, c.rotulo, c.obrig ? el('span', { class: 'fo-obrig', 'aria-hidden': 'true' }, ' *') : null),
        ajuda, listaArq, inp, botao,
        el('p', { class: 'fo-ajuda' }, [c.tipos_arquivo?.length ? c.tipos_arquivo.map((t) => t.toUpperCase()).join(', ') : null,
          `até ${c.max_mb || 20} MB`, max > 1 ? `até ${max} arquivos` : null].filter(Boolean).join(' · ')),
        erro);
      queueMicrotask(desenhar);
    } else if (c.tipo === 'tabela' || c.tipo === 'pessoas') {
      const ta = el('textarea', { ...comum, rows: 4, placeholder: c.tipo === 'pessoas' ? 'Uma pessoa por linha' : 'Uma linha por item' },
        Array.isArray(ini) ? ini.join('\n') : ini ?? '');
      leitores[c.id] = () => ta.value.split('\n').map((x) => x.trim()).filter(Boolean);
      bloco = el('div', { class: 'fo-campo' }, rotulo, ajuda, ta, erro);
    } else continue;
    bloco.dataset.campo = c.id;
    // o aviso de erro some assim que a pessoa mexe no campo
    bloco.addEventListener('input', () => { erro.textContent = ''; });
    bloco.addEventListener('change', () => { if (c.tipo !== 'arquivo') erro.textContent = ''; });
    blocos.push({ c, bloco, erro });
    lista.append(bloco);
  }

  const valores = () => {
    const v = {};
    for (const { c } of blocos) {
      if (SO_EXIBICAO.includes(c.tipo) || !leitores[c.id]) continue;
      if (!condicaoBate(c, v)) continue;
      v[c.id] = leitores[c.id]();
    }
    return v;
  };
  const aplicarCondicoes = () => {
    const v = {};
    for (const { c, bloco } of blocos) {
      const mostra = condicaoBate(c, v);
      bloco.hidden = !mostra;
      if (mostra && leitores[c.id]) v[c.id] = leitores[c.id]();
    }
  };
  const vazio = (x) => x === undefined || x === null || x === '' || x === false || (Array.isArray(x) && !x.length);
  const conferir = () => {
    const v = valores();
    let primeiro = null;
    for (const { c, bloco, erro } of blocos) {
      if (!erro) continue;
      erro.textContent = '';
      if (bloco.hidden || !c.obrig || !leitores[c.id]) continue;
      if (vazio(v[c.id])) {
        erro.textContent = c.tipo === 'consentimento' ? 'É preciso aceitar para enviar.' : 'Obrigatório.';
        primeiro ||= bloco;
      } else if (c.tipo === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v[c.id])) {
        erro.textContent = 'Confira o e-mail.';
        primeiro ||= bloco;
      }
    }
    if (primeiro) { primeiro.scrollIntoView({ behavior: 'smooth', block: 'center' }); primeiro.querySelector('input, textarea')?.focus({ preventScroll: true }); }
    return !primeiro;
  };
  // erros do servidor ("Rótulo: mensagem") voltam para os campos
  const mostrarErros = (lista) => {
    const sobra = [];
    for (const m of lista || []) {
      const b = blocos.find(({ c }) => c.rotulo && m.startsWith(c.rotulo + ':'));
      if (b?.erro) b.erro.textContent = m.slice(b.c.rotulo.length + 1).trim().replace(/^./, (x) => x.toUpperCase());
      else sobra.push(m);
    }
    return sobra;
  };
  queueMicrotask(aplicarCondicoes);
  return { no: lista, valores, conferir, mostrarErros, aplicarCondicoes };
}

// ---------------------------------------------------------------- Turnstile

let turnstileId = null;
function carregarTurnstile(alvo) {
  return new Promise((ok) => {
    const desenhar = () => {
      turnstileId = window.turnstile.render(alvo, { sitekey: TURNSTILE_SITE, language: 'pt-br', theme: 'light', appearance: 'interaction-only' });
      ok();
    };
    if (window.turnstile) return desenhar();
    window.__aoTurnstile = desenhar;
    document.head.append(el('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?onload=__aoTurnstile&render=explicit', async: true, defer: true }));
  });
}
async function tokenTurnstile() {
  for (let i = 0; i < 40; i++) {
    const t = window.turnstile?.getResponse(turnstileId);
    if (t) return t;
    await new Promise((r) => setTimeout(r, 250));
  }
  return window.turnstile?.getResponse(turnstileId) || null;
}
const reiniciarTurnstile = () => { try { window.turnstile?.reset(turnstileId); } catch { /* nada */ } };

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

  let rascunho = null; // { id, chave }, criado no primeiro arquivo
  const ctx = {
    mudou: () => campos.aplicarCondicoes(),
    enviarArquivo: async (campo, f, aoProgredir) => {
      if (!rascunho) {
        const t = await tokenTurnstile();
        try {
          rascunho = await chamar(`/f/${encodeURIComponent(slug)}/respostas`, { metodo: 'POST', corpo: { enviar: false, origem, turnstile: t } });
        } finally { reiniciarTurnstile(); }
      }
      return chamar(`/f/${encodeURIComponent(slug)}/respostas/${rascunho.id}/arquivos/${campo}?chave=${rascunho.chave}&nome=${encodeURIComponent(f.name)}`,
        { metodo: 'PUT', binario: f, tipo: f.type, aoProgredir });
    },
  };
  const campos = montarCampos(form.campos, {}, ctx);
  const erroGeral = el('div', { class: 'fo-erro-geral', role: 'alert', hidden: true });
  const caixaTs = el('div', { class: 'fo-turnstile' });
  const enviar = el('button', { type: 'submit', class: 'fo-botao' }, 'Enviar');
  const f = el('form', { class: 'fo-form', novalidate: true, onsubmit: async (ev) => {
    ev.preventDefault();
    erroGeral.hidden = true;
    if (!campos.conferir()) return;
    enviar.disabled = true;
    enviar.textContent = 'Enviando…';
    try {
      const dados = campos.valores();
      let r;
      if (rascunho) {
        r = await chamar(`/f/${encodeURIComponent(slug)}/respostas/${rascunho.id}/enviar`, { metodo: 'POST', corpo: { chave: rascunho.chave, dados, origem } });
      } else {
        const t = await tokenTurnstile();
        r = await chamar(`/f/${encodeURIComponent(slug)}/respostas`, { metodo: 'POST', corpo: { dados, origem, turnstile: t } });
      }
      aviso('Resposta enviada', r.texto_final || 'Recebemos sua resposta. Obrigado.', form);
      window.scrollTo({ top: 0 });
    } catch (e) {
      reiniciarTurnstile();
      const sobra = campos.mostrarErros(e.dados?.erros);
      const msg = e.status === 410 ? 'Este formulário acabou de ser encerrado.' : (sobra.length ? sobra.join(' · ') : (e.dados?.erros ? 'Confira os campos marcados.' : e.message));
      erroGeral.textContent = msg === 'falhou' || msg === 'sem conexão' ? 'Não foi possível enviar. Confira a conexão e tente de novo.' : msg;
      erroGeral.hidden = false;
      enviar.disabled = false;
      enviar.textContent = 'Enviar';
    }
  } }, campos.no, caixaTs, erroGeral, el('div', { class: 'fo-acoes' }, enviar));

  moldura(form,
    el('section', { class: 'fo-abertura' }, el('h1', {}, form.titulo), ...paragrafos(form.descricao),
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
      ...paragrafos(form.descricao),
      el('p', { class: 'fo-prazo' }, 'O que você preencher fica salvo neste link. Pode voltar quando quiser.')),
    resp?.estado === 'reaberta' && resp.pedido_ajuste
      ? el('div', { class: 'fo-pedido' }, el('strong', {}, 'O Odisse pediu um ajuste'), ...paragrafos(resp.pedido_ajuste)) : null,
    jaEnviada ? el('div', { class: 'fo-pedido fo-pedido-leve' }, el('p', {}, 'Você já enviou esta resposta. Pode alterar e enviar de novo.')) : null,
    f);
}

(token !== null ? cliente() : publico()).catch((e) => {
  console.error(e);
  aviso('Algo deu errado', 'Não foi possível abrir o formulário agora. Tente de novo em instantes.');
});
