const http = require('node:http');
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const { change } = require('./rotina.js');

const dir = process.env.DATA_DIR || path.join(require('node:os').homedir(), '.dois-lares-v2');
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const file = path.join(dir, 'agenda.json');
const keys = path.join(dir, 'acessos.json');

const normalizeCode = v =>
  String(v || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const token = () => crypto.randomBytes(24).toString('hex');
if (!fs.existsSync(keys) && (!process.env.CODE_PAI || !process.env.CODE_MAE)) {
  fs.writeFileSync(keys, JSON.stringify({ pai: token(), mae: token() }), { mode: 0o600, flag: 'wx' });
}

const fileCodes = fs.existsSync(keys) ? JSON.parse(fs.readFileSync(keys, 'utf8')) : {};
const codes = {
  pai: normalizeCode(process.env.CODE_PAI || fileCodes.pai),
  mae: normalizeCode(process.env.CODE_MAE || fileCodes.mae)
};

let state = fs.existsSync(file)
  ? JSON.parse(fs.readFileSync(file, 'utf8'))
  : require('./rotina.js').initial();

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2'
};

const blockedFiles = new Set(['servidor.cjs', 'teste.cjs', 'Iniciar.bat', 'LEIA-ME.txt', 'package.json', '.gitignore', 'GUIA-GITHUB-DEPLOY.md']);

const server = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'"
  );

  function reply(code, obj) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  }

  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/health') {
    return reply(200, { ok: true });
  }

  if (urlPath !== '/api') {
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const resolved = path.resolve(__dirname, rel);
    const rootResolved = path.resolve(__dirname);
    if (
      resolved.startsWith(rootResolved + path.sep) &&
      !rel.endsWith('.cjs') &&
      !rel.endsWith('.md') &&
      !blockedFiles.has(rel) &&
      fs.existsSync(resolved) &&
      fs.statSync(resolved).isFile()
    ) {
      const ext = path.extname(resolved).toLowerCase();
      res.setHeader('Content-Type', mimeTypes[ext] || 'application/octet-stream');
      return res.end(fs.readFileSync(resolved));
    }
    return reply(404, {});
  }

  const authHeader = req.headers.authorization || '';
  const sentToken = authHeader.startsWith('Bearer ') ? normalizeCode(authHeader.slice(7)) : '';
  const role = sentToken ? Object.keys(codes).find(r => codes[r] && sentToken === codes[r]) : null;
  if (!role) return reply(401, { error: 'Código inválido.' });

  if (req.method === 'POST') {
    try {
      let body = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 65536) return reply(413, {});
      }
      const a = JSON.parse(body);
      if (a.version !== (state?.version || 0)) {
        return reply(409, { error: 'Agenda atualizada em outra tela. Recarregue a página.' });
      }
      const next = change(state, a);
      fs.writeFileSync(file + '.tmp', JSON.stringify(next), { mode: 0o600 });
      fs.renameSync(file + '.tmp', file);
      state = next;
    } catch (err) {
      return reply(400, { error: err?.message || 'Não foi possível salvar. Confira a data e o acesso ao disco.' });
    }
  }

  reply(200, { role, state });
});

const port = Number(process.env.PORT) || 4173;
const host = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1');

server.listen(port, host, () => {
  if (process.env.PORT) {
    console.log(`Dois Lares online na porta ${port}`);
  } else {
    console.log(`Abra http://${host}:${port}`);
  }
});
