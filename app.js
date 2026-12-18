(() => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const { iso, time, add, dow, valid, locked, base, who, change } = rotina;
  const local = location.protocol === 'file:';
  const isLocalHost = local || ['127.0.0.1', 'localhost'].includes(location.hostname);
  const isStaticSite = location.hostname.endsWith('.github.io');
  const STATIC_HASHES = {
    pai: '38f4b5f9aaa75a433f177e265173569d5958597896940bfdc785574164f3dcde',
    mae: '222e292d98107dd39a25e265173569d5958597896940bfdc785574164f3dcde'
  };

  async function sha256(str) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  const DATA_KEY = 'dois-lares-v2';
  const PREFS_KEY = 'dois-lares-prefs-v3';
  const GH_TOKEN_KEY = 'dois-lares-gh-token';
  const GH_REPO = 'evertongeigerdesigner-ctrl/dois-lares-dados';
  const AudioFX = window.DoisLaresAudio;

  const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const fmt = (s, opts) => new Date(time(s)).toLocaleDateString('pt-BR', { timeZone: 'UTC', ...opts });
  const shortDate = s => fmt(s, { day: '2-digit', month: '2-digit' });
  const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');

  let state = null;
  let role = 'pai';
  let code = '';
  let ghToken = localStorage.getItem(GH_TOKEN_KEY) || '';
  let ghSha = null;
  let activeTab = 'home';
  let calView = 'month';
  let viewMonth = today().slice(0, 7) + '-01';
  let viewWeekStart = getMonday(today());
  let homeWeekStart = getMonday(today());
  let viewYear = Number(today().slice(0, 4));
  let picking = false;
  const picked = new Set();
  let selectedDate = null;
  let undoStack = [];
  let historyLog = [];

  const defaultPrefs = {
    theme: 'auto',
    sound: true,
    haptics: true,
    anim: true,
    notif: false,
    notifTime: '08:00',
    notifLead: '0'
  };
  let prefs = { ...defaultPrefs, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') };

  function savePrefs() {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    applyPrefs();
  }

  function getAutoTheme() {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return 'manha';
    if (h >= 12 && h < 18) return 'tarde';
    return 'noite';
  }

  function applyPrefs() {
    const theme = prefs.theme === 'auto' ? getAutoTheme() : prefs.theme;
    $('#appShell').setAttribute('data-theme', theme);
    document.body.classList.toggle('reduce-motion', !prefs.anim);
    AudioFX.setEnabled(prefs.sound);
    AudioFX.setHaptics(prefs.haptics);
    $('#themeSelect').value = prefs.theme;
    $('#toggleSound').checked = prefs.sound;
    $('#toggleHaptics').checked = prefs.haptics;
    $('#toggleAnim').checked = prefs.anim;
    $('#toggleNotif').checked = prefs.notif;
    $('#notifTime').value = prefs.notifTime;
    $('#notifLead').value = prefs.notifLead;
  }

  function getMonday(s) {
    const d = dow(s);
    const diff = d === 0 ? -6 : 1 - d;
    return add(s, diff);
  }

  function getProfiles() {
    const p = state?.profiles || {};
    return {
      pai: p.pai || 'Pai',
      mae: p.mae || 'Mãe',
      filho1: p.filho1 || 'Murilo',
      filho2: p.filho2 || 'Lara'
    };
  }

  function pName(w) {
    const pr = getProfiles();
    return w === 'P' ? pr.pai : pr.mae;
  }

  // Custom 3D Toast Alerts (never browser alert)
  function showToast(msg, { icon = 'assets/logotipo/heart-3d.svg', undoFn = null, duration = 4200 } = {}) {
    const box = $('#toastContainer');
    const card = document.createElement('div');
    card.className = 'toast-card';
    card.innerHTML = `<img src="${icon}" alt=""><div class="toast-msg">${msg}</div>`;
    if (undoFn) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-undo';
      btn.textContent = 'Desfazer';
      btn.onclick = () => {
        undoFn();
        card.remove();
      };
      card.append(btn);
    }
    box.append(card);
    setTimeout(() => {
      card.classList.add('out');
      setTimeout(() => card.remove(), 260);
    }, duration);
  }

  function customConfirm(title, msg) {
    return new Promise(resolve => {
      $('#confirmTitle').textContent = title;
      $('#confirmMsg').textContent = msg;
      $('#confirmModal').hidden = false;
      const done = val => {
        $('#confirmModal').hidden = true;
        $('#confirmYes').onclick = null;
        $('#confirmNo').onclick = null;
        resolve(val);
      };
      $('#confirmYes').onclick = () => { AudioFX.tap(); done(true); };
      $('#confirmNo').onclick = () => { AudioFX.tap(); done(false); };
    });
  }

  function spawnHearts(el, count = 5) {
    if (!prefs.anim) return;
    const rect = (el || $('#charactersStage')).getBoundingClientRect();
    for (let i = 0; i < count; i++) {
      const img = document.createElement('img');
      img.src = 'assets/logotipo/heart-3d.svg';
      img.className = 'floating-heart';
      img.style.left = (rect.left + rect.width * (0.25 + Math.random() * 0.5)) + 'px';
      img.style.top = (rect.top + rect.height * 0.35 + (Math.random() * 18 - 9)) + 'px';
      img.style.animationDelay = (i * 0.08) + 's';
      document.body.append(img);
      setTimeout(() => img.remove(), 1200);
    }
  }

  // GitHub Sync API (repositório privado dois-lares-dados)
  function b64DecodeUtf8(str) {
    const clean = str.replace(/\s+/g, '');
    const bin = atob(clean);
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }
  function b64EncodeUtf8(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach(b => { bin += String.fromCharCode(b); });
    return btoa(bin);
  }

  async function ghFetchState() {
    if (!ghToken) return null;
    const r = await fetch(`https://api.github.com/repos/${GH_REPO}/contents/agenda.json?t=${Date.now()}`, {
      headers: {
        Authorization: 'Bearer ' + ghToken,
        Accept: 'application/vnd.github+json'
      },
      cache: 'no-store'
    });
    if (!r.ok) {
      if (r.status === 401 || r.status === 403) throw Error('Token GitHub inválido ou sem permissão.');
      throw Error('Não foi possível sincronizar com o GitHub.');
    }
    const data = await r.json();
    ghSha = data.sha;
    const parsed = JSON.parse(b64DecodeUtf8(data.content));
    localStorage.setItem(DATA_KEY, JSON.stringify(parsed));
    return parsed;
  }

  async function ghPushState(next, expectedVersion) {
    const latest = await ghFetchState();
    if ((latest?.version || 0) !== expectedVersion) {
      state = latest;
      renderAll();
      throw Error('Outro celular acabou de atualizar a agenda. Os dados foram recarregados.');
    }
    const r = await fetch(`https://api.github.com/repos/${GH_REPO}/contents/agenda.json`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ' + ghToken,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        message: `Atualização (${role}) v${next.version}`,
        content: b64EncodeUtf8(JSON.stringify(next)),
        sha: ghSha
      })
    });
    if (!r.ok) throw Error('Conflito ou falha ao salvar no GitHub. Tente novamente.');
    const res = await r.json();
    ghSha = res.content?.sha || ghSha;
    localStorage.setItem(DATA_KEY, JSON.stringify(next));
    return next;
  }

  // API & Persistence
  async function request(action) {
    const r = await fetch('/api', {
      method: action ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + code, 'Content-Type': 'application/json' },
      body: action ? JSON.stringify(action) : undefined
    });
    const x = await r.json();
    if (!r.ok) throw Error(x.error || 'Erro ao acessar a agenda.');
    return x;
  }

  async function saveAction(action, { recordUndo = true, toastText = 'Alterações salvas com sucesso!' } = {}) {
    const prevEdits = JSON.parse(JSON.stringify(state?.edits || {}));
    action.version = state?.version || 0;

    if (ghToken && (isStaticSite || local || !code)) {
      const next = change(state, action);
      state = await ghPushState(next, action.version);
    } else if (local || isStaticSite || !code) {
      const last = JSON.parse(localStorage.getItem(DATA_KEY) || 'null');
      if ((last?.version || 0) !== action.version) {
        throw Error('Recarregue antes de editar. Outra janela atualizou a agenda.');
      }
      const next = change(state, action);
      localStorage.setItem(DATA_KEY, JSON.stringify(next));
      state = next;
    } else {
      state = (await request(action)).state;
    }

    if (recordUndo && ['edit', 'batch', 'resolve_request'].includes(action.type)) {
      undoStack.push(prevEdits);
      if (undoStack.length > 15) undoStack.shift();
      historyLog.unshift({ at: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), text: toastText });
      historyLog = historyLog.slice(0, 20);
    }

    AudioFX.save();
    celebrateCharacters();
    renderAll();

    showToast(toastText, {
      undoFn: recordUndo && undoStack.length ? () => performUndo() : null
    });
  }

  async function performUndo() {
    if (!undoStack.length) return;
    const prevEdits = undoStack.pop();
    try {
      await saveAction({ type: 'restore_snapshot', edits: prevEdits }, {
        recordUndo: false,
        toastText: 'Alteração desfeita!'
      });
    } catch (err) {
      showToast(err.message);
    }
  }

  // Characters Interaction
  function celebrateCharacters() {
    const m = $('#charMurilo');
    const l = $('#charLara');
    m.classList.remove('celebrate');
    l.classList.remove('celebrate');
    void m.offsetWidth;
    m.classList.add('celebrate');
    l.classList.add('celebrate');
    spawnHearts($('#charactersStage'), 6);
    setTimeout(() => { m.classList.remove('celebrate'); l.classList.remove('celebrate'); }, 850);
  }

  function setupCharacters() {
    const pr = () => getProfiles();
    const muriloLines = () => [
      `Oi! Hoje estamos com ${who(state, today()) === 'P' ? 'o ' + pr().pai : 'a ' + pr().mae}!`,
      'Mochila pronta para a escola!',
      'Adoramos estar juntos!'
    ];
    const laraLines = () => [
      `Eba! ${pr().filho2} e ${pr().filho1} juntos!`,
      'Um abraço bem apertado!',
      'Vamos ver o calendário?'
    ];

    function tapChar(box, bubble, linesFn) {
      AudioFX.character();
      box.classList.remove('tapped');
      void box.offsetWidth;
      box.classList.add('tapped');
      const lines = linesFn();
      bubble.textContent = lines[Math.floor(Math.random() * lines.length)];
      bubble.classList.add('show');
      spawnHearts(box, 3);
      setTimeout(() => bubble.classList.remove('show'), 2200);
      setTimeout(() => box.classList.remove('tapped'), 700);
    }

    $('#charMurilo').onclick = () => state && tapChar($('#charMurilo'), $('#bubbleMurilo'), muriloLines);
    $('#charLara').onclick = () => state && tapChar($('#charLara'), $('#bubbleLara'), laraLines);
  }

  // Tab Navigation
  function switchTab(tab) {
    if (activeTab === tab) return;
    AudioFX.tap();
    activeTab = tab;
    $$('.tab-screen').forEach(el => el.classList.toggle('active', el.id === 'tab-' + tab));
    $$('.nav-item').forEach((btn, idx) => {
      const isAct = btn.dataset.tab === tab;
      btn.classList.toggle('active', isAct);
      if (isAct) {
        $('#navIndicator').style.transform = `translateX(${idx * 100}%)`;
      }
    });
    renderAll();
  }

  // Next Exchange Finder
  function findNextExchange(fromDate) {
    const cur = who(state, fromDate);
    for (let i = 1; i <= 45; i++) {
      const d = add(fromDate, i);
      const w = who(state, d);
      if (w !== cur) return { date: d, to: w };
    }
    return null;
  }

  function schoolText(s) {
    const w = who(state, s);
    const prevW = who(state, add(s, -1));
    if ([0, 6].includes(dow(s))) {
      return `Fim de semana juntos · ${pName(w)}`;
    }
    if (prevW === w) {
      return `${pName(w)} leva e busca na escola`;
    }
    return `${pName(prevW)} leva • ${pName(w)} busca`;
  }

  // Render Home Screen
  function renderHome() {
    const now = today();
    const w = who(state, now);
    const pr = getProfiles();
    $('#brandSub').textContent = `${pr.filho1} e ${pr.filho2}`;

    $('#heroDate').textContent = cap(fmt(now, { weekday: 'long', day: 'numeric', month: 'long' }));
    const statusEl = $('#heroStatus');
    statusEl.textContent = w === 'P' ? `Hoje com o ${pr.pai.toLowerCase()}` : `Hoje com a ${pr.mae.toLowerCase()}`;
    statusEl.className = 'hero-status ' + (w === 'M' ? 'mae' : '');
    $('#heroSchool').textContent = schoolText(now);

    const grid = $('#weekGrid');
    grid.innerHTML = '';
    const letters = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
    for (let i = 0; i < 7; i++) {
      const d = add(homeWeekStart, i);
      const dw = who(state, d);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `week-day-btn ${dw}${d === now ? ' is-today' : ''}`;
      btn.innerHTML = `<span class="wd-name">${letters[dow(d)]}</span><strong class="wd-num">${Number(d.slice(-2))}</strong><i class="wd-dot"></i>`;
      btn.onclick = () => { AudioFX.select(); openDaySheet(d); };
      grid.append(btn);
    }

    const weekEnd = add(homeWeekStart, 6);
    $('#weekStripLabel').textContent = homeWeekStart === getMonday(now)
      ? 'Esta semana'
      : `${shortDate(homeWeekStart)} – ${shortDate(weekEnd)}`;

    const next = findNextExchange(now);
    if (next) {
      $('#nextExchangeText').textContent = `${cap(fmt(next.date, { weekday: 'long' }))}, ${shortDate(next.date)} • ${pName(next.to)}`;
      $('#nextExchangeCard').onclick = () => { AudioFX.tap(); openDaySheet(next.date); };
    }

    $('#homeMarkBtn').textContent = '+ Marcar datas';
  }

  // Render Calendar Screen
  function renderCalendar(slideDir = '') {
    const pr = getProfiles();
    $$('.lbl-pai').forEach(el => { el.textContent = pr.pai; });
    $$('.lbl-mae').forEach(el => { el.textContent = pr.mae; });
    $('#undoBtn').hidden = !undoStack.length;
    $('#pickToggleBtn').hidden = calView === 'year' || calView === 'stats';
    $('#pickToggleBtn').textContent = picking ? 'Concluir' : '+ Selecionar';
    $('#batchBar').hidden = !picking;
    $('#batchCount').textContent = `${picked.size} dia(s) selecionado(s)`;

    $('#calPeriodWrap').hidden = calView === 'year' || calView === 'stats';
    $('#calYearWrap').hidden = calView !== 'year';
    $('#calStatsWrap').hidden = calView !== 'stats';

    if (calView === 'month' || calView === 'week') {
      const grid = $('#calGrid');
      grid.className = 'cal-grid' + (slideDir ? ' ' + slideDir : '');
      grid.innerHTML = '';

      let dates = [];
      if (calView === 'month') {
        $('#calMonthTitle').textContent = cap(fmt(viewMonth, { month: 'long', year: 'numeric' }));
        const blanks = dow(viewMonth);
        for (let i = 0; i < blanks; i++) grid.append(document.createElement('div'));
        for (let s = viewMonth; s.slice(0, 7) === viewMonth.slice(0, 7); s = add(s, 1)) dates.push(s);
      } else {
        const sun = add(viewWeekStart, -1);
        $('#calMonthTitle').textContent = `Semana ${shortDate(sun)} – ${shortDate(add(sun, 6))}`;
        for (let i = 0; i < 7; i++) dates.push(add(sun, i));
      }

      const now = today();
      for (const s of dates) {
        const w = who(state, s);
        const isLock = locked(s);
        const spec = state.specials?.[s];
        const hasEdit = !!state.edits?.[s];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `cal-day ${w}${s === now ? ' is-today' : ''}${spec ? ' is-special' : ''}${picked.has(s) ? ' is-picked' : ''}`;
        btn.innerHTML = `
          <span class="cal-day-num">${Number(s.slice(-2))}</span>
          <span class="cal-day-meta">
            ${isLock ? '<img class="cal-lock" src="assets/icones/lock-3d.svg" alt="Protegido">' : (hasEdit ? '✎' : '')}
            ${spec ? '★' : ''}
          </span>`;
        btn.onclick = () => {
          if (picking) {
            if (isLock) {
              AudioFX.locked();
              btn.classList.remove('wobble');
              void btn.offsetWidth;
              btn.classList.add('wobble');
              showToast('Este final de semana está protegido.', { icon: 'assets/icones/lock-3d.svg' });
              return;
            }
            AudioFX.select();
            if (picked.has(s)) picked.delete(s);
            else if (picked.size < 250) picked.add(s);
            else showToast('Máximo de 250 datas por seleção.');
            renderCalendar();
          } else {
            if (isLock) {
              AudioFX.locked();
              btn.classList.remove('wobble');
              void btn.offsetWidth;
              btn.classList.add('wobble');
            } else {
              AudioFX.select();
            }
            openDaySheet(s);
          }
        };
        grid.append(btn);
      }
    } else if (calView === 'year') {
      $('#calYearTitle').textContent = String(viewYear);
      const ag = $('#annualGrid');
      ag.innerHTML = '';
      for (let m = 0; m < 12; m++) {
        const first = `${viewYear}-${String(m + 1).padStart(2, '0')}-01`;
        const card = document.createElement('div');
        card.className = 'annual-month-card';
        const mTitle = cap(fmt(first, { month: 'long' }));
        let dots = '';
        for (let s = first; s.slice(0, 7) === first.slice(0, 7); s = add(s, 1)) {
          const w = who(state, s);
          const sp = state.specials?.[s] ? ' S' : '';
          dots += `<span class="${w}${sp}"></span>`;
        }
        card.innerHTML = `<h4>${mTitle}</h4><div class="annual-mini-dots">${dots}</div>`;
        card.onclick = () => {
          AudioFX.tap();
          viewMonth = first;
          setCalView('month');
        };
        ag.append(card);
      }
    } else if (calView === 'stats') {
      let mp = 0, mm = 0;
      for (let s = viewMonth; s.slice(0, 7) === viewMonth.slice(0, 7); s = add(s, 1)) {
        if (who(state, s) === 'P') mp++; else mm++;
      }
      const mt = mp + mm || 1;
      $('#statMonthP').textContent = `${mp} noites`;
      $('#statMonthM').textContent = `${mm} noites`;
      const pctMP = Math.round((mp / mt) * 100);
      $('#statMonthPct').textContent = `${pctMP}% ${pr.pai} / ${100 - pctMP}% ${pr.mae}`;
      $('#barMonthP').style.width = `${pctMP}%`;
      $('#barMonthM').style.width = `${100 - pctMP}%`;

      let yp = 0, ym = 0;
      const yr = viewMonth.slice(0, 4);
      for (let s = `${yr}-01-01`; s.startsWith(yr); s = add(s, 1)) {
        if (who(state, s) === 'P') yp++; else ym++;
      }
      const yt = yp + ym || 1;
      const pctYP = Math.round((yp / yt) * 100);
      $('#statYearPct').textContent = `${pctYP}% ${pr.pai} / ${100 - pctYP}% ${pr.mae}`;
      $('#barYearP').style.width = `${pctYP}%`;
      $('#barYearM').style.width = `${100 - pctYP}%`;

      const wkList = $('#upcomingWeekendsList');
      wkList.innerHTML = '';
      let cur = today();
      let found = 0;
      for (let i = 0; i < 45 && found < 4; i++) {
        const d = add(cur, i);
        if (dow(d) === 5) {
          found++;
          const w = who(state, d);
          const row = document.createElement('div');
          row.className = 'list-row';
          row.innerHTML = `<span>🔒 ${shortDate(d)} a ${shortDate(add(d, 2))}</span><strong style="color:${w === 'P' ? 'var(--blue)' : 'var(--purple)'}">${pName(w)}</strong>`;
          wkList.append(row);
        }
      }

      const hl = $('#historyList');
      hl.innerHTML = '';
      const specs = Object.entries(state.specials || {}).slice(0, 6);
      specs.forEach(([d, sp]) => {
        const row = document.createElement('div');
        row.className = 'list-row';
        row.innerHTML = `<span>★ ${shortDate(d)} · ${sp.label}</span><small>${sp.kind}</small>`;
        hl.append(row);
      });
      historyLog.slice(0, 5).forEach(h => {
        const row = document.createElement('div');
        row.className = 'list-row';
        row.innerHTML = `<span>${h.text}</span><small>${h.at}</small>`;
        hl.append(row);
      });
      if (!hl.children.length) hl.innerHTML = '<small style="color:var(--ink-soft)">Nenhuma alteração recente nesta sessão.</small>';
    }
  }

  function setCalView(v) {
    calView = v;
    $$('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.calview === v));
    renderCalendar();
  }

  // Day Detail Bottom Sheet
  function openDaySheet(s) {
    selectedDate = s;
    const isLock = locked(s);
    const w = who(state, s);
    const prevW = who(state, add(s, -1));
    const spec = state.specials?.[s];
    const note = state.edits?.[s]?.n || '';

    $('#sheetTitle').textContent = cap(fmt(s, { weekday: 'short', day: 'numeric', month: 'long' }));
    let info = '';
    if ([0, 6].includes(dow(s))) {
      info = `Dia e noite com ${pName(w)}.`;
    } else {
      info = `Leva à escola: ${pName(prevW)}\nBusca na escola: ${pName(w)}\nPernoite: ${pName(w)}`;
    }
    if (isLock) info += `\n🔒 Este final de semana está protegido.`;
    if (spec) info += `\n★ ${spec.label} (${spec.kind})`;
    $('#sheetInfoBox').innerText = info;

    $('#sheetWho').innerHTML = `<option value="P">${pName('P')}</option><option value="M">${pName('M')}</option>`;
    $('#sheetWho').value = w;
    $('#sheetNote').value = note;

    if (isLock) {
      $('#sheetForm').hidden = true;
      $('#sheetNoteReadonly').hidden = !note;
      $('#sheetNoteReadonly').textContent = note ? `Observação: ${note}` : '';
      showToast('Este final de semana está protegido.', { icon: 'assets/icones/lock-3d.svg' });
    } else {
      $('#sheetForm').hidden = false;
      $('#sheetSaveBtn').textContent = 'Salvar';
      $('#sheetResetBtn').hidden = false;
      $('#sheetNoteReadonly').hidden = true;
    }

    $('#specialBox').hidden = false;
    $('#specialLabel').value = spec?.label || '';
    $('#specialKind').value = spec?.kind || 'feriado';
    $('#daySheet').hidden = false;
  }

  // Render Settings
  function renderSettings() {
    const pr = getProfiles();
    $('#namePai').value = pr.pai;
    $('#nameMae').value = pr.mae;
    $('#nameFilho1').value = pr.filho1;
    $('#nameFilho2').value = pr.filho2;
    $('#logoutBtn').hidden = local;

    const pending = (state.requests || []).filter(r => r.status === 'pending');
    $('#requestsBox').hidden = role !== 'pai' || !pending.length;
    const rl = $('#requestsList');
    rl.innerHTML = '';
    pending.forEach(r => {
      const box = document.createElement('div');
      box.className = 'list-row';
      box.innerHTML = `<span><strong>${shortDate(r.s)}</strong> → ${pName(r.w)} ${r.n ? '(' + r.n + ')' : ''}</span>`;
      const btns = document.createElement('div');
      btns.style.display = 'flex';
      btns.style.gap = '6px';
      const ok = document.createElement('button');
      ok.type = 'button'; ok.className = 'pill-sm'; ok.textContent = 'Aprovar';
      ok.onclick = () => saveAction({ type: 'resolve_request', id: r.id, decision: 'approve' }, { toastText: 'Solicitação aprovada!' });
      const no = document.createElement('button');
      no.type = 'button'; no.className = 'pill-sm'; no.textContent = 'Recusar';
      no.onclick = () => saveAction({ type: 'resolve_request', id: r.id, decision: 'reject' }, { recordUndo: false, toastText: 'Solicitação recusada.' });
      btns.append(ok, no);
      box.append(btns);
      rl.append(box);
    });
  }

  function renderAll() {
    if (!state) return;
    if ($('#serverStatusText')) {
      $('#serverStatusText').textContent = !code
        ? 'Modo local ativo neste navegador.'
        : role === 'pai'
          ? `Conectado como ${getProfiles().pai} (edição).`
          : `Conectado como ${getProfiles().mae} (edição).`;
    }
    if ($('#ghSyncStatus')) {
      $('#ghSyncStatus').textContent = ghToken
        ? 'Sincronização automática ativa com o repositório privado no GitHub.'
        : 'Cole o token do repositório privado para sincronizar entre os dois celulares.';
      $('#ghDisconnectBtn').hidden = !ghToken;
      $('#ghTokenInput').hidden = !!ghToken;
      $('#ghConnectBtn').textContent = ghToken ? 'Sincronizar agora' : 'Conectar e sincronizar';
    }
    if ($('#openLoginBtn')) $('#openLoginBtn').hidden = local || !!code;
    renderHome();
    renderCalendar();
    renderSettings();
  }

  // Notifications
  function checkContextualAlerts() {
    const now = today();
    const tomorrow = add(now, 1);
    const wNow = who(state, now);
    const wTom = who(state, tomorrow);
    const pr = getProfiles();
    if (wNow !== wTom) {
      showToast(`Amanhã é dia de troca (${pName(wTom)}).`);
    } else if (dow(now) === 4) {
      showToast(`Seu final de semana está chegando! (${pName(who(state, tomorrow))})`);
    } else {
      showToast(`Hoje é dia de buscar ${pr.filho1} e ${pr.filho2} (${pName(wNow)}).`);
    }
  }

  function sendNativeNotification(title, body) {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body, icon: '/assets/logotipo/icon-192.svg' });
    }
  }

  // Event Bindings
  function bindEvents() {
    $$('.nav-item').forEach(btn => {
      btn.onclick = () => switchTab(btn.dataset.tab);
    });

    $('#weekPrev').onclick = () => { AudioFX.tap(); homeWeekStart = add(homeWeekStart, -7); renderHome(); };
    $('#weekNext').onclick = () => { AudioFX.tap(); homeWeekStart = add(homeWeekStart, 7); renderHome(); };

    // Touch swipe on week strip
    let touchX = 0;
    $('#weekStripWrap').addEventListener('touchstart', e => { touchX = e.touches[0].clientX; }, { passive: true });
    $('#weekStripWrap').addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - touchX;
      if (Math.abs(dx) > 45) {
        homeWeekStart = add(homeWeekStart, dx < 0 ? 7 : -7);
        renderHome();
      }
    });

    // Touch swipe on calendar grid
    let calTouchX = 0;
    $('#calGrid').addEventListener('touchstart', e => { calTouchX = e.touches[0].clientX; }, { passive: true });
    $('#calGrid').addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - calTouchX;
      if (Math.abs(dx) > 50) {
        dx < 0 ? $('#calNextBtn').click() : $('#calPrevBtn').click();
      }
    });

    $('#homeMarkBtn').onclick = () => {
      AudioFX.tap();
      picking = true;
      switchTab('calendar');
      setCalView('month');
    };

    $$('.seg-btn').forEach(b => { b.onclick = () => { AudioFX.tap(); setCalView(b.dataset.calview); }; });

    $('#calPrevBtn').onclick = () => {
      AudioFX.tap();
      if (calView === 'week') viewWeekStart = add(viewWeekStart, -7);
      else viewMonth = add(viewMonth, -1).slice(0, 7) + '-01';
      renderCalendar('slide-right');
    };
    $('#calNextBtn').onclick = () => {
      AudioFX.tap();
      if (calView === 'week') viewWeekStart = add(viewWeekStart, 7);
      else viewMonth = add(viewMonth, 31).slice(0, 7) + '-01';
      renderCalendar('slide-left');
    };
    $('#calTodayBtn').onclick = () => {
      AudioFX.tap();
      viewMonth = today().slice(0, 7) + '-01';
      viewWeekStart = getMonday(today());
      renderCalendar();
    };
    $('#yearPrevBtn').onclick = () => { AudioFX.tap(); viewYear--; renderCalendar(); };
    $('#yearNextBtn').onclick = () => { AudioFX.tap(); viewYear++; renderCalendar(); };

    $('#pickToggleBtn').onclick = () => {
      AudioFX.tap();
      picking = !picking;
      if (!picking) picked.clear();
      renderCalendar();
    };
    $('#batchCancel').onclick = () => { AudioFX.tap(); picking = false; picked.clear(); renderCalendar(); };
    $('#undoBtn').onclick = () => performUndo();

    async function applyBatch(target) {
      if (!picked.size) return;
      const dates = [...picked];
      try {
        await saveAction({ type: 'batch', dates, target }, { toastText: `Agenda atualizada! (${dates.length} dias)` });
        picking = false;
        picked.clear();
        renderCalendar();
      } catch (err) {
        AudioFX.locked();
        showToast(err.message, { icon: 'assets/icones/lock-3d.svg' });
      }
    }
    $('#batchPai').onclick = () => applyBatch('P');
    $('#batchMae').onclick = () => applyBatch('M');
    $('#batchBase').onclick = () => applyBatch('base');

    $('#sheetClose').onclick = () => { AudioFX.tap(); $('#daySheet').hidden = true; };
    $('#daySheet').onclick = e => { if (e.target === $('#daySheet')) $('#daySheet').hidden = true; };

    $('#sheetForm').onsubmit = async e => {
      e.preventDefault();
      try {
        const payload = { type: 'edit', s: selectedDate, w: $('#sheetWho').value, n: $('#sheetNote').value };
        await saveAction(payload, {
          recordUndo: true,
          toastText: 'Alterações salvas com sucesso!'
        });
        $('#daySheet').hidden = true;
      } catch (err) {
        AudioFX.locked();
        showToast(err.message, { icon: 'assets/icones/lock-3d.svg' });
      }
    };

    $('#sheetResetBtn').onclick = async () => {
      const ok = await customConfirm('Restaurar rotina', 'Voltar esta data para a escala original e limpar a observação?');
      if (!ok) return;
      try {
        await saveAction({ type: 'edit', s: selectedDate, w: base(state, selectedDate), n: '' }, {
          toastText: 'Data restaurada à rotina original!'
        });
        $('#daySheet').hidden = true;
      } catch (err) {
        showToast(err.message);
      }
    };

    $('#specialSaveBtn').onclick = async () => {
      try {
        await saveAction({
          type: 'special',
          s: selectedDate,
          label: $('#specialLabel').value,
          kind: $('#specialKind').value
        }, { recordUndo: false, toastText: 'Data especial salva!' });
        $('#daySheet').hidden = true;
      } catch (err) {
        showToast(err.message);
      }
    };

    $('#specialDelBtn').onclick = async () => {
      await saveAction({ type: 'special', s: selectedDate, remove: true }, {
        recordUndo: false,
        toastText: 'Data especial removida.'
      });
      $('#daySheet').hidden = true;
    };

    if ($('#bellBtn')) $('#bellBtn').onclick = () => { AudioFX.alert(); checkContextualAlerts(); };
    if ($('#openLoginBtn')) {
      $('#openLoginBtn').onclick = () => {
        AudioFX.tap();
        $('#appBody').hidden = true;
        $('#loginView').hidden = false;
      };
    }

    // Settings
    $('#saveProfilesBtn').onclick = async () => {
      try {
        await saveAction({
          type: 'profiles',
          profiles: {
            pai: $('#namePai').value,
            mae: $('#nameMae').value,
            filho1: $('#nameFilho1').value,
            filho2: $('#nameFilho2').value
          }
        }, { recordUndo: false, toastText: 'Perfis atualizados!' });
      } catch (err) {
        showToast(err.message);
      }
    };

    $('#themeSelect').onchange = e => { prefs.theme = e.target.value; savePrefs(); };
    $('#toggleSound').onchange = e => { prefs.sound = e.target.checked; savePrefs(); };
    $('#toggleHaptics').onchange = e => { prefs.haptics = e.target.checked; savePrefs(); };
    $('#toggleAnim').onchange = e => { prefs.anim = e.target.checked; savePrefs(); };
    $('#toggleNotif').onchange = async e => {
      prefs.notif = e.target.checked;
      if (prefs.notif && 'Notification' in window && Notification.permission === 'default') {
        await Notification.requestPermission();
      }
      savePrefs();
    };
    $('#notifTime').onchange = e => { prefs.notifTime = e.target.value; savePrefs(); };
    $('#notifLead').onchange = e => { prefs.notifLead = e.target.value; savePrefs(); };
    $('#testNotifBtn').onclick = () => {
      AudioFX.alert();
      checkContextualAlerts();
      sendNativeNotification('Dois Lares • Lembrete', `Hoje é dia de buscar ${getProfiles().filho1} e ${getProfiles().filho2}.`);
    };

    $('#printPdfBtn').onclick = () => { AudioFX.tap(); window.print(); };
    $('#shareBtn').onclick = async () => {
      AudioFX.tap();
      const text = `Dois Lares (${getProfiles().filho1} e ${getProfiles().filho2}): Hoje com ${pName(who(state, today()))}.`;
      if (navigator.share) {
        try { await navigator.share({ title: 'Dois Lares', text }); } catch {}
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(text);
        showToast('Resumo copiado para compartilhar!');
      }
    };

    $('#backupBtn').onclick = () => {
      AudioFX.tap();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }));
      a.download = 'DoisLares-Agenda-' + today() + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      showToast('Cópia de segurança baixada!');
    };

    $('#restoreBtn').onclick = () => { AudioFX.tap(); $('#restoreFile').click(); };
    $('#restoreFile').onchange = async e => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      try {
        const x = JSON.parse(await f.text());
        if (x.anchor !== state.anchor || x.same !== state.same || !x.edits || typeof x.edits !== 'object') throw Error();
        const ok = await customConfirm('Restaurar cópia', 'Substituir os ajustes atuais pelos dados do arquivo selecionado?');
        if (!ok) return;
        await saveAction({ type: 'restore_snapshot', edits: x.edits }, { toastText: 'Agenda restaurada com sucesso!' });
      } catch {
        showToast('Arquivo inválido. Use uma cópia da versão 2/3 com a mesma rotina.');
      }
    };

    $('#logoutBtn').onclick = () => location.reload();

    if ($('#ghConnectBtn')) {
      $('#ghConnectBtn').onclick = async () => {
        AudioFX.tap();
        const typed = $('#ghTokenInput').value.trim();
        if (!ghToken && !typed) {
          showToast('Cole o token de acesso do GitHub.');
          return;
        }
        if (typed) {
          ghToken = typed;
          localStorage.setItem(GH_TOKEN_KEY, ghToken);
          $('#ghTokenInput').value = '';
        }
        try {
          const synced = await ghFetchState();
          if (synced) {
            state = synced;
            AudioFX.save();
            renderAll();
            showToast('Sincronizado com o GitHub!');
          }
        } catch (err) {
          if (typed) {
            ghToken = '';
            localStorage.removeItem(GH_TOKEN_KEY);
          }
          AudioFX.locked();
          showToast(err.message);
        }
      };
    }
    if ($('#ghDisconnectBtn')) {
      $('#ghDisconnectBtn').onclick = () => {
        AudioFX.tap();
        ghToken = '';
        ghSha = null;
        localStorage.removeItem(GH_TOKEN_KEY);
        renderAll();
        showToast('Sincronização GitHub desconectada.');
      };
    }

    $('#authForm').onsubmit = async e => {
      e.preventDefault();
      code = $('#codeInput').value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      try {
        if (isStaticSite) {
          const h = await sha256(code);
          const matchedRole = Object.keys(STATIC_HASHES).find(r => STATIC_HASHES[r] === h);
          if (!matchedRole) throw Error('Código inválido.');
          role = matchedRole;
          if (ghToken) {
            try { state = await ghFetchState(); } catch {}
          }
          if (!state) {
            state = JSON.parse(localStorage.getItem(DATA_KEY) || 'null') || rotina.initial();
          }
        } else {
          const x = await request();
          role = x.role;
          state = x.state;
        }
        $('#loginWarn').textContent = '';
        $('#codeInput').value = '';
        $('#loginView').hidden = true;
        $('#appBody').hidden = false;
        AudioFX.save();
        renderAll();
      } catch (err) {
        code = '';
        AudioFX.locked();
        $('#loginWarn').textContent = err.message;
      }
    };
  }

  // Init
  function init() {
    applyPrefs();
    setupCharacters();
    bindEvents();

    // Splash screen (max 2.1s)
    setTimeout(() => {
      $('#splash').classList.add('hide');
      setTimeout(() => $('#splash').remove(), 600);
    }, 1800);

    if (isLocalHost && (local || !code)) {
      try {
        state = JSON.parse(localStorage.getItem(DATA_KEY) || 'null') || rotina.initial();
        $('#loginView').hidden = true;
        $('#appBody').hidden = false;
        renderAll();
      } catch {
        showToast('Falha ao abrir dados locais.');
      }
    } else {
      $('#loginView').hidden = false;
      $('#appBody').hidden = true;
    }
    if (ghToken) {
      ghFetchState().then(synced => {
        if (synced && (!state || synced.version > state.version)) {
          state = synced;
          renderAll();
        }
      }).catch(() => {});
      setInterval(async () => {
        if (picking || !$('#daySheet').hidden || !$('#loginView').hidden || !ghToken) return;
        try {
          const synced = await ghFetchState();
          if (synced && (!state || synced.version > state.version)) {
            state = synced;
            renderAll();
            AudioFX.alert();
            showToast('Você recebeu uma nova alteração na agenda.');
          }
        } catch {}
      }, 15000);
    } else if (!local && !isStaticSite) {
      setInterval(async () => {
        if (picking || !code || !$('#daySheet').hidden || !$('#loginView').hidden) return;
        try {
          const x = await request();
          if (x.state && (!state || x.state.version > state.version)) {
            state = x.state;
            renderAll();
            AudioFX.alert();
            showToast('Você recebeu uma nova alteração na agenda.');
          }
        } catch {}
      }, 20000);
    }

    if ('serviceWorker' in navigator && !local) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  init();
})();
