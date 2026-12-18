const rotina = (() => {
  const dia = 86400000;
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const time = s => Date.parse(s + 'T00:00:00Z');
  const add = (s, n) => iso(time(s) + n * dia);
  const dow = s => new Date(time(s)).getUTCDay();
  const valid = s =>
    typeof s === 'string' &&
    /^(19|20|21)\d\d-\d\d-\d\d$/.test(s) &&
    Number.isFinite(time(s)) &&
    iso(time(s)) === s;
  const locked = s => [5, 6, 0].includes(dow(s));
  const other = w => (w === 'P' ? 'M' : 'P');

  function base(c, s) {
    const n = (time(s) - time(c.anchor)) / dia;
    const week = Math.floor(n / 7);
    const offset = n - 7 * week;
    const weekend = week % 2 === 0 ? 'P' : 'M';
    if (offset < 3) return weekend;
    const monday = c.same ? weekend : other(weekend);
    return offset < 5 ? monday : other(monday);
  }

  const who = (c, s) => (locked(s) ? base(c, s) : c.edits?.[s]?.w || base(c, s));

  const initial = () => ({
    anchor: '2026-12-25',
    same: false,
    edits: {},
    version: 0
  });

  function sanitizeText(v, max) {
    return typeof v === 'string' ? v.trim().slice(0, max) : '';
  }

  function change(c, action) {
    if (!action || typeof action !== 'object') throw Error('Ação inválida.');

    if (action.type === 'batch') {
      const { dates, target } = action;
      if (!Array.isArray(dates) || !dates.length || dates.length > 250 || !['P', 'M', 'base'].includes(target)) {
        throw Error('Selecione de 1 a 250 datas.');
      }
      let next = c;
      for (const d of dates) {
        if (!valid(d) || locked(d)) throw Error('Este final de semana está protegido.');
        next = change(next, {
          type: 'edit',
          s: d,
          w: target === 'base' ? base(c, d) : target,
          n: c.edits?.[d]?.n || ''
        });
      }
      return { ...next, version: (c.version || 0) + 1 };
    }

    if (action.type === 'restore_snapshot') {
      const snap = action.edits;
      if (!snap || typeof snap !== 'object' || Array.isArray(snap)) throw Error('Snapshot inválido.');
      const edits = {};
      for (const [s, v] of Object.entries(snap)) {
        if (!valid(s) || locked(s)) throw Error('Este final de semana está protegido.');
        if (!v || !['P', 'M'].includes(v.w)) throw Error('Dados inválidos.');
        edits[s] = { w: v.w, n: sanitizeText(v.n || '', 180) };
      }
      return { ...c, edits, version: (c.version || 0) + 1 };
    }

    if (action.type === 'special') {
      const { s, label, kind, remove } = action;
      if (!valid(s)) throw Error('Data inválida.');
      const specials = { ...(c.specials || {}) };
      if (remove) {
        delete specials[s];
      } else {
        const clean = sanitizeText(label, 60);
        if (!clean) throw Error('Informe o nome da data especial.');
        specials[s] = {
          label: clean,
          kind: ['feriado', 'ferias', 'especial'].includes(kind) ? kind : 'especial'
        };
      }
      return { ...c, specials, version: (c.version || 0) + 1 };
    }

    if (action.type === 'profiles') {
      const p = action.profiles || {};
      const profiles = {
        pai: sanitizeText(p.pai || 'Pai', 24) || 'Pai',
        mae: sanitizeText(p.mae || 'Mãe', 24) || 'Mãe',
        filho1: sanitizeText(p.filho1 || 'Murilo', 24) || 'Murilo',
        filho2: sanitizeText(p.filho2 || 'Lara', 24) || 'Lara'
      };
      return { ...c, profiles, version: (c.version || 0) + 1 };
    }

    if (action.type === 'request_edit') {
      const { s, w, n } = action;
      if (!valid(s) || locked(s)) throw Error('Este final de semana está protegido.');
      if (!['P', 'M'].includes(w) || typeof (n ?? '') !== 'string') throw Error('Revise os dados.');
      const requests = Array.isArray(c.requests) ? [...c.requests] : [];
      requests.push({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        s,
        w,
        n: sanitizeText(n || '', 180),
        status: 'pending',
        createdAt: new Date().toISOString()
      });
      return { ...c, requests: requests.slice(-50), version: (c.version || 0) + 1 };
    }

    if (action.type === 'resolve_request') {
      const { id, decision } = action;
      const requests = Array.isArray(c.requests) ? [...c.requests] : [];
      const idx = requests.findIndex(r => r.id === id);
      if (idx === -1) throw Error('Solicitação não encontrada.');
      const reqItem = requests[idx];
      if (reqItem.status !== 'pending') throw Error('Solicitação já respondida.');
      let next = c;
      if (decision === 'approve') {
        if (locked(reqItem.s)) throw Error('Este final de semana está protegido.');
        next = change(c, { type: 'edit', s: reqItem.s, w: reqItem.w, n: reqItem.n || '' });
      }
      requests[idx] = { ...reqItem, status: decision === 'approve' ? 'approved' : 'rejected' };
      return { ...next, requests, version: (c.version || 0) + 1 };
    }

    const { s, w, n, type } = action;
    if (!valid(s) || locked(s) || type !== 'edit') {
      throw Error('Este final de semana está protegido.');
    }
    if (!['P', 'M'].includes(w) || typeof n !== 'string' || n.length > 180) {
      throw Error('Revise os dados.');
    }
    const edits = { ...(c.edits || {}) };
    if (w === base(c, s) && !n.trim()) {
      delete edits[s];
    } else {
      edits[s] = { w, n: n.trim() };
    }
    return { ...c, edits, version: (c.version || 0) + 1 };
  }

  return { initial, iso, time, add, dow, valid, locked, other, base, who, change };
})();

if (typeof module !== 'undefined') module.exports = rotina;
