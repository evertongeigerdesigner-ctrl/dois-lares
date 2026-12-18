const { change, initial } = require('../rotina.js');

const GH_REPO = process.env.GH_DATA_REPO || 'evertongeigerdesigner-ctrl/dois-lares-dados';

const normalizeCode = v =>
  String(v || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

function b64DecodeUtf8(str) {
  return Buffer.from(str.replace(/\s+/g, ''), 'base64').toString('utf8');
}

function b64EncodeUtf8(str) {
  return Buffer.from(str, 'utf8').toString('base64');
}

async function ghGetAgenda(token) {
  const r = await fetch(`https://api.github.com/repos/${GH_REPO}/contents/agenda.json?t=${Date.now()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'DoisLares-Vercel'
    },
    cache: 'no-store'
  });
  if (r.status === 404) {
    return { sha: null, state: initial() };
  }
  if (!r.ok) {
    throw new Error(`Erro ao ler dados no GitHub (${r.status}).`);
  }
  const data = await r.json();
  return {
    sha: data.sha,
    state: JSON.parse(b64DecodeUtf8(data.content))
  };
}

async function ghSaveAgenda(token, next, sha, role) {
  const body = {
    message: `Atualização (${role}) v${next.version}`,
    content: b64EncodeUtf8(JSON.stringify(next))
  };
  if (sha) body.sha = sha;

  const r = await fetch(`https://api.github.com/repos/${GH_REPO}/contents/agenda.json`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'DoisLares-Vercel'
    },
    body: JSON.stringify(body)
  });

  if (!r.ok) {
    throw new Error(`Conflito ou falha ao salvar no GitHub (${r.status}).`);
  }
  return next;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const token = process.env.GH_TOKEN;
  if (!token) {
    return res.status(500).json({ error: 'Variável GH_TOKEN não configurada na Vercel.' });
  }

  const codes = {
    pai: normalizeCode(process.env.CODE_PAI || 'pai'),
    mae: normalizeCode(process.env.CODE_MAE || 'mae')
  };

  const authHeader = req.headers.authorization || '';
  const sentToken = authHeader.startsWith('Bearer ') ? normalizeCode(authHeader.slice(7)) : '';
  const role = sentToken ? Object.keys(codes).find(r => codes[r] && sentToken === codes[r]) : null;
  if (!role) {
    return res.status(401).json({ error: 'Código inválido.' });
  }

  try {
    const current = await ghGetAgenda(token);
    if (req.method === 'POST') {
      const action = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!action || action.version !== (current.state?.version || 0)) {
        return res.status(409).json({ error: 'Agenda atualizada em outro celular. Recarregando...' });
      }
      const next = change(current.state, action);
      await ghSaveAgenda(token, next, current.sha, role);
      return res.status(200).json({ role, state: next });
    }
    return res.status(200).json({ role, state: current.state });
  } catch (err) {
    return res.status(400).json({ error: err?.message || 'Não foi possível processar a solicitação.' });
  }
};
