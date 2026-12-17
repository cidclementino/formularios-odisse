// As perguntas de percepção (nuvens, régua, fichas, linha do dia, proximidade, isto ou aquilo, marcar na imagem).
// Quem chama é o campos.js, então valem na página pública e no preenchimento do estúdio, em Universo › Documentos. As regras
// (limites, o que falta, o que se guarda) são as do servidor: universo.odisse.com.br/worker/dados/percepcao.js.
// montarPercepcao(c, ini, { el, id, mudou, imagem }) → { no, ler }. imagem(arq, 's' | 'm' | 'g') devolve o endereço, ou uma promessa dele.

import * as P from 'https://universo.odisse.com.br/worker/dados/percepcao.js';

const svg = (d, t = 16) => `<svg width="${t}" height="${t}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">${d}</svg>`;
const CERTO = svg('<path d="M3 8.5l3.4 3.4L13 4.6"/>');
const XIS = svg('<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/>');
const MAIS = svg('<path d="M2 8h12M8 2v12"/>');
const MENOS = svg('<path d="M2 8h12"/>');

export function montarPercepcao(c, ini, { el, id, mudou, imagem }) {
  let v0 = null;
  try { v0 = P.lerPercepcao(c, ini); } catch { v0 = null; } // rascunho de um limite antigo: recomeça
  const foto = (arq, v, attrs = {}) => {
    const img = el('img', { alt: '', decoding: 'async', ...attrs });
    Promise.resolve(imagem?.(arq, v)).then((u) => { if (u) img.src = u; }).catch(() => {});
    return img;
  };
  const apertar = (b, on) => b.setAttribute('aria-pressed', String(!!on));
  const aba = (texto, aoClicar) => el('button', { type: 'button', class: 'fp-aba', 'aria-pressed': 'false', onclick: aoClicar }, texto);
  const vazioEm = (x) => (x ? x : '');

  // ------------------------------------------------------------ escolher e recusar, com limite (as duas nuvens)
  function escolhas({ rotSim, rotNao, pintar }) {
    const S = { modo: 'sim', sim: [...(v0?.sim || [])], nao: [...(v0?.nao || [])] };
    const aviso = el('p', { class: 'fp-aviso', role: 'status' });
    const conta = { sim: el('span'), nao: el('span') };
    const abas = { sim: aba([rotSim, ' ', conta.sim], () => trocar('sim')), nao: aba([rotNao, ' ', conta.nao], () => trocar('nao')) };
    const max = () => ({ sim: c.max, nao: c.recusas || 0 });
    const ver = () => { for (const k of ['sim', 'nao']) { conta[k].textContent = `${S[k].length} de ${max()[k]}`; apertar(abas[k], S.modo === k); } pintar(S); };
    const trocar = (k) => { S.modo = k; aviso.textContent = ''; ver(); };
    const marcar = (x) => {
      const k = S.modo, o = k === 'sim' ? 'nao' : 'sim';
      aviso.textContent = '';
      if (S[k].includes(x)) S[k] = S[k].filter((y) => y !== x);
      else if (S[k].length >= max()[k]) { aviso.textContent = `O limite é ${max()[k]}. Tire uma para trocar.`; return; }
      else { S[k] = [...S[k], x]; S[o] = S[o].filter((y) => y !== x); }
      ver(); mudou();
    };
    return { S, ver, marcar, cab: el('div', { class: 'fp-abas', role: 'group', 'aria-label': 'O que marcar' }, abas.sim, c.recusas ? abas.nao : null), aviso };
  }

  const TIPOS = {
    nuvem_imagens() {
      const ims = c.imagens || [];
      const coment = { ...(v0?.comentarios || {}) };
      const spans = P.mosaico(ims.length);
      const campos = new Map();
      const botoes = ims.map((im, i) => {
        const marca = el('span', { class: 'fp-foto__marca', 'aria-hidden': 'true' });
        const b = el('button', { type: 'button', class: 'fp-foto', style: `--col:${spans[i]}`, 'aria-pressed': 'false', onclick: () => E.marcar(im.arquivo) }, foto(im.arquivo, 'm', { loading: 'lazy' }), marca);
        return { im, b, marca, nome: im.nome || `Imagem ${i + 1}` };
      });
      const lista = el('div', { class: 'fp-comentarios__lista' });
      const bloco = c.comentar ? el('div', { class: 'fp-comentarios' }, el('p', { class: 'fp-comentarios__t' }, 'O que chamou sua atenção em cada uma? ', el('span', {}, '(opcional)')), lista) : null;
      const pintar = (S) => {
        for (const x of botoes) {
          const e = S.sim.includes(x.im.arquivo) ? 'sim' : S.nao.includes(x.im.arquivo) ? 'nao' : '';
          if (x.b.dataset.e !== e) { x.b.dataset.e = e; x.marca.innerHTML = e === 'sim' ? CERTO : e === 'nao' ? XIS : ''; }
          apertar(x.b, e);
          x.b.setAttribute('aria-label', x.nome + (e === 'sim' ? ', me atrai' : e === 'nao' ? ', não quero' : ''));
        }
        if (!bloco) return;
        // um campo por escolhida, na ordem em que foram escolhidas; o que já foi escrito não se perde ao tirar e pôr de volta
        for (const [a, no] of campos) if (!S.sim.includes(a)) { no.remove(); campos.delete(a); }
        for (const a of S.sim) if (!campos.has(a)) {
          const inp = el('input', { type: 'text', maxlength: 300, placeholder: 'A luz, o piso…', 'aria-label': `O que chamou sua atenção em ${P.nomeImagem(c, a)}`, oninput: () => { coment[a] = inp.value; mudou(); } });
          inp.value = coment[a] || '';
          const no = el('div', { class: 'fp-comentario' }, foto(a, 's'), inp);
          campos.set(a, no); lista.append(no);
        }
        bloco.hidden = !S.sim.length;
      };
      const E = escolhas({ rotSim: 'Me atrai', rotNao: 'Não quero', pintar });
      E.ver();
      return { no: el('div', { class: 'fp-nuvem' }, E.cab, E.aviso, el('div', { class: 'fp-fotos' }, botoes.map((x) => x.b)), bloco),
        ler: () => ({ sim: E.S.sim, nao: E.S.nao, comentarios: coment }) };
    },

    nuvem_palavras() {
      let lista = [...c.opcoes];
      if (c.embaralhar) for (let i = lista.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [lista[i], lista[j]] = [lista[j], lista[i]]; }
      for (const x of [...(v0?.sim || []), ...(v0?.nao || [])]) if (!lista.includes(x)) lista.push(x);
      const caixa = el('div', { class: 'fp-palavras' });
      const botoes = new Map();
      const por = (t) => { const b = el('button', { type: 'button', class: 'fp-palavra', onclick: () => E.marcar(t) }, t); botoes.set(t, b); caixa.append(b); };
      const E = escolhas({ rotSim: 'Tem a ver', rotNao: 'Não tem', pintar: (S) => botoes.forEach((b, t) => { b.dataset.e = S.sim.includes(t) ? 'sim' : S.nao.includes(t) ? 'nao' : ''; apertar(b, b.dataset.e); }) });
      lista.forEach(por);
      let outra = null;
      if (c.outra) {
        const inp = el('input', { type: 'text', maxlength: 30, placeholder: 'Outra palavra', 'aria-label': 'Outra palavra', onkeydown: (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); juntar(); } } });
        const juntar = () => {
          const t = inp.value.replace(/\s+/g, ' ').trim();
          if (!t) return inp.focus();
          let achada = [...botoes.keys()].find((x) => x.toLowerCase() === t.toLowerCase());
          if (!achada) { achada = t[0].toLocaleUpperCase('pt-BR') + t.slice(1); por(achada); }
          inp.value = '';
          // quem escreve a palavra quer marcá-la
          if (!E.S[E.S.modo].includes(achada)) E.marcar(achada); else E.ver();
        };
        outra = el('div', { class: 'fp-outra' }, inp, el('button', { type: 'button', class: 'fo-botao fo-botao-leve', onclick: juntar }, 'Adicionar'));
      }
      E.ver();
      return { no: el('div', { class: 'fp-nuvem' }, E.cab, E.aviso, caixa, outra), ler: () => ({ sim: E.S.sim, nao: E.S.nao }) };
    },

    regua() {
      const v = { ...(v0 || {}) };
      return { no: el('div', { class: 'fp-reguas' }, (c.pares || []).map((p) => {
        const r = el('input', { type: 'range', class: 'fp-regua', min: 0, max: 10, step: 1, 'aria-label': `De “${p.a}” a “${p.b}”` });
        r.value = v[p.id] ?? 5;
        const ver = () => { r.classList.toggle('is-vazia', v[p.id] === undefined); r.setAttribute('aria-valuetext', v[p.id] === undefined ? 'sem resposta' : v[p.id] === 5 ? 'no meio' : `${Math.abs(v[p.id] - 5) * 20}% para ${v[p.id] < 5 ? p.a : p.b}`); };
        const pegar = () => { if (v[p.id] === Number(r.value)) return; v[p.id] = Number(r.value); ver(); mudou(); };
        // o toque exatamente no meio não muda o valor do controle: por isso também o clique e a tecla
        for (const ev of ['input', 'click']) r.addEventListener(ev, pegar);
        r.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pegar(); } });
        ver();
        return el('div', {}, r, el('div', { class: 'fp-regua__pontas' }, el('span', {}, p.a), el('span', {}, p.b)));
      })), ler: () => v };
    },

    fichas() {
      const v = Object.fromEntries(c.opcoes.map((o) => [o, v0?.[o] || 0]));
      const resta = el('p', { class: 'fp-resta', role: 'status' });
      const linhas = c.opcoes.map((o) => {
        const q = el('span', { class: 'fp-fichas__q', role: 'img' }, Array.from({ length: c.total }, () => el('i')));
        const por = (d) => () => { v[o] += d; ver(); mudou(); };
        const menos = el('button', { type: 'button', class: 'fp-passo', html: MENOS, 'aria-label': `Tirar uma ficha de ${o}`, onclick: por(-1) });
        const mais = el('button', { type: 'button', class: 'fp-passo', html: MAIS, 'aria-label': `Pôr uma ficha em ${o}`, onclick: por(1) });
        return { o, q, menos, mais, no: el('div', { class: 'fp-fichas__linha' }, el('span', { class: 'fp-fichas__n' }, o), q, el('span', { class: 'fp-fichas__b' }, menos, mais)) };
      });
      const ver = () => {
        const n = c.total - P.soma(v);
        resta.textContent = n === 0 ? 'Todas as fichas usadas' : n === 1 ? 'Resta 1 ficha' : `Restam ${n} fichas`;
        for (const l of linhas) {
          l.q.setAttribute('aria-label', v[l.o] === 1 ? '1 ficha' : `${v[l.o]} fichas`);
          [...l.q.children].forEach((i, k) => i.classList.toggle('is-cheia', k < v[l.o]));
          l.menos.disabled = v[l.o] === 0; l.mais.disabled = n === 0;
        }
      };
      ver();
      return { no: el('div', { class: 'fp-fichas' }, resta, el('div', {}, linhas.map((l) => l.no))), ler: () => v };
    },

    dia() {
      const horas = P.horasDe(c);
      const gente = v0 ? v0.map((p) => ({ nome: p.nome, util: { ...p.util }, fds: { ...(p.fds || {}) } })) : [{ nome: 'Eu', util: {}, fds: {} }];
      let quem = 0, quando = 'util', escrevendo = false;
      const tem = (p, l, h) => (p[quando][l] || []).includes(h);
      const barra = el('div', { class: 'fp-abas', role: 'group', 'aria-label': 'Pessoa' });
      const dias = c.fds ? el('div', { class: 'fp-abas', role: 'group', 'aria-label': 'Dia' }, [['util', 'Dia de semana'], ['fds', 'Fim de semana']].map(([k, t]) => { const b = aba(t, () => { quando = k; ver(); }); b.dataset.k = k; return b; })) : null;
      const celulas = [];
      const grade = el('div', { class: 'fp-dia', style: `--horas:${horas.length}` }, el('span', { class: 'fp-dia__canto' }), horas.map((h) => el('span', { class: 'fp-dia__h' }, `${h}h`)),
        c.opcoes.flatMap((l) => [el('span', { class: 'fp-dia__l' }, l), ...horas.map((h) => {
          const b = el('button', { type: 'button', class: 'fp-dia__c', 'aria-label': `${l}, ${P.faixa(h, c.passo)}`, onclick: () => {
            const p = gente[quem], x = p[quando][l] || [];
            p[quando][l] = x.includes(h) ? x.filter((y) => y !== h) : [...x, h];
            ver(); mudou();
          } }, el('i'));
          celulas.push({ l, h, b });
          return b;
        })]));
      const legEu = el('span'), legenda = el('p', { class: 'fp-legenda' }, el('span', {}, el('i', { class: 'is-eu' }), legEu), el('span', {}, el('i', { class: 'is-outra' }), 'As outras pessoas'));
      const desenharBarra = () => {
        barra.replaceChildren(...gente.map((p, i) => {
          if (escrevendo && i === quem) {
            const inp = el('input', { type: 'text', class: 'fp-dia__nome', maxlength: 40, 'aria-label': 'Nome da pessoa', value: p.nome });
            let fechou = false;
            const fim = () => { if (fechou) return; fechou = true; p.nome = inp.value.replace(/\s+/g, ' ').trim() || p.nome; escrevendo = false; desenharBarra(); ver(); mudou(); };
            inp.addEventListener('blur', fim);
            inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); fim(); } });
            queueMicrotask(() => { inp.focus(); inp.select(); });
            return inp;
          }
          // tocar de novo na pessoa escolhida abre o nome para escrever
          const b = aba(p.nome, () => { if (i === quem && c.pessoas) escrevendo = true; else quem = i; desenharBarra(); ver(); });
          if (i === quem && c.pessoas) b.title = 'Toque de novo para mudar o nome';
          apertar(b, i === quem);
          return b;
        }), ...(c.pessoas && gente.length < 10 ? [aba('Adicionar pessoa', () => { gente.push({ nome: `Pessoa ${gente.length + 1}`, util: {}, fds: {} }); quem = gente.length - 1; escrevendo = true; desenharBarra(); ver(); })] : []));
      };
      const ver = () => {
        for (const x of celulas) { apertar(x.b, tem(gente[quem], x.l, x.h)); x.b.classList.toggle('tem-outra', gente.some((p, i) => i !== quem && tem(p, x.l, x.h))); }
        dias?.querySelectorAll('button').forEach((b) => apertar(b, b.dataset.k === quando));
        legEu.textContent = gente[quem].nome;
        legenda.hidden = gente.length < 2;
      };
      desenharBarra(); ver();
      return { no: el('div', { class: 'fp-pilha' }, c.pessoas ? barra : null, dias, grade, legenda), ler: () => gente };
    },

    proximidade() {
      const v = new Map((v0 || []).map((p) => [`${p.a}|${p.b}`, p.grau]));
      return { no: el('div', {}, P.combinacoes(c.opcoes).map(([a, b]) => {
        const k = `${a}|${b}`, nome = `${a} e ${b[0].toLocaleLowerCase('pt-BR')}${b.slice(1)}`;
        const bs = c.graus.map((g, i) => el('button', { type: 'button', class: 'fp-grau', onclick: () => { if (v.get(k) === i) v.delete(k); else v.set(k, i); ver(); mudou(); } }, g));
        const ver = () => bs.forEach((x, i) => apertar(x, v.get(k) === i));
        ver();
        return el('div', { class: 'fp-par', role: 'group', 'aria-label': nome }, el('span', {}, nome), el('span', { class: 'fp-par__g' }, bs));
      })), ler: () => [...v].map(([k, grau]) => { const [a, b] = k.split('|'); return { a, b, grau }; }) };
    },

    isto_aquilo() {
      const ds = c.duplas || [], v = { ...(v0 || {}) };
      const falta = ds.findIndex((d) => !v[d.id]);
      let i = falta < 0 ? ds.length : falta;
      const caixa = el('div', { class: 'fp-pilha' });
      const ir = (r) => { if (r) v[ds[i].id] = r; else delete v[ds[i].id]; i++; desenhar(true); mudou(); };
      const desenhar = (focar) => {
        if (i < ds.length) {
          const d = ds[i];
          const lados = ['a', 'b'].filter((k) => d[k]).map((k) => {
            const nome = d[k].nome || `Imagem ${k === 'a' ? 1 : 2}`;
            const b = el('button', { type: 'button', class: 'fp-lado', 'aria-label': nome, onclick: () => ir(k) }, el('span', { class: 'fp-lado__f' }, foto(d[k].arquivo, 'm')), c.legenda && d[k].nome ? el('span', { class: 'fp-lado__t' }, d[k].nome) : null);
            apertar(b, v[d.id] === k);
            return b;
          });
          const pular = c.tanto_faz ? aba('Tanto faz', () => ir('x')) : c.obrig ? el('span') : aba('Pular', () => ir(null));
          if (c.tanto_faz) apertar(pular, v[d.id] === 'x');
          caixa.replaceChildren(el('div', { class: 'fp-lados' }, lados), el('div', { class: 'fp-passos' }, i ? aba('Voltar', () => { i--; desenhar(true); }) : el('span'), el('span', { class: 'fp-passos__n', role: 'status' }, `${i + 1} de ${ds.length}`), pular));
          if (focar) lados[0]?.focus({ preventScroll: true });
        } else {
          const feitas = ds.filter((d) => v[d.id]);
          caixa.replaceChildren(el('div', { class: 'fp-feitas' }, feitas.map((d) => (v[d.id] === 'x'
            ? el('figure', {}, el('span', { class: 'fp-feitas__2' }, foto(d.a.arquivo, 's'), foto(d.b.arquivo, 's')), el('figcaption', {}, 'Tanto faz'))
            : el('figure', {}, foto(d[v[d.id]].arquivo, 's'), c.legenda && d[v[d.id]].nome ? el('figcaption', {}, d[v[d.id]].nome) : null)))),
          el('button', { type: 'button', class: 'fo-botao fo-botao-leve', onclick: () => { i = 0; desenhar(true); } }, 'Rever escolhas'));
        }
      };
      desenhar();
      return { no: caixa, ler: () => v };
    },

    marcar_imagem() {
      const pts = (v0 || []).map((p) => ({ ...p }));
      let marca = 0;
      const abas = c.marcas.map((m, i) => aba(m, () => { marca = i; ver(); }));
      const camada = el('div', { class: 'fp-pontos' }), lista = el('div', { class: 'fp-pontos__lista' });
      const cheio = el('p', { class: 'fp-aviso', role: 'status' });
      const numero = (p, n, attrs = {}) => el('span', { class: `fp-ponto is-${p.marca}`, ...attrs }, String(n));
      const alvo = el('button', { type: 'button', class: 'fp-alvo', 'aria-label': 'Marcar um ponto na imagem', onclick: (ev) => {
        if (pts.length >= c.max) { cheio.textContent = `O limite é ${c.max} pontos. Tire um para pôr outro.`; return; }
        const r = alvo.getBoundingClientRect();
        // pelo teclado não há lugar do toque: o ponto nasce no meio
        const [x, y] = ev.detail ? [(ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height] : [0.5, 0.5];
        pts.push({ x: Math.min(Math.max(x, 0), 1) * 100, y: Math.min(Math.max(y, 0), 1) * 100, marca, texto: '' });
        desenhar(); mudou();
        lista.lastElementChild?.querySelector('input')?.focus({ preventScroll: true });
      } }, c.imagem ? foto(c.imagem.arquivo, 'g', { alt: c.imagem.nome || '' }) : null);
      const ver = () => abas.forEach((b, i) => apertar(b, i === marca));
      const desenhar = () => {
        cheio.textContent = '';
        camada.replaceChildren(...pts.map((p, i) => numero(p, i + 1, { style: `left:${p.x}%;top:${p.y}%` })));
        lista.replaceChildren(...pts.map((p, i) => {
          const inp = el('input', { type: 'text', maxlength: 300, placeholder: `${c.marcas[p.marca]}: por quê?`, 'aria-label': `Ponto ${i + 1}, ${c.marcas[p.marca]}`, oninput: () => { p.texto = inp.value; mudou(); } });
          inp.value = p.texto || '';
          return el('div', { class: 'fp-pontos__linha' }, numero(p, i + 1), inp, el('button', { type: 'button', class: 'fo-tirar', 'aria-label': `Tirar o ponto ${i + 1}`, onclick: () => { pts.splice(i, 1); desenhar(); mudou(); } }, '×'));
        }));
      };
      ver(); desenhar();
      return { no: el('div', { class: 'fp-pilha' }, el('div', { class: 'fp-abas', role: 'group', 'aria-label': 'O que marcar' }, abas), el('div', { class: 'fp-quadro' }, alvo, camada), cheio, lista,
        el('p', { class: 'fo-ajuda' }, `Até ${c.max} pontos.`)), ler: () => pts };
    },
  };

  const m = TIPOS[c.tipo]();
  m.no.id = id;
  // a resposta sai limpa pela mesma regra do servidor; sem nada respondido, vazia
  return { no: m.no, ler: () => { try { return vazioEm(P.lerPercepcao(c, m.ler())); } catch { return m.ler(); } } };
}
export const ePercepcao = P.ePercepcao;
export const faltaNaResposta = P.faltaNaResposta;
