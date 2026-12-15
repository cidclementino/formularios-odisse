// Página dos formulários do Odisse (f.odisse.com.br).
//
// Endereços:
//   /<slug>/        formulário público (casca criada pelo Universo ao publicar; o slug vem de data-slug)
//   /?f=<slug>      o mesmo, antes de a casca existir
//   /r/#<token>     link privado do cliente (o token fica depois do #: não vai a servidor nenhum)
//   /previa/#<token> prévia do rascunho, aberta pelo editor do Universo (link de 1 h; nada é gravado)
// O formulário vem da API (Worker formularios-odisse); nada do conteúdo mora neste repositório.

import * as FMT from 'https://universo.odisse.com.br/worker/dados/formatos.js';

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
const SO_EXIBICAO = ['secao', 'paragrafo', 'automatico'];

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

// o estilo de texto da marca (data-estilo) de cada peça; o que não está aqui é Corpo, o estilo da página
const ESTILOS = { 'fo-botao': 'botao', 'fo-secao__t': 'titulo-secao', 'fo-nota': 'apoio', 'fo-base': 'apoio', 'fo-ajuda': 'apoio', 'fo-erro': 'apoio', 'fo-prazo': 'apoio', 'fo-termo': 'apoio',
  'fo-estado': 'apoio', 'fo-turnstile__msg': 'apoio', 'fo-tabela__cab': 'apoio', 'fo-celula__rot': 'apoio' };
