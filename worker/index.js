// formularios-odisse — a porta pública dos formulários do Odisse (f.odisse.com.br).
//
// A página (GitHub Pages, este repositório) chama este Worker; ele confere o Turnstile e repassa ao hub do Universo
// pelo ponto de entrada "Formularios" (service binding UNIVERSO), que só aceita as rotas públicas dos formulários.
// Nada fica guardado aqui: o formulário e as respostas moram no banco do Universo.
//
//   GET  /f/:slug                                     -> formulário publicado (ou por que está fechado)
//   POST /f/:slug/respostas { dados, origem?, enviar?, turnstile }   -> envia (ou abre rascunho para arquivos)
//   PUT  /f/:slug/respostas/:rsp/arquivos/:campo?chave=&nome=        (corpo binário)
//   POST /f/:slug/respostas/:rsp/enviar { chave, dados, origem? }
//   GET  /r/:token | POST /r/:token { dados, enviar? } | PUT /r/:token/arquivos/:campo?nome=
//   GET  /(f/:slug|r/:token|p/:token)/imagem/:arq?variante=s|m    -> imagem de uma pergunta (só as que o formulário usa)
//   GET  /p/:token                                    -> prévia do rascunho (só leitura; link de 1 h criado no Universo)
//
// Secrets (pelo GitHub Actions): TURNSTILE_SECRET.

const ORIGENS = ['https://f.odisse.com.br', 'http://localhost:4000', 'http://localhost:8080', 'http://127.0.0.1:4000'];
const MAX_CORPO = 52 * 1024 * 1024;

function cors(origem) {
  return {
    'Access-Control-Allow-Origin': ORIGENS.includes(origem) ? origem : ORIGENS[0],
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

async function conferirTurnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return { ok: false, erro: 'proteção contra spam não configurada' };
  if (!token) return { ok: false, erro: 'confirme que você não é um robô' };
  const corpo = new FormData();
  corpo.append('secret', env.TURNSTILE_SECRET);
  corpo.append('response', String(token));
  if (ip) corpo.append('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: corpo });
  const j = await r.json().catch(() => ({}));
  if (!j.success) return { ok: false, erro: 'a verificação expirou; confirme de novo' };
  return { ok: true };
}

export default {
  async fetch(request, env) {
    const origem = request.headers.get('Origin') || '';
    const CORS = cors(origem);
    const json = (data, status = 200) => new Response(JSON.stringify(data), {
      status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...CORS },
    });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    const url = new URL(request.url);
    const partes = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const [tipo, chave, ...resto] = partes;
    if (!['f', 'r', 'p'].includes(tipo) || !chave) return json({ erro: 'rota não encontrada' }, 404);
    const imagem = request.method === 'GET' && resto.length === 2 && resto[0] === 'imagem';
    if (tipo === 'p' && (request.method !== 'GET' || (resto.length && !imagem))) return json({ erro: 'a prévia não recebe respostas' }, 405);
    if (!['GET', 'POST', 'PUT'].includes(request.method)) return json({ erro: 'método não aceito' }, 405);
    if (!env.UNIVERSO) return json({ erro: 'ligação com o Universo não configurada' }, 503);

    // caminho no hub
    const base = `formularios/${{ f: 'publico', r: 'link', p: 'previa' }[tipo]}/${encodeURIComponent(chave)}`;
    const destino = new URL(`https://universo/api/v1/${base}${resto.length ? '/' + resto.map(encodeURIComponent).join('/') : ''}`);
    for (const k of ['chave', 'nome', 'variante']) if (url.searchParams.has(k)) destino.searchParams.set(k, url.searchParams.get(k));

    const init = { method: request.method, headers: {} };
    if (request.method === 'POST') {
      const corpo = await request.json().catch(() => ({}));
      // resposta nova num formulário público (envio direto ou rascunho para arquivos): exige o Turnstile
      if (tipo === 'f' && resto.length === 1 && resto[0] === 'respostas') {
        const t = await conferirTurnstile(env, corpo.turnstile, request.headers.get('CF-Connecting-IP'));
        if (!t.ok) return json({ erro: t.erro, turnstile: true }, 403);
      }
      delete corpo.turnstile;
      init.body = JSON.stringify(corpo);
      init.headers['Content-Type'] = 'application/json';
    } else if (request.method === 'PUT') {
      const tam = Number(request.headers.get('Content-Length') || 0);
      if (tam > MAX_CORPO) return json({ erro: 'arquivo grande demais' }, 413);
      const corpo = await request.arrayBuffer();
      if (corpo.byteLength > MAX_CORPO) return json({ erro: 'arquivo grande demais' }, 413);
      init.body = corpo;
      init.headers['Content-Type'] = request.headers.get('Content-Type') || 'application/octet-stream';
      init.headers['Content-Length'] = String(corpo.byteLength);
    }

    const r = await env.UNIVERSO.fetch(new Request(destino, init));
    return new Response(r.body, {
      status: r.status,
      headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/json; charset=utf-8', 'Cache-Control': (imagem && r.ok && r.headers.get('Cache-Control')) || 'no-store', ...CORS },
    });
  },
};
