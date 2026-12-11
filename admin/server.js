// Panel de administración del Portal de aplicaciones Below Trade.
// Guarda los cambios en links.json del repositorio de GitHub; el sitio estático
// se vuelve a publicar solo en Render con cada commit.
//
// Variables de entorno:
//   ADMIN_USER      usuario administrador (por defecto "admin")
//   ADMIN_PASSWORD  contraseña del administrador (obligatoria)
//   GITHUB_TOKEN    token fine-grained con permiso Contents: Read and write sobre el repo
//   GITHUB_REPO     dueño/repositorio (por defecto gilbertoagustoruiz-rgb/Links_apps)
//   GITHUB_BRANCH   rama (por defecto main)
//   PORTAL_URL      URL pública del portal (para el botón "Ver portal")

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const USER = process.env.ADMIN_USER || 'admin';
const PASS = process.env.ADMIN_PASSWORD || '';
const TOKEN = process.env.GITHUB_TOKEN || '';
const REPO = process.env.GITHUB_REPO || 'gilbertoagustoruiz-rgb/Links_apps';
const BRANCH = process.env.GITHUB_BRANCH || 'main';
const PORTAL = process.env.PORTAL_URL || 'https://links-apps.onrender.com';
const FILE = 'links.json';
const KEY = crypto.createHash('sha256').update('links-admin|' + PASS + '|' + TOKEN).digest();
const SESSION_HOURS = 12;
const PAGE = fs.readFileSync(path.join(__dirname, 'admin.html'), 'utf8');

/* ---------- sesión ---------- */
const sign = v => crypto.createHmac('sha256', KEY).update(v).digest('base64url');
function makeSession() {
  const exp = String(Date.now() + SESSION_HOURS * 3600e3);
  return exp + '.' + sign(exp);
}
function validSession(req) {
  const m = /(?:^|;\s*)sid=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  if (!exp || !sig) return false;
  const good = sign(exp);
  if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return false;
  return Number(exp) > Date.now();
}
const eq = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

/* límite de intentos de login por IP */
const tries = new Map();
function blocked(ip) {
  const t = tries.get(ip);
  return t && t.n >= 5 && Date.now() - t.at < 15 * 60e3;
}
function fail(ip) {
  const t = tries.get(ip);
  if (!t || Date.now() - t.at > 15 * 60e3) tries.set(ip, { n: 1, at: Date.now() });
  else t.n++;
}

/* ---------- GitHub ---------- */
const gh = (p, opt = {}) => fetch('https://api.github.com/repos/' + REPO + p, {
  ...opt,
  headers: {
    Authorization: 'Bearer ' + TOKEN,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'links-apps-admin',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(opt.headers || {})
  }
});
async function readLinks() {
  const r = await gh('/contents/' + FILE + '?ref=' + encodeURIComponent(BRANCH));
  if (!r.ok) throw new Error('GitHub respondió ' + r.status + ' al leer ' + FILE);
  const j = await r.json();
  return { sha: j.sha, links: JSON.parse(Buffer.from(j.content, 'base64').toString('utf8')) };
}
async function writeLinks(links, sha) {
  const body = {
    message: 'Actualiza enlaces del portal (panel admin)',
    content: Buffer.from(JSON.stringify(links, null, 2) + '\n', 'utf8').toString('base64'),
    sha,
    branch: BRANCH
  };
  const r = await gh('/contents/' + FILE, { method: 'PUT', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
  if (r.status === 409 || r.status === 422) { const e = new Error('conflict'); e.code = 409; throw e; }
  if (!r.ok) throw new Error('GitHub respondió ' + r.status + ' al guardar');
  const j = await r.json();
  return j.content.sha;
}
function clean(list) {
  if (!Array.isArray(list)) throw new Error('Formato inválido');
  if (list.length > 500) throw new Error('Demasiados enlaces');
  return list.map((l, i) => {
    const name = String(l.name || '').trim().slice(0, 60);
    const url = String(l.url || '').trim();
    const categoria = String(l.categoria || '').trim().slice(0, 40);
    const descripcion = String(l.descripcion || '').trim().slice(0, 110);
    if (!name || !categoria) throw new Error('Fila ' + (i + 1) + ': falta nombre o categoría');
    if (!/^https:\/\/\S+$/i.test(url) || url.length > 2000) throw new Error('Fila ' + (i + 1) + ': el enlace debe empezar con https://');
    return { name, url, categoria, descripcion };
  });
}

/* ---------- HTTP ---------- */
function send(res, code, data, headers = {}) {
  const isStr = typeof data === 'string';
  res.writeHead(code, {
    'Content-Type': isStr ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    ...headers
  });
  res.end(isStr ? data : JSON.stringify(data));
}
function readBody(req) {
  return new Promise((ok, ko) => {
    let s = '';
    req.on('data', c => { s += c; if (s.length > 1e6) { ko(new Error('too big')); req.destroy(); } });
    req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch (e) { ko(e); } });
  });
}
const cookie = (v, age) => `sid=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  try {
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/admin')) {
      return send(res, 200, PAGE.replace('__PORTAL_URL__', PORTAL.replace(/[^\w:/.\-]/g, '')));
    }
    if (req.method === 'GET' && url.pathname === '/healthz') return send(res, 200, { ok: true });

    if (url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && !(req.headers['content-type'] || '').includes('application/json')) return send(res, 415, { error: 'JSON requerido' });

      if (url.pathname === '/api/login' && req.method === 'POST') {
        if (!PASS || !TOKEN) return send(res, 500, { error: 'Falta configurar ADMIN_PASSWORD o GITHUB_TOKEN en Render.' });
        if (blocked(ip)) return send(res, 429, { error: 'Demasiados intentos. Espera 15 minutos.' });
        const b = await readBody(req);
        if (eq(b.user || '', USER) & eq(b.password || '', PASS)) {
          tries.delete(ip);
          return send(res, 200, { ok: true }, { 'Set-Cookie': cookie(makeSession(), SESSION_HOURS * 3600) });
        }
        fail(ip);
        return send(res, 401, { error: 'Usuario o contraseña incorrectos.' });
      }
      if (url.pathname === '/api/logout' && req.method === 'POST') {
        return send(res, 200, { ok: true }, { 'Set-Cookie': cookie('x', 0) });
      }
      if (!validSession(req)) return send(res, 401, { error: 'Sesión vencida. Vuelve a ingresar.' });

      if (url.pathname === '/api/links' && req.method === 'GET') {
        return send(res, 200, await readLinks());
      }
      if (url.pathname === '/api/links' && req.method === 'PUT') {
        const b = await readBody(req);
        let links;
        try { links = clean(b.links); } catch (e) { return send(res, 400, { error: e.message }); }
        try {
          const sha = await writeLinks(links, String(b.sha || ''));
          return send(res, 200, { ok: true, sha, links });
        } catch (e) {
          if (e.code === 409) return send(res, 409, { error: 'Alguien cambió los enlaces mientras editabas. Recarga y vuelve a intentar.' });
          throw e;
        }
      }
      return send(res, 404, { error: 'No encontrado' });
    }
    send(res, 404, 'No encontrado');
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Error del servidor: ' + e.message });
  }
}).listen(PORT, () => console.log('Admin escuchando en ' + PORT));