const el = (tag, attrs = {}, ...filhos) => {
  const e = document.createElement(tag);
  const estilo = tag === 'h1' ? 'titulo-pagina' : ESTILOS[(attrs.class || '').split(' ')[0]];
  if (estilo) e.dataset.estilo = estilo;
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
function paragrafos(texto, estilo) {
  return String(texto || '').split(/\n{2,}/).map((bloco) => {
    const p = el('p', { 'data-estilo': estilo });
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

// ---------------------------------------------------------------- campos

function condicaoBate(c, valores) {
  if (!c.se) return true;
  const atual = valores[c.se.campo];
  if (typeof c.se.valor === 'boolean') return !!atual === c.se.valor;
  const quer = Array.isArray(c.se.valor) ? c.se.valor : [c.se.valor];
  const tem = Array.isArray(atual) ? atual : atual === undefined || atual === null || atual === '' ? [] : [String(atual)];
  // todas (e): todas as opções marcadas; senão, qualquer uma (ou)
  return c.se.todas ? quer.every((v) => tem.includes(String(v))) : quer.some((v) => tem.includes(String(v)));
}

// Monta o formulário. Devolve { no, valores(), conferir(), prepararEnvio(), mostrarErros(lista), aplicarCondicoes() }.
// Os formatos (CPF, CNPJ, CEP, telefone, número, moeda, data, nome próprio) vêm de formatos.js, o mesmo código do servidor.
const MASCARADOS = { cpf: 'cpf', cnpj: 'cnpj', cep: 'cep', telefone: 'telefone', moeda: 'moeda' };
const LEITOR = {
  texto: (v, c) => FMT.lerTexto(v, c.formato), nome: (v) => FMT.lerTexto(v, 'nome'), email: FMT.lerEmail, telefone: FMT.lerTelefone,
  cpf: FMT.lerCpf, cnpj: FMT.lerCnpj, cep: FMT.lerCep, data: FMT.lerData,
  numero: (v, c) => FMT.lerNumero(v, { casas: c.casas ?? null, min: c.min, max: c.max_valor }), moeda: (v, c) => FMT.lerMoeda(v, { min: c.min, max: c.max_valor }),
};
const PREVIA_CAMPO = { email: 'nome@exemplo.com', telefone: '(83) 99999-0000', cpf: '000.000.000-00', cnpj: '00.000.000/0000-00', cep: '00000-000', moeda: '0,00' };

// um campo de uma linha, com máscara e conferência ao sair (também usado nas células das tabelas)
function campoSimples(c, ini, { id, aoMudar, erro, rotuloAria }) {
  const t = c.tipo;
  if (t === 'data') {
    const inp = el('input', { id, type: 'date', value: ini ?? '', 'aria-label': rotuloAria || null, oninput: aoMudar });
    return { no: inp, ler: () => inp.value };
  }
  const inp = el('input', {
    id, type: t === 'email' ? 'email' : t === 'telefone' ? 'tel' : 'text', 'aria-label': rotuloAria || null,
    inputmode: ['cpf', 'cep', 'moeda'].includes(t) ? 'numeric' : t === 'numero' ? 'decimal' : t === 'telefone' ? 'tel' : null,
    autocomplete: t === 'email' ? 'email' : t === 'telefone' ? 'tel' : t === 'nome' || c.formato === 'nome' ? 'name' : t === 'cep' ? 'postal-code' : 'off',
    maxlength: t === 'texto' ? c.max || 300 : null,
    placeholder: PREVIA_CAMPO[t] || (t === 'assinatura' ? 'Nome completo' : null),
    oninput: () => { if (MASCARADOS[t]) inp.value = FMT.mascara(MASCARADOS[t], inp.value); aoMudar(); },
  });
  if (ini !== undefined && ini !== null && ini !== '') {
    inp.value = t === 'telefone' ? FMT.formatarTelefone(ini) : t === 'moeda' ? FMT.formatarNumero(ini, 2) : t === 'numero' ? FMT.formatarNumero(ini, c.casas ?? null) : String(ini);
  }
  // ao sair do campo: mostra o valor como vai ser guardado, ou diz o que está errado
  inp.addEventListener('blur', () => {
    if (!inp.value.trim() || !LEITOR[t]) return;
    try {
      const v = LEITOR[t](inp.value, c);
      if (t === 'numero') inp.value = FMT.formatarNumero(v, c.casas ?? null);
      else if (t === 'moeda') inp.value = FMT.formatarNumero(v, 2);
      else if (t === 'telefone') inp.value = FMT.formatarTelefone(v);
      else inp.value = v;
      if (erro) erro.textContent = '';
    } catch (e) { if (erro) erro.textContent = e.message.replace(/^./, (x) => x.toUpperCase()) + '.'; }
  });
  const ler = () => inp.value.trim();
  if (t === 'moeda' || (t === 'numero' && c.unidade)) {
    const caixa = el('div', { class: 'fo-unidade' }, t === 'moeda' ? el('span', {}, 'R$') : null, inp, t === 'numero' ? el('span', {}, c.unidade) : null);
    return { no: caixa, ler, inp };
  }
  return { no: inp, ler, inp };
}

function montarCampos(campos, iniciais = {}, ctx) {
  const blocos = [];
  const leitores = {};
  const arquivos = {};      // campo -> [{ id, nome, tamanho }]
  const preparos = [];      // envios que acontecem só na hora de enviar (assinaturas)
  const lista = el('div', { class: 'fo-campos' });
  const obrigMarca = (c) => (c.obrig ? el('span', { class: 'fo-obrig', 'aria-hidden': 'true' }, ' *') : null);

  for (const c of campos) {
    const id = `c-${c.id}`;
    let bloco;
    const rotulo = c.rotulo ? el('label', { for: id, class: 'fo-rotulo' }, c.rotulo, obrigMarca(c)) : null;
    const ajuda = c.ajuda ? el('p', { class: 'fo-ajuda', id: `${id}-ajuda` }, c.ajuda) : null;
    const erro = el('p', { class: 'fo-erro', id: `${id}-erro`, role: 'alert' });
    const ini = iniciais[c.id];
    const t = c.tipo;

    if (t === 'secao') {
      bloco = el('div', { class: 'fo-secao' }, el('h2', { class: 'fo-secao__t' }, c.rotulo), ajuda);
    } else if (t === 'paragrafo') {
      bloco = el('div', { class: 'fo-paragrafo' }, ...paragrafos(c.texto));
    } else if (t === 'automatico') {
      const v = ctx.automaticos?.[c.id];
      if (!v) continue;
      bloco = el('div', { class: 'fo-campo fo-automatico' }, el('span', { class: 'fo-rotulo' }, c.rotulo), el('p', { class: 'fo-valor' }, v));
    } else if (['texto', 'email', 'telefone', 'numero', 'moeda', 'cpf', 'cnpj', 'cep', 'link', 'data'].includes(t)) {
      const s = campoSimples(c, ini, { id, aoMudar: () => ctx.mudou(), erro });
      if (s.inp) { s.inp.required = !!c.obrig; if (c.ajuda) s.inp.setAttribute('aria-describedby', `${id}-ajuda`); }
      leitores[c.id] = s.ler;
      bloco = el('div', { class: 'fo-campo' }, rotulo, ajuda, s.no, erro);
    } else if (t === 'texto_longo') {
      const ta = el('textarea', { id, name: c.id, rows: 5, maxlength: c.max || 6000, required: c.obrig || null, oninput: () => ctx.mudou() }, ini ?? '');
      leitores[c.id] = () => ta.value.trim();
      bloco = el('div', { class: 'fo-campo' }, rotulo, ajuda, ta, erro);
    } else if (t === 'escolha' || (t === 'marcar' && c.opcoes?.length)) {
      const multipla = t === 'marcar' || c.multipla;
      const marcados = new Set(Array.isArray(ini) ? ini : ini ? [ini] : []);
      const ops = c.opcoes.map((o, i) => el('label', { class: 'fo-opcao' },
        el('input', { type: multipla ? 'checkbox' : 'radio', name: c.id, value: o, id: `${id}-${i}`, checked: marcados.has(o) || null, onchange: () => ctx.mudou() }),
        el('span', {}, o)));
      leitores[c.id] = () => {
        const v = [...bloco.querySelectorAll('input:checked')].map((x) => x.value);
        return multipla ? v : v[0] ?? '';
      };
      bloco = el('fieldset', { class: 'fo-campo fo-grupo' }, el('legend', { class: 'fo-rotulo' }, c.rotulo, obrigMarca(c)), ajuda, el('div', { class: 'fo-opcoes' }, ops), erro);
    } else if (t === 'marcar' || t === 'consentimento') {
      const cb = el('input', { type: 'checkbox', id, name: c.id, checked: ini ? true : null, onchange: () => ctx.mudou() });
      leitores[c.id] = () => cb.checked;
      const termo = t === 'consentimento' && c.texto ? el('div', { class: 'fo-termo' }, ...paragrafos(c.texto)) : null;
      bloco = el('div', { class: 'fo-campo' }, termo, el('label', { class: 'fo-opcao', for: id }, cb, el('span', {}, c.rotulo, obrigMarca(c))), ajuda, erro);
    } else if (t === 'arquivo') {
      arquivos[c.id] = (ctx.arquivosIniciais || []).filter((a) => (Array.isArray(ini) ? ini : []).includes(a.id));
      const listaArq = el('ul', { class: 'fo-arquivos' });
      const max = c.max || 1;
      const aceitos = c.tipos_arquivo?.length ? c.tipos_arquivo.map((x) => '.' + x).join(',') : null;
      const inp = el('input', { type: 'file', id, accept: aceitos, multiple: max > 1 || null, class: 'fo-arquivo-input' });
      const botao = el('label', { for: id, class: 'fo-botao fo-botao-leve' }, 'Escolher arquivo');
      const desenhar = () => {
        listaArq.replaceChildren(...arquivos[c.id].map((a) => el('li', {},
          el('span', {}, a.nome, a.tamanho ? ` · ${tamanho(a.tamanho)}` : ''),
          el('button', { type: 'button', class: 'fo-tirar', 'aria-label': `Tirar ${a.nome}`, onclick: () => { arquivos[c.id] = arquivos[c.id].filter((x) => x !== a); desenhar(); ctx.mudou(); } }, '×'))));
        botao.style.display = arquivos[c.id].length >= max ? 'none' : '';
      };
      inp.addEventListener('change', async () => {
        const escolhidos = [...inp.files].slice(0, max - arquivos[c.id].length);
        inp.value = '';
        erro.textContent = '';
        for (const f of escolhidos) {
          const ext = (f.name.toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
          if (c.tipos_arquivo?.length && !c.tipos_arquivo.includes(ext)) { erro.textContent = `Só ${c.tipos_arquivo.map((x) => x.toUpperCase()).join(', ')}.`; continue; }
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
      bloco = el('div', { class: 'fo-campo' }, el('span', { class: 'fo-rotulo' }, c.rotulo, obrigMarca(c)), ajuda, listaArq, inp, botao,
        el('p', { class: 'fo-ajuda' }, [c.tipos_arquivo?.length ? c.tipos_arquivo.map((x) => x.toUpperCase()).join(', ') : null, `até ${c.max_mb || 20} MB`, max > 1 ? `até ${max} arquivos` : null].filter(Boolean).join(', ')),
        erro);
      queueMicrotask(desenhar);
    } else if (t === 'tabela' || t === 'pessoas') {
      // uma linha por item; cada coluna com o seu tipo (e a sua máscara)
      // linhas prontas (só tabela): o estúdio escreve a primeira coluna; a pessoa preenche o resto e, se o formulário
      // deixar, acrescenta outras linhas
      const cols = c.colunas || [];
      const k0 = cols[0];
      const prontas = t === 'tabela' && Array.isArray(c.linhas) ? c.linhas : [];
      const podeMais = !prontas.length || !!c.acrescentar;
      const corpo = el('div', { class: 'fo-tabela__corpo' });
      const linhas = [];
      const novaLinha = (valores = {}, pronta = null) => {
        const celulas = cols.map((k, j) => {
          if (pronta !== null && j === 0) {
            return { k, s: { ler: () => pronta }, no: el('div', { class: 'fo-celula fo-celula--fixa' }, el('span', { class: 'fo-celula__rot', 'aria-hidden': 'true' }, k.rotulo), el('span', { class: 'fo-celula__fixo' }, pronta)) };
          }
          const s = campoSimples(k, valores[k.id], { id: `${id}-${linhas.length}-${j}`, aoMudar: () => ctx.mudou(), rotuloAria: pronta !== null ? `${pronta}: ${k.rotulo}` : k.rotulo });
          return { k, s, no: el('div', { class: 'fo-celula' }, el('span', { class: 'fo-celula__rot', 'aria-hidden': 'true' }, k.rotulo), s.no) };
        });
        const linha = { celulas, pronta };
        const tirar = pronta !== null ? el('span', { 'aria-hidden': 'true' }) : el('button', { type: 'button', class: 'fo-tirar', 'aria-label': 'Tirar esta linha', onclick: () => {
          linhas.splice(linhas.indexOf(linha), 1); linha.no.remove(); botaoMais.hidden = !podeMais; ctx.mudou();
        } }, '×');
        linha.no = el('div', { class: `fo-tabela__linha${pronta !== null ? ' is-pronta' : ''}`, style: `--colunas:${cols.length}` }, ...celulas.map((x) => x.no), tirar);
        linhas.push(linha);
        corpo.append(linha.no);
        botaoMais.hidden = !podeMais || linhas.length >= (c.max || 20);
        return linha;
      };
      const botaoMais = el('button', { type: 'button', class: 'fo-botao fo-botao-leve', onclick: () => { const l = novaLinha(); l.celulas.find((x) => x.s.inp)?.s.inp.focus(); } }, t === 'pessoas' ? 'Adicionar pessoa' : 'Adicionar linha');
      const cab = el('div', { class: 'fo-tabela__cab', style: `--colunas:${cols.length}`, 'aria-hidden': 'true' }, ...cols.map((k, j) => el('span', {}, k.rotulo, k.obrig && !(j === 0 && prontas.length && !podeMais) ? ' *' : '')), el('span'));
      const salvas = Array.isArray(ini) ? ini : [];
      if (prontas.length) {
        // o que já estava salvo volta para a linha pronta do mesmo nome; o resto vira linha acrescentada
        prontas.forEach((p) => novaLinha(salvas.find((v) => v && String(v[k0.id] ?? '').trim() === p) || {}, p));
        if (podeMais) salvas.filter((v) => v && !prontas.includes(String(v[k0.id] ?? '').trim())).forEach((v) => novaLinha(v));
      } else (salvas.length ? salvas : [{}]).forEach((v) => novaLinha(v));
      // a linha pronta vai com o nome (o servidor a acha por ele), mas só se algo foi preenchido nela
      leitores[c.id] = () => linhas.map((l) => Object.fromEntries(l.celulas.map(({ k, s }) => [k.id, s.ler()])))
        .filter((l, i) => Object.entries(l).some(([kid, x]) => x && !(linhas[i].pronta !== null && kid === k0.id)));
      bloco = el('div', { class: 'fo-campo fo-tabela' }, el('span', { class: 'fo-rotulo' }, c.rotulo, obrigMarca(c)), ajuda, cab, corpo, botaoMais, erro);
    } else if (t === 'assinatura') {
      // assina com o dedo ou o mouse; o desenho sobe como PNG na hora de enviar
      const tela = el('canvas', { class: 'fo-assinatura__tela', width: 1200, height: 360, 'aria-label': 'Quadro para assinar', role: 'img' });
      const nome = el('input', { type: 'text', id, placeholder: 'Nome completo de quem assina', autocomplete: 'name', oninput: () => ctx.mudou() });
      nome.addEventListener('blur', () => { if (nome.value.trim()) nome.value = FMT.lerTexto(nome.value, 'nome'); });
      const estado = { tracos: 0, enviado: /^arq_/.test(ini?.arquivo || '') ? ini.arquivo : null, mudou: false };
      if (ini?.nome) nome.value = ini.nome;
      const g = tela.getContext('2d');
      const tinta = () => getComputedStyle(document.body).color;
      let desenhando = false;
      const ponto = (ev) => { const r = tela.getBoundingClientRect(); return [(ev.clientX - r.left) * (tela.width / r.width), (ev.clientY - r.top) * (tela.height / r.height)]; };
      tela.addEventListener('pointerdown', (ev) => { desenhando = true; tela.setPointerCapture(ev.pointerId); g.beginPath(); g.moveTo(...ponto(ev)); g.lineWidth = 4; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = tinta(); });
      tela.addEventListener('pointermove', (ev) => { if (!desenhando) return; g.lineTo(...ponto(ev)); g.stroke(); });
      const fim = () => { if (!desenhando) return; desenhando = false; estado.tracos++; estado.mudou = true; ctx.mudou(); };
      tela.addEventListener('pointerup', fim);
      tela.addEventListener('pointercancel', fim);
      const limpar = el('button', { type: 'button', class: 'fo-botao fo-botao-leve', onclick: () => { g.clearRect(0, 0, tela.width, tela.height); estado.tracos = 0; estado.enviado = null; estado.mudou = false; ctx.mudou(); } }, 'Limpar');
      const ja = estado.enviado ? el('p', { class: 'fo-ajuda' }, 'Assinatura já enviada. Para trocar, assine de novo no quadro.') : null;
      preparos.push(async () => {
        if (!estado.mudou || !estado.tracos) return;
        // o PNG vai com fundo transparente e o traço sempre escuro (no esquema Azul, a tela mostra o traço claro)
        const copia = Object.assign(document.createElement('canvas'), { width: tela.width, height: tela.height });
        const gc = copia.getContext('2d');
        gc.drawImage(tela, 0, 0);
        gc.globalCompositeOperation = 'source-in';
        gc.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--odisse-preto').trim() || 'black';
        gc.fillRect(0, 0, copia.width, copia.height);
        const blob = await new Promise((ok) => copia.toBlob(ok, 'image/png'));
        const r = await ctx.enviarArquivo(c.id, new File([blob], 'assinatura.png', { type: 'image/png' }));
        estado.enviado = r.arquivo.id;
        estado.mudou = false;
      });
      leitores[c.id] = () => ({ nome: nome.value.trim(), arquivo: estado.enviado || (estado.tracos ? '__pendente' : '') });
      bloco = el('div', { class: 'fo-campo fo-assinatura' }, el('label', { for: id, class: 'fo-rotulo' }, c.rotulo, obrigMarca(c)), ajuda,
        el('div', { class: 'fo-assinatura__quadro' }, tela, el('span', { class: 'fo-assinatura__linha', 'aria-hidden': 'true' })),
        el('div', { class: 'fo-assinatura__pe' }, ja, limpar), nome, erro);
    } else continue;
    bloco.dataset.campo = c.id;
    bloco.addEventListener('input', () => { erro.textContent = ''; });
    bloco.addEventListener('change', () => { if (t !== 'arquivo') erro.textContent = ''; });
    blocos.push({ c, bloco, erro });
    lista.append(bloco);
  }

  const valores = () => {
    const v = {};
    for (const { c } of blocos) {
      if (!leitores[c.id]) continue;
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
  const vazio = (x) => x === undefined || x === null || x === '' || x === false || (Array.isArray(x) && !x.length) || (typeof x === 'object' && !Array.isArray(x) && !x.nome && !x.arquivo);
  // confere antes de mandar: obrigatórios e formatos (a mesma regra do servidor)
  const conferir = () => {
    const v = valores();
    let primeiro = null;
    for (const { c, bloco, erro } of blocos) {
      if (!erro || bloco.hidden || !leitores[c.id]) continue;
      erro.textContent = '';
      const x = v[c.id];
      let msg = '';
      if (vazio(x)) { if (c.obrig) msg = c.tipo === 'consentimento' ? 'É preciso aceitar para enviar.' : 'Obrigatório.'; }
      else if (LEITOR[c.tipo]) { try { LEITOR[c.tipo](x, c); } catch (e) { msg = e.message.replace(/^./, (y) => y.toUpperCase()) + '.'; } }
      else if (c.tipo === 'assinatura' && !(x.nome && x.arquivo)) msg = x.arquivo ? 'Escreva o nome de quem assina.' : 'Assine no quadro.';
      else if (c.tipo === 'tabela' || c.tipo === 'pessoas') {
        // mesma regra do servidor: linha pronta em branco só falta se a pergunta for obrigatória
        const prontas = c.tipo === 'tabela' && Array.isArray(c.linhas) ? c.linhas : [];
        const k0 = c.colunas[0];
        // pergunta obrigatória com coluna obrigatória: toda linha pronta precisa vir (o leitor só manda as preenchidas)
        const obrigs = c.colunas.filter((k) => k !== k0 && k.obrig);
        const faltaPronta = c.obrig && obrigs.length ? prontas.find((p) => !x.some((l) => String(l[k0.id] ?? '').trim() === p)) : null;
        if (faltaPronta) msg = `${faltaPronta}: falta ${obrigs[0].rotulo}.`;
        x.forEach((linha, i) => {
          const pronta = prontas.length && prontas.includes(String(linha[k0.id] ?? '').trim()) ? linha[k0.id] : null;
          const resto = c.colunas.filter((k) => !(pronta !== null && k === k0));
          const onde = pronta !== null ? pronta : `Linha ${i + 1}`;
          for (const k of resto) {
            if (msg) break;
            if (!linha[k.id]) { if (k.obrig) msg = `${onde}: falta ${k.rotulo}.`; continue; }
            if (LEITOR[k.tipo]) { try { LEITOR[k.tipo](linha[k.id], k); } catch (e) { msg = `${onde}, ${k.rotulo}: ${e.message}.`; } }
          }
        });
      }
      if (msg) { erro.textContent = msg; primeiro ||= bloco; }
    }
    if (primeiro) { primeiro.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' }); primeiro.querySelector('input, textarea')?.focus({ preventScroll: true }); }
    return !primeiro;
  };
  const prepararEnvio = async () => { for (const p of preparos) await p(); };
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
  return { no: lista, valores, conferir, prepararEnvio, mostrarErros, aplicarCondicoes };
}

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
