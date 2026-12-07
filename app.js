// Family Secret Santa: login → profile → wishlist → pull a slip → their wishlist → secret chats → Elf Lounge.
// Works with any backend that has the API in backend-firebase.js (or backend-local.js for the playground).

export function start(B, { playground = false } = {}) {
  const $app = document.getElementById('app');
  const YEAR = new Date().getFullYear();

  /* ======================= helpers ======================= */
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const rid = (bytes = 12) => {
    const b = crypto.getRandomValues(new Uint8Array(bytes));
    return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
  };
  const session = {
    get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* ignore */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch { /* ignore */ } },
  };
  const baseUrl = () => location.origin + location.pathname;
  const safeHost = (u) => { try { return new URL(u).hostname; } catch { return 'link'; } };

  function timeLabel(ts) {
    const d = new Date(ts), t = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString() ? t : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + t;
  }
  function toast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200);
  }
  function confetti() {
    const cs = ['#d9b45a', '#f3e2b3', '#ffffff', '#b8923a'];
    for (let i = 0; i < 46; i++) {
      const c = document.createElement('div');
      c.className = 'confetti';
      c.style.cssText = `left:${Math.random() * 100}vw;background:${cs[i % 4]};animation-delay:${Math.random() * .6}s;animation-duration:${2.2 + Math.random() * 1.6}s;border-radius:${Math.random() > .5 ? '50%' : '2px'}`;
      document.body.appendChild(c); setTimeout(() => c.remove(), 4500);
    }
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch { /* ignore */ }
      ta.remove(); return ok;
    }
  }
  const authError = (e) => ({
    'auth/invalid-credential': 'That email and password don’t match.',
    'auth/wrong-password': 'That email and password don’t match.',
    'auth/user-not-found': 'No account with that email yet. Sign up instead?',
    'auth/email-already-in-use': 'There’s already an account with that email. Log in instead?',
    'auth/weak-password': 'Your password needs at least 6 characters.',
    'auth/invalid-email': 'That email doesn’t look right.',
    'auth/too-many-requests': 'Too many tries. Wait a few minutes and try again.',
    'auth/network-request-failed': 'No internet connection. Check it and try again.',
    'auth/operation-not-allowed': 'Email/password sign-in isn’t turned on in Firebase yet (see README).',
    'auth/missing-email': 'Type your email first.',
  })[e?.code] || 'Something went wrong. Please try again.';

  /* monogram avatar: initials on a colour picked from the name */
  const MONO = ['#7a1f33', '#1f4d3a', '#8a6420', '#2d3f6b', '#6b3a5c', '#3d5a4a', '#9a4a2a', '#4a4a6a'];
  function mono(name, cls = '') {
    const n = String(name || '?').trim();
    const parts = n.split(/\s+/).filter(Boolean);
    const ini = (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : n.slice(0, 2)).toUpperCase();
    let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return `<span class="av ${cls}" style="background:${MONO[h % MONO.length]}" aria-hidden="true">${esc(ini)}</span>`;
  }

  /* ======================= names & draw ======================= */
  const ANIMAL_ADJ = ['Frosty', 'Jolly', 'Merry', 'Snowy', 'Tinsel', 'Fluffy', 'Jingly', 'Sleepy', 'Bouncy', 'Sparkle', 'Cocoa', 'Velvet'];
  const ANIMALS = [['🦌', 'Reindeer'], ['🐧', 'Penguin'], ['🐻‍❄️', 'Polar Bear'], ['🦉', 'Snowy Owl'], ['🦊', 'Arctic Fox'], ['🐕', 'Husky'], ['🐦', 'Robin'], ['🫎', 'Moose'], ['🦭', 'Seal'], ['🐇', 'Snow Hare'], ['🐿️', 'Squirrel'], ['🐑', 'Woolly Lamb']];
  const AVATARS = ['🎅', '🤶', '🧝', '⛄', '🦌', '🐧', '🍪', '🎄', '⭐', '🐻‍❄️', '🦊', '🧸'];

  function drawNames(people, blocked = new Set()) { // [{uid}], Set('a|b') -> {giverUid: receiverUid} | null
    const n = people.length;
    const can = (g, r) => g !== r && !blocked.has(`${people[g].uid}|${people[r].uid}`);
    const opts = (g) => people.reduce((c, _, r) => c + (can(g, r) ? 1 : 0), 0);
    for (const noMutual of [true, false]) {
      for (let a = 0; a < 30; a++) {
        const order = shuffle([...Array(n).keys()]).sort((x, y) => opts(x) - opts(y));
        const as = Array(n).fill(-1), taken = Array(n).fill(false); let steps = 0;
        const bt = (k) => {
          if (++steps > 20000) return false; if (k === n) return true;
          const g = order[k];
          for (const r of shuffle([...Array(n).keys()])) {
            if (taken[r] || !can(g, r) || (noMutual && as[r] === g)) continue;
            as[g] = r; taken[r] = true;
            if (bt(k + 1)) return true;
            as[g] = -1; taken[r] = false;
          }
          return false;
        };
        if (bt(0)) return Object.fromEntries(as.map((r, g) => [people[g].uid, people[r].uid]));
      }
    }
    return null;
  }

  const ICON = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    wish: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8M12 8v13M12 8S10.5 3 8 3a2.5 2.5 0 0 0 0 5h4zm0 0s1.5-5 4-5a2.5 2.5 0 0 1 0 5h-4z"/>',
    chats: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z"/>',
    admin: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  };
  const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${ICON[k]}</svg>`;
  const HAT = `<svg class="hat" viewBox="0 0 210 200" aria-hidden="true">
    <rect x="62" y="10" width="40" height="30" rx="3" fill="#fff" transform="rotate(-14 82 25)"/>
    <rect x="98" y="6" width="44" height="30" rx="3" fill="#fdf1d0" transform="rotate(9 120 21)"/>
    <rect x="84" y="2" width="36" height="30" rx="3" fill="#fff" transform="rotate(-3 102 17)"/>
    <path d="M48 40h114l-8 136H56z" fill="#2e2226"/>
    <path d="M60 50l5 118" stroke="#fff" stroke-opacity=".12" stroke-width="8" stroke-linecap="round"/>
    <path d="M51 126h108l-2.2 28H53.2z" fill="#b3123a"/>
    <rect x="128" y="124" width="22" height="32" rx="3" fill="none" stroke="#f2c14e" stroke-width="4"/>
    <ellipse cx="105" cy="40" rx="57" ry="11" fill="#140d0f"/>
    <ellipse cx="105" cy="178" rx="100" ry="17" fill="#241a1d"/>
    <ellipse cx="105" cy="174" rx="58" ry="7" fill="#140d0f"/>
  </svg>`;

  const SLEIGH = `<svg class="flight" viewBox="0 0 290 64" aria-hidden="true">
    <defs>
      <symbol id="rd" viewBox="0 0 56 40">
        <ellipse cx="22" cy="24" rx="13" ry="6"/>
        <path d="M31 21 38 12 42 14 35 25z"/>
        <ellipse cx="43" cy="12" rx="5" ry="3.2"/>
        <path d="M41 10 38 3M39.5 6 35.5 5M43 9 45 2M44 5.5 48 4M9 22 5 19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
        <path class="legs-f" d="M31 28 41 31M29 29 37 35" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
        <path class="legs-b" d="M13 28 3 30M15 29 6 35" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
      </symbol>
      <symbol id="sl" viewBox="0 0 70 44">
        <circle cx="16" cy="18" r="9"/>
        <rect x="24" y="14" width="14" height="14" rx="5"/>
        <circle cx="31" cy="9.5" r="4.5"/>
        <path d="M26 8.5Q27 -1 37 6l-2 2z"/>
        <path d="M6 24h48q6 0 6-6l4-4v10q0 10-12 10H14q-8 0-8-10z"/>
        <path d="M4 40h54q8 0 8-6M18 34v6M48 34v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </symbol>
    </defs>
    <g class="trail"><circle cx="30" cy="40" r="1.8"/><circle cx="20" cy="45" r="1.3"/><circle cx="12" cy="38" r="1"/><circle cx="4" cy="47" r="1.4"/></g>
    <path d="M104 31 258 32" stroke="currentColor" stroke-width=".8" opacity=".6"/>
    <use href="#sl" x="40" y="14" width="70" height="44"/>
    <use class="deer d1" href="#rd" x="118" y="10" width="54" height="38"/>
    <use class="deer d2" href="#rd" x="170" y="10" width="54" height="38"/>
    <use class="deer d3" href="#rd" x="222" y="10" width="54" height="38"/>
  </svg>`;

  /* ======================= festive decorations ======================= */
  const R = (a, b) => a + Math.random() * (b - a);
  const GREETINGS = ['Merry and bright', 'Ho ho ho', 'Season’s greetings', 'Jingle all the way', 'Warm wishes', 'Fa la la la la', 'Let it snow', 'Joy to you'];
  const greeting = pick(GREETINGS);
  const SNOW_WORDS = /ho\s*ho\s*ho|merry\s*christmas|let\s*it\s*snow|jingle/i;

  // a string of fairy lights
  const lights = (n = 18) => `<div class="lights" aria-hidden="true">${Array.from({ length: n }, (_, i) =>
    `<i class="b${i % 4}" style="--d:${R(0, 2.4).toFixed(2)}s;--t:${R(1.4, 2.6).toFixed(2)}s"></i>`).join('')}</div>`;

  // hanging baubles, placed at random each time the page opens
  const baubleSet = Array.from({ length: 4 }, (_, i) => ({ x: 8 + i * 24 + R(-5, 5), len: R(18, 62), size: R(18, 28), c: i % 4, dur: R(3, 5.5), dl: R(-4, 0) }));
  const baubles = () => `<div class="baubles" aria-hidden="true">${baubleSet.map((b) =>
    `<span class="bauble c${b.c}" style="left:${b.x}%;--len:${b.len}px;--size:${b.size}px;--dur:${b.dur}s;animation-delay:${b.dl}s"></span>`).join('')}</div>`;

  const HOLLY = `<svg class="holly" viewBox="0 0 64 44" aria-hidden="true">
    <path d="M30 24C24 14 14 13 4 16c4 2 5 5 3 8 4-1 7 1 7 5 3-3 7-3 9 0 1-3 4-5 7-5z" fill="#1f4d3a"/>
    <path d="M34 24c6-10 16-11 26-8-4 2-5 5-3 8-4-1-7 1-7 5-3-3-7-3-9 0-1-3-4-5-7-5z" fill="#2b6249"/>
    <path d="M30 24C22 19 14 18 7 19M34 24c8-5 16-6 23-5" stroke="#153728" stroke-width="1" fill="none"/>
    <circle cx="29" cy="27" r="4.2" fill="#a3182f"/><circle cx="36" cy="28" r="4.2" fill="#b81d36"/><circle cx="32.5" cy="21.5" r="4.2" fill="#c42a42"/>
    <circle cx="31.3" cy="20.2" r="1.2" fill="#fff" opacity=".55"/><circle cx="34.8" cy="26.7" r="1.2" fill="#fff" opacity=".55"/>
  </svg>`;
  const hollySide = Math.random() < 0.5 ? 'left' : 'right';
  const holly = () => `<span class="holly-wrap ${hollySide}">${HOLLY}</span>`;

  const sparkles = (n = 7) => Array.from({ length: n }, () =>
    `<span class="spark" style="left:${R(8, 88)}%;top:${R(6, 70)}%;--d:${R(0, 2).toFixed(2)}s;--s:${R(.6, 1.2).toFixed(2)}"></span>`).join('');

  function snowBurst() {
    const layer = document.createElement('div');
    layer.className = 'burst'; layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 70; i++) {
      const f = document.createElement('span');
      const sz = R(3, 8);
      f.style.cssText = `left:${R(0, 100)}vw;width:${sz}px;height:${sz}px;animation-duration:${R(2.5, 5)}s;animation-delay:${R(0, 1.5)}s;opacity:${R(.5, 1)}`;
      layer.appendChild(f);
    }
    document.body.appendChild(layer);
    setTimeout(() => layer.remove(), 7000);
  }
  // tap the moon (or the sky) for a shooting star; tap Santa for a ho ho ho
  document.addEventListener('click', (e) => {
    const sky = e.target.closest('.sky, .hero-sky');
    if (!sky) return;
    const star = document.createElement('span');
    star.className = 'shoot';
    star.style.cssText = `top:${R(8, 40)}%;left:${R(30, 80)}%`;
    sky.appendChild(star);
    setTimeout(() => star.remove(), 1300);
    if (e.target.closest('.flight')) toast('Ho ho ho!');
  });

  /* ======================= state ======================= */
  const blank = () => ({
    user: null, mode: 'loading', eid: null, eids: [], ev: null, info: null, invite: null, secret: null, animal: null,
    profiles: {}, wishes: {}, reserved: {}, threads: { giftee: null, santa: null }, lounge: [], join: null,
  });
  let st = blank();
  const ui = { view: 'home', chatTab: 'giftee', authTab: 'login', armed: null, sent: false };
  let subs = [], watchedThreads = new Set();
  const watch = (p, cb) => subs.push(B.on(p, cb));
  const unwatchAll = () => { subs.forEach((f) => { try { f(); } catch { /* ignore */ } }); subs = []; watchedThreads = new Set(); };

  const uid = () => st.user?.uid;
  const members = () => st.ev?.members || {};
  const memberList = () => Object.entries(members()).map(([id, m]) => ({ uid: id, ...m })).sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  const meM = () => members()[uid()];
  const isCreator = () => st.ev?.settings?.organizerUid === uid();
  const isOrg = () => !!st.adminOK;
  const DEFAULT_PASS = '00000000';
  const emailKey = (e) => String(e || '').trim().toLowerCase().replace(/\./g, ',');
  const wl = (id) => Object.entries(st.wishes[id] || {}).map(([k, v]) => ({ id: k, ...v })).sort((a, b) => a.ts - b.ts);
  const msgsOf = (t) => Object.entries(t?.messages || {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, m]) => m);
  const seenKey = (k) => `ss-seen-${uid()}-${st.eid}-${k}`;

  /* ======================= data loading ======================= */
  let authGen = 0;
  B.onUser(async (u) => {
    const gen = ++authGen;
    ui.chatTab = 'group'; ui.armed = null;
    unwatchAll();
    st = blank();
    if (!u) { st.mode = 'auth'; return render(); }
    st.user = { uid: u.uid, name: u.name, email: u.email };
    if (!st.user.name) st.user.name = (await B.get(`users/${u.uid}/name`).catch(() => null)) || u.email.split('@')[0];
    if (gen !== authGen) return;
    await route(gen);
  });

  function readJoinHash() {
    if (playground) return;
    const h = new URLSearchParams(location.hash.slice(1));
    const j = h.get('join');
    if (j) { session.set('ss-join', j); history.replaceState(null, '', location.pathname + location.search); }
  }
  window.addEventListener('hashchange', () => { readJoinHash(); if (st.user) route(); else render(); });
  readJoinHash();

  async function route(gen = authGen) {
    const pending = session.get('ss-join');
    if (pending) return openJoin(pending);
    const mine = (await B.get(`userEvents/${uid()}`).catch(() => null)) || {};
    if (gen !== authGen) return;
    st.eids = Object.entries(mine).sort((a, b) => b[1] - a[1]).map(([k]) => k);
    if (!st.eids.length) { st.mode = 'noevent'; return render(); }
    const want = store.get(`ss-cur-${uid()}`, null);
    openEvent(st.eids.includes(want) ? want : st.eids[0]);
  }

  async function openJoin(code) {
    const [eid, inv] = code.split('.');
    st.mode = 'join';
    st.join = { eid, inv, info: null, error: '' };
    render();
    const [info, already, invited] = await Promise.all([
      B.get(`eventInfo/${eid}`).catch(() => null),
      B.get(`userEvents/${uid()}/${eid}`).catch(() => null),
      B.get(`invites/${eid}/people/${emailKey(B.email())}`).catch(() => null),
    ]);
    if (already) { session.del('ss-join'); return openEvent(eid); }
    st.join.info = info;
    st.join.invited = invited;
    if (!info) st.join.error = 'This invite link doesn’t work. Ask your organizer to send it again.';
    else if (!invited) st.join.notListed = true;
    render();
  }

  function openEvent(eid) {
    unwatchAll();
    Object.assign(st, { mode: 'event', eid, ev: null, secret: null, animal: null, profiles: {}, wishes: {}, reserved: {}, threads: { giftee: null, santa: null }, lounge: [], invite: null });
    store.set(`ss-cur-${uid()}`, eid);
    ui.view = ui.nextView || 'home';
    ui.nextView = null;
    render();
    const me = uid();
    watch(`events/${eid}`, (v) => {
      st.ev = v;
      if (v && st.adminOK === undefined) { st.adminOK = false; checkAdmin(); }
      render();
    });
    st.inviteWatched = false;
    st.adminOK = undefined;
    watch(`secret/${eid}/${me}`, (v) => { st.secret = v; watchThreads(); render(); });
    watch(`animals/${eid}/${me}`, (v) => { st.animal = v; st.animalLoaded = true; render(); });
    watch(`profiles/${eid}`, (v) => { st.profiles = v || {}; render(); });
    watch(`wishlists/${eid}`, (v) => { st.wishes = v || {}; render(); });
    watch(`reserved/${eid}/${me}`, (v) => { st.reserved = v || {}; render(); });
    watch(`lounge/${eid}`, (v) => { st.lounge = Object.entries(v || {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, m]) => m); render(); });
  }
  function watchThreads() {
    const s = st.secret; if (!s) return;
    for (const [k, tid] of [['giftee', s.gifteeThread], ['santa', s.santaThread]]) {
      if (tid && !watchedThreads.has(tid)) { watchedThreads.add(tid); watch(`threads/${st.eid}/${tid}`, (v) => { st.threads[k] = v; render(); }); }
    }
  }

  async function claimAnimal(eid) {
    const taken = (await B.get(`animalTaken/${eid}`).catch(() => null)) || {};
    const free = [];
    for (const a of ANIMAL_ADJ) for (const [e, n] of ANIMALS) if (!taken[`${a} ${n}`]) free.push({ name: `${a} ${n}`, emoji: e });
    const pickd = pick(free.length ? free : [{ name: `Mystery Elf ${Math.floor(Math.random() * 999)}`, emoji: '🧝' }]);
    await B.update({ [`animalTaken/${eid}/${pickd.name}`]: true, [`animals/${eid}/${uid()}`]: pickd });
  }

  /* ======================= render ======================= */
  let lastKey = '', renderQueued = false;
  function render() {
    if (renderQueued) return;
    renderQueued = true;
    setTimeout(() => { renderQueued = false; draw(); }, 0);
  }
  function draw() {
    const key = `${st.mode}|${uid()}|${st.eid}|${ui.view}|${ui.chatTab}|${ui.authTab}`;
    const same = key === lastKey;
    lastKey = key;
    // keep what people are typing across live updates
    const saved = {}, act = document.activeElement;
    let sel = null;
    if (same) {
      $app.querySelectorAll('input[id],textarea[id],select[id]').forEach((el) => {
        saved[el.id] = el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value;
      });
      if (act?.id && 'selectionStart' in act) { try { sel = [act.selectionStart, act.selectionEnd]; } catch { /* ignore */ } }
    }
    const boxes = {};
    $app.querySelectorAll('.msgs[id]').forEach((m) => { boxes[m.id] = { top: m.scrollTop, bottom: m.scrollHeight - m.scrollTop - m.clientHeight < 60 }; });
    const y = window.scrollY;

    renderBar();
    if (st.mode === 'auth') authView();
    else if (st.mode === 'loading' || (st.mode === 'event' && !st.ev)) $app.innerHTML = '<p class="loading">Loading…</p>';
    else if (st.mode === 'join') joinView();
    else if (st.mode === 'noevent') noEventView();
    else eventView();

    if (same) {
      for (const [id, v] of Object.entries(saved)) {
        const el = document.getElementById(id); if (!el) continue;
        if (el.type === 'checkbox' || el.type === 'radio') el.checked = v; else el.value = v;
      }
      if (act?.id) { const el = document.getElementById(act.id); if (el) { el.focus({ preventScroll: true }); if (sel) { try { el.setSelectionRange(...sel); } catch { /* ignore */ } } } }
      window.scrollTo(0, y);
    } else window.scrollTo(0, 0);
    $app.querySelectorAll('.msgs[id]').forEach((m) => {
      const b = boxes[m.id];
      m.scrollTop = !same || !b || b.bottom || ui.sent ? m.scrollHeight : b.top;
    });
    ui.sent = false;
  }
  function go(v, tab) { ui.view = v; if (tab) ui.chatTab = tab; ui.armed = null; if (v === 'admin' && st.eid) checkAdmin(); render(); }

  /* Admin access: the creator, or anyone who has entered the current 8-digit admin password.
     The database rules enforce this; here we just ask the database whether we're allowed in. */
  async function checkAdmin() {
    const eid = st.eid; if (!eid) return;
    let ok = false;
    if (B.local) {
      const [g, p] = await Promise.all([B.get(`adminGrants/${eid}/${uid()}`), B.get(`adminPass/${eid}`)]);
      ok = isCreator() || (!!g && g === p);
    } else {
      try { await B.get(`invites/${eid}/code`); ok = true; } catch { ok = false; }
    }
    if (eid !== st.eid) return;
    st.adminOK = ok;
    if (ok && !st.inviteWatched) { st.inviteWatched = true; watch(`invites/${eid}`, (x) => { st.invite = x; render(); }); }
    render();
  }
  async function unlockAdmin(pass) {
    if (B.local) {
      const p = await B.get(`adminPass/${st.eid}`);
      if (p !== pass) throw new Error('wrong');
    }
    await B.set(`adminGrants/${st.eid}/${uid()}`, pass);
    await checkAdmin();
    if (!st.adminOK) throw new Error('wrong');
  }
  async function changeAdminPass(pass) {
    await B.update({
      [`adminPass/${st.eid}`]: pass,
      [`adminGrants/${st.eid}/${uid()}`]: pass,
      [`events/${st.eid}/settings/adminPassChanged`]: true,
    });
  }
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); go(g.dataset.go, g.dataset.tab); }
  });

  /* ---------- 1. login / sign up ---------- */
  function authView() {
    const t = ui.authTab;
    const joining = session.get('ss-join');
    $app.innerHTML = `
      <div class="hero-sky">${SLEIGH}</div>
      <header class="hero">${baubles()}<h1>Family Secret Santa</h1>
        <p>${joining ? 'You’ve been invited! Create an account with the email address your invite was sent to, or log in if you already have one.' : 'Log in to see your wishlist, pull your slip and chat in secret.'}</p></header>
      <section class="card tag">
        ${t === 'reset' ? '' : `<div class="seg" role="tablist">
          <button data-at="login" class="${t === 'login' ? 'on' : ''}">Log in</button>
          <button data-at="signup" class="${t === 'signup' ? 'on' : ''}">Create account</button>
        </div>`}
        <form id="af" novalidate>
          ${t === 'signup' ? '<label>Your name <input id="a-name" name="name" maxlength="30" autocomplete="name" placeholder="What the family calls you, e.g. Aunty Mei"></label>' : ''}
          ${t === 'reset' ? '<h2>Reset your password</h2><p class="hint">We’ll email you a link to choose a new password.</p>' : ''}
          <label>Email <input id="a-email" name="email" type="email" autocomplete="email" inputmode="email" placeholder="you@example.com"></label>
          ${t === 'reset' ? '' : `<label>Password <input id="a-pw" name="pw" type="password" autocomplete="${t === 'signup' ? 'new-password' : 'current-password'}" placeholder="${t === 'signup' ? 'At least 6 characters' : ''}"></label>`}
          <p class="err" id="err"></p>
          <button class="btn full ${t === 'signup' ? 'green' : ''}" id="a-go">${t === 'login' ? 'Log in' : t === 'signup' ? 'Create account' : 'Send reset link'}</button>
          <p style="text-align:center;margin:14px 0 0">
            ${t === 'login' ? '<button type="button" class="link-btn" data-at="reset">Forgot your password?</button>' : ''}
            ${t === 'reset' ? '<button type="button" class="link-btn" data-at="login">← Back to log in</button>' : ''}
          </p>
          ${playground && t !== 'reset' ? '<p class="hint" style="text-align:center;margin:12px 0 0">Playground: tap Sample family in the yellow bar to skip ahead.</p>' : ''}
        </form>
      </section>`;
    $app.querySelectorAll('[data-at]').forEach((b) => b.addEventListener('click', () => { ui.authTab = b.dataset.at; render(); }));
    const f = $app.querySelector('#af');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f)), err = $app.querySelector('#err'), btn = $app.querySelector('#a-go');
      err.textContent = '';
      const email = (d.email || '').trim();
      if (!email) { err.textContent = 'Type your email first.'; return; }
      if (t === 'signup' && !(d.name || '').trim()) { err.textContent = 'Please tell us your name.'; return; }
      if (t !== 'reset' && !d.pw) { err.textContent = 'Type your password.'; return; }
      btn.disabled = true;
      try {
        if (t === 'login') await B.signIn(email, d.pw);
        else if (t === 'signup') await B.signUp(d.name.trim().slice(0, 30), email, d.pw);
        else { await B.resetPassword(email); toast(playground ? 'In the real app, a reset email would be sent.' : 'Check your email for the reset link.'); ui.authTab = 'login'; render(); }
      } catch (ex) { err.textContent = authError(ex); btn.disabled = false; }
    });
  }

  /* ---------- join via invite link ---------- */
  function joinView() {
    const j = st.join;
    $app.innerHTML = `
      <header class="hero">${baubles()}<h1>${j.info ? esc(j.info.name) : 'You’re invited!'}</h1>
        ${j.info ? `<p>${esc(j.info.organizerName)} invited you to the family Secret Santa.</p>` : ''}</header>
      <section class="card tag" style="text-align:center">
        ${j.error ? `<p class="err">${esc(j.error)}</p><button class="btn ghost small" id="j-cancel">Continue without joining</button>`
          : !j.info ? '<p class="loading" style="color:var(--muted);padding:20px 0">Checking your invite…</p>'
          : j.notListed ? `<h2>This email isn’t on the invite list</h2>
             <p class="hint">You’re logged in as <b>${esc(B.email())}</b>. Log out and sign up with the email address your invite was sent to, or ask ${esc(j.info.organizerName)} to add this one.</p>
             <button class="btn full" id="j-out">Log out</button>
             <p style="margin:12px 0 0"><button class="link-btn" id="j-cancel">Not now</button></p>`
          : `<p style="margin-top:0">You’ll join as <b>${esc(j.invited.name)}</b>.</p>
             <p class="err" id="err"></p>
             <button class="btn full green" id="j-go">Join</button>
             <p style="margin:12px 0 0"><button class="link-btn" id="j-cancel">Not now</button></p>`}
      </section>`;
    $app.querySelector('#j-cancel')?.addEventListener('click', () => { session.del('ss-join'); route(); });
    $app.querySelector('#j-out')?.addEventListener('click', () => { ui.authTab = 'signup'; B.signOut(); });
    $app.querySelector('#j-go')?.addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      try {
        await B.set(`events/${j.eid}/members/${uid()}`, { name: j.invited.name, avatar: pick(AVATARS), ready: false, pulled: false, code: j.inv, joinedAt: Date.now() });
        await B.set(`invites/${j.eid}/people/${emailKey(B.email())}/joinedUid`, uid());
        await B.set(`userEvents/${uid()}/${j.eid}`, Date.now());
        await claimAnimal(j.eid);
        session.del('ss-join');
        confetti();
        openEvent(j.eid);
      } catch (ex) {
        console.error(ex);
        $app.querySelector('#err').textContent = 'Couldn’t join. Names may already be drawn, or this email isn’t on the invite list.';
        e.currentTarget.disabled = false;
      }
    });
  }

  /* ---------- no event yet: start one ---------- */
  function noEventView() {
    const d = new Date(); d.setDate(d.getDate() + 19);
    $app.innerHTML = `
      <header class="hero">${baubles()}<h1>Hi ${esc(st.user.name)}</h1>
        <p>You’re not in a Secret Santa yet.</p></header>
      <section class="card" style="text-align:center">
        <p style="margin:6px 0 0"><b>Joining your family’s?</b> Open the invite link your organizer shared (for example in the family WhatsApp group).</p>
      </section>
      <form class="card" id="cf">
        <h2>Start a Secret Santa</h2>
        <p class="hint">You’ll be the organizer and get an invite link to share with your family.</p>
        <label>Event name <input id="c-name" name="name" maxlength="60" value="Family Secret Santa ${YEAR}"></label>
        <div class="row2">
          <label>Budget <input id="c-budget" name="budget" maxlength="30" value="RM 50"></label>
          <label>Gift exchange date <input id="c-date" name="date" type="date"></label>
        </div>
        <p class="err" id="err"></p>
        <button class="btn full">Create Secret Santa</button>
      </form>`;
    const f = $app.querySelector('#cf');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f));
      const btn = f.querySelector('button.full'); btn.disabled = true;
      const eid = rid(9), code = rid(6), me = uid(), now = Date.now();
      const settings = { name: v.name.trim() || `Family Secret Santa ${YEAR}`, budget: v.budget.trim(), date: v.date, note: '', organizerUid: me, organizerName: st.user.name, adminPassChanged: false };
      try {
        await B.set(`events/${eid}`, { settings, phase: 'signup', createdAt: now, members: { [me]: { name: st.user.name, avatar: pick(AVATARS), ready: false, pulled: false, joinedAt: now } } });
        await B.update({
          [`invites/${eid}`]: { code },
          [`adminPass/${eid}`]: DEFAULT_PASS,
          [`eventInfo/${eid}`]: { name: settings.name, organizerName: st.user.name },
          [`userEvents/${me}/${eid}`]: now,
        });
        await claimAnimal(eid);
        confetti();
        openEvent(eid);
        toast('Created! Add your wishlist, then invite your family.');
      } catch (ex) {
        console.error(ex);
        $app.querySelector('#err').textContent = 'Couldn’t create it. Check your connection and the Firebase rules (see README).';
        btn.disabled = false;
      }
    });
  }

  /* ---------- event shell ---------- */
  function unreadCounts() {
    const c = {
      giftee: msgsOf(st.threads.giftee).filter((m) => m.from === 'giftee').length,
      santa: msgsOf(st.threads.santa).filter((m) => m.from === 'santa').length,
      group: st.lounge.filter((m) => m.n !== st.animal?.name).length,
    };
    const u = Object.fromEntries(Object.entries(c).map(([k, n]) => [k, Math.max(0, n - store.get(seenKey(k), 0))]));
    return { c, u, total: u.giftee + u.santa + u.group };
  }

  function eventView() {
    const me = meM();
    if (!me) {
      $app.innerHTML = `<section class="card" style="text-align:center"><h2>You’re no longer in this Secret Santa</h2>
        <p class="hint">The organizer may have removed you. Ask them for a new invite link.</p><button class="btn ghost small" id="x">Log out</button></section>`;
      $app.querySelector('#x').addEventListener('click', () => B.signOut());
      return;
    }
    if (!me.ready) return setupView($app);
    if (!['home', 'wish', 'chats', 'me', 'admin'].includes(ui.view)) ui.view = 'home';
    const tabs = [['home', 'Home', ''], ['wish', 'My list', ''], ['chats', 'Chat', unreadCounts().total || '']];
    tabs.push(['admin', 'Admin', '']);
    const s = st.ev.settings;
    $app.innerHTML = `
      <header class="topbar">
        <div class="tb-title"><span class="tb-event">${esc(s.name)}</span><span class="tb-sub">${esc(subline(s))}</span></div>
        <button class="tb-me ${ui.view === 'me' ? 'on' : ''}" data-go="me" aria-label="Your profile and settings">${mono(me.name, 'sm')}</button>
        ${lights()}
      </header>
      <div id="view"></div>
      <nav class="tabbar" aria-label="Sections">${tabs.map(([k, l, b]) => `<button data-go="${k}" class="${ui.view === k ? 'on' : ''}" aria-current="${ui.view === k ? 'page' : 'false'}">${icon(k)}<span>${l}</span><span class="badge">${b}</span></button>`).join('')}</nav>`;
    const v = $app.querySelector('#view');
    ({ home: homeView, wish: myListView, chats: chatView, me: meView, admin: adminView })[ui.view](v);
  }

  function subline(s) {
    const parts = [];
    if (s.budget) parts.push(`${s.budget} budget`);
    if (s.date) {
      const [y, m, d] = s.date.split('-').map(Number);
      const t = new Date(); t.setHours(0, 0, 0, 0);
      const days = Math.round((new Date(y, m - 1, d) - t) / 86400000);
      parts.push(days > 1 ? `${days} days to gift day` : days === 1 ? 'gift day is tomorrow' : days === 0 ? 'gift day is today' : 'gift day has passed');
    }
    return parts.length ? parts.join(', ') : 'Secret Santa';
  }

  /* ---------- shared bits ---------- */
  const val = (root, sel) => (root.querySelector(sel)?.value || '').trim();
  function wishEditor(items) {
    return `<div>${items.length ? items.map((it) => `
        <div class="wish">
          <div class="body"><span>${esc(it.text)}</span>${it.link ? `<br><a href="${esc(it.link)}" target="_blank" rel="noopener">${esc(safeHost(it.link))}</a>` : ''}</div>
          <button class="icon-btn" data-del="${esc(it.id)}" aria-label="Remove ${esc(it.text)}">✕</button>
        </div>`).join('') : '<p class="empty">No wishes yet. Add your first one below.</p>'}</div>
      <form class="addwish" id="add">
        <input id="w-text" maxlength="100" placeholder="Something you’d like, e.g. wool socks" aria-label="Wish" class="full">
        <input id="w-link" class="full" type="text" inputmode="url" autocapitalize="off" maxlength="300" placeholder="Shop link (optional)" aria-label="Shop link">
        <button class="btn green full">Add to list</button>
      </form>
      <p class="err" id="w-err"></p>`;
  }
  function bindWishEditor(root) {
    root.querySelector('#add').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = root.querySelector('#w-err');
      const text = val(root, '#w-text');
      let link = val(root, '#w-link');
      if (!text) { err.textContent = 'Type a wish first.'; return; }
      if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
      try { if (link) new URL(link); } catch { err.textContent = 'That link doesn’t look right. Check it, or leave it empty.'; return; }
      root.querySelector('#w-text').value = ''; root.querySelector('#w-link').value = '';
      try {
        await B.push(`wishlists/${st.eid}/${uid()}`, { text: text.slice(0, 100), link, ts: Date.now() });
        document.getElementById('w-text')?.focus();
      } catch (ex) { console.error(ex); err.textContent = 'Couldn’t save. Check your connection and try again.'; }
    });
    root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => B.set(`wishlists/${st.eid}/${uid()}/${b.dataset.del}`, null)));
  }

  /* ---------- first-time setup: avatar + wishlist ---------- */
  function setupView(target) {
    const me = meM(), p = st.profiles[uid()] || {}, items = wl(uid()), signup = st.ev.phase === 'signup';
    target.innerHTML = `
      <header class="hero">${baubles()}<h1>Hi ${esc(me.name)}</h1><p>Add a few gift ideas so your Secret Santa knows what to get you.</p></header>
      <section class="card"><h2>Your wishlist</h2>${wishEditor(items)}</section>
      <section class="card">
        <label>Anything else your Santa should know? (optional)
          <textarea id="p-hints" maxlength="300" placeholder="Sizes, favourite colours, things you don’t want…">${esc(p.hints)}</textarea></label>
        <button class="btn full" id="done" ${items.length ? '' : 'disabled'}>${items.length ? 'Done' : 'Add at least one wish to continue'}</button>
      </section>`;
    bindWishEditor(target);
    target.querySelector('#done').addEventListener('click', async () => {
      await B.update({
        [`profiles/${st.eid}/${uid()}`]: { hints: val(target, '#p-hints') },
        [`events/${st.eid}/members/${uid()}/ready`]: true,
      });
      confetti();
    });
  }

  /* ---------- home ---------- */
  function homeView(v) {
    const ev = st.ev, all = memberList(), me = meM(), s = st.secret;
    const pulledN = all.filter((m) => m.pulled).length;
    const hello = `<p class="greet">${esc(greeting)}, ${esc(me.name.split(' ')[0])}</p>`;
    if (ev.phase === 'signup') {
      v.innerHTML = hello + (isCreator() ? `
        <section class="card tag" style="text-align:center">
          <h2>You’re the organizer</h2>
          <p class="hint">Invite the family, set the draw rules and draw names from Admin. The starting admin password is 00000000; you’ll be asked to change it. You’re playing too, so add your own wishlist in My list.</p>
          <button class="btn small" data-go="admin">Open Admin</button>
        </section>` : `
        <section class="card tag" style="text-align:center">
          <h2>You’re in</h2>
          <p class="hint" style="margin:0">${esc(ev.settings.organizerName)} will draw names once everyone has joined. Come back then to pull your slip.</p>
        </section>`) + `
        <section class="card">
          ${holly()}
          <h2>Who’s in (${all.length})</h2>
          ${all.map((m) => `<div class="member">${mono(m.name)}
            <span class="nm">${esc(m.name)}${m.uid === uid() ? ' (you)' : ''}</span>
            <span class="st">${m.ready ? '✓ Ready' : 'Setting up'}</span></div>`).join('')}
        </section>`;
    } else if (!me.pulled || !s) {
      v.innerHTML = hello + `
        <section class="card" style="text-align:center">
          <h2>Names are in the hat!</h2>
          <p class="hint" style="margin:0">Tap the hat to pull your slip.</p>
          <button class="stage" id="stage" aria-label="Pull your slip from the hat">${sparkles()}<span class="slip">?</span>${HAT}</button>
          <p class="hint" style="margin:0">${pulledN} of ${all.length} have pulled their slip</p>
        </section>`;
    } else {
      const g = members()[s.gifteeUid] || { name: s.gifteeName, avatar: '🎁' }, gp = st.profiles[s.gifteeUid] || {};
      const items = wl(s.gifteeUid), res = st.reserved;
      v.innerHTML = `
        <section class="card match tag">
          <div class="sky" aria-hidden="true"><span class="moon"></span>${SLEIGH}</div>
          <p class="to">You’re buying for</p>
          <div class="who">${esc(g.name)}</div>
          
          ${gp.hints ? `<blockquote>${esc(gp.hints)}</blockquote>` : ''}
        </section>
        <section class="card">
          ${holly()}
          <h2>${esc(g.name)}’s wishlist</h2>
          ${items.length ? items.map((it) => `
            <div class="wish ${res[it.id] ? 'got' : ''}">
              <div class="body"><span>${esc(it.text)}</span>${it.link ? `<br><a href="${esc(it.link)}" target="_blank" rel="noopener">${esc(safeHost(it.link))}</a>` : ''}
                <label class="tick"><input type="checkbox" id="r-${esc(it.id)}" data-res="${esc(it.id)}" ${res[it.id] ? 'checked' : ''}> I’m getting this</label></div>
            </div>`).join('') : `<p class="empty">${esc(g.name)} hasn’t added any wishes yet. Ask them in Chat.</p>`}
          <button class="btn green full" data-go="chats" data-tab="giftee" style="margin-top:12px">Message ${esc(g.name)} secretly</button>
        </section>
        ${isCreator() ? `<p class="hint" style="text-align:center;color:rgba(255,255,255,.85)">${pulledN} of ${all.length} have pulled their slip</p>` : ''}`;
    }

    v.querySelector('#stage')?.addEventListener('click', async (e) => {
      const stg = e.currentTarget;
      if (stg.classList.contains('pulling')) return;
      stg.classList.add('pulling');
      await sleep(1900);
      await B.set(`events/${st.eid}/members/${uid()}/pulled`, true);
      confetti();
    });
    v.querySelectorAll('[data-res]').forEach((c) => c.addEventListener('change', () => B.set(`reserved/${st.eid}/${uid()}/${c.dataset.res}`, c.checked || null)));
  }

  const inviteUrl = () => (st.invite ? `${baseUrl()}#join=${st.eid}.${st.invite.code}` : '');
  const invitePeople = () => Object.entries(st.invite?.people || {}).map(([k, p]) => ({ k, ...p })).sort((a, b) => (a.invitedAt || 0) - (b.invitedAt || 0));
  const inviteSubject = () => `You’re invited: ${st.ev.settings.name}`;
  const inviteBody = () => `Hi!\n\nYou’re invited to our ${st.ev.settings.name}${st.ev.settings.budget ? ` (budget ${st.ev.settings.budget})` : ''}.\n\n1. Open this link: ${inviteUrl()}\n2. Create an account using THIS email address\n3. Add your wishlist\n\nOnce everyone has joined, we’ll draw names and you’ll pull your slip on the site.\n\nSee you there!\n${st.ev.settings.organizerName}`;
  const mailto = (emails) => `mailto:?bcc=${encodeURIComponent(emails.join(','))}&subject=${encodeURIComponent(inviteSubject())}&body=${encodeURIComponent(inviteBody())}`;

  function inviteCard() {
    const people = invitePeople();
    const pending = people.filter((p) => !p.joinedUid);
    return `<section class="card tag">
      <h2>Invite by email</h2>
      <p class="hint">Add each person’s name and email, then send one invite email to everyone from your own email app. Only these emails can join.</p>
      ${people.length ? `<div class="invites">${people.map((p) => `
        <div class="member">${mono(p.name)}
          <span class="nm">${esc(p.name)}<span class="sub">${esc(p.email)}</span></span>
          <span class="chip-st ${p.joinedUid ? 'joined' : p.sentAt ? 'sent' : ''}">${p.joinedUid ? 'Joined' : p.sentAt ? 'Sent' : 'Not sent'}</span>
          ${p.joinedUid ? '' : `<a class="icon-btn" title="Email ${esc(p.name)} again" aria-label="Email ${esc(p.name)} again" href="${playground ? '#' : esc(mailto([p.email]))}" data-sent="${esc(p.k)}">✉</a>
          <button class="icon-btn" data-inv-rm="${esc(p.k)}" aria-label="Remove ${esc(p.name)} from the invite list">✕</button>`}
        </div>`).join('')}</div>` : '<p class="empty" style="padding:8px 0">No one on the list yet.</p>'}
      <form class="inv-form" id="if" novalidate>
        <input id="i-name" maxlength="30" placeholder="Name, e.g. Aunty Mei" aria-label="Name">
        <input id="i-email" type="email" inputmode="email" autocapitalize="off" placeholder="Email address" aria-label="Email address">
        <button class="btn ghost">Add</button>
      </form>
      <p class="err" id="i-err"></p>
      ${pending.length ? (playground
        ? `<p class="notice" style="margin:4px 0 0">On the real site, this button opens your email app with the invite ready to send to ${pending.length} ${pending.length === 1 ? 'person' : 'people'}.</p>`
        : `<a class="btn full" id="send-all" href="${esc(mailto(pending.map((p) => p.email)))}">Email invite to ${pending.length} ${pending.length === 1 ? 'person' : 'people'}</a>
           <p style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin:10px 0 0">
             <button class="link-btn" id="copy-emails">Copy emails</button><button class="link-btn" id="copy-msg">Copy message</button>
           </p>`) : people.length ? '<p class="hint" style="margin:6px 0 0">Everyone on the list has joined.</p>' : ''}
    </section>`;
  }

  function bindInviteCard(v) {
    v.querySelector('#if')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = v.querySelector('#i-err');
      const name = val(v, '#i-name'), email = val(v, '#i-email').toLowerCase();
      if (!name) { err.textContent = 'Type their name.'; return; }
      if (!/^[^\s@#$[\]/]+@[^\s@#$[\]/]+\.[^\s@#$[\]/]+$/.test(email)) { err.textContent = 'That email doesn’t look right.'; return; }
      const k = emailKey(email);
      if (st.invite?.people?.[k]) { err.textContent = 'That email is already on the list.'; return; }
      if (Object.values(members()).some((m) => m.name.toLowerCase() === name.toLowerCase()) || invitePeople().some((p) => p.name.toLowerCase() === name.toLowerCase())) {
        err.textContent = `Someone called ${name} is already in. Add a surname or nickname.`; return;
      }
      v.querySelector('#i-name').value = ''; v.querySelector('#i-email').value = '';
      await B.set(`invites/${st.eid}/people/${k}`, { name, email, invitedAt: Date.now() });
      document.getElementById('i-name')?.focus();
    });
    v.querySelectorAll('[data-inv-rm]').forEach((b) => b.addEventListener('click', () => B.set(`invites/${st.eid}/people/${b.dataset.invRm}`, null)));
    const markSent = (keys) => B.update(Object.fromEntries(keys.map((k) => [`invites/${st.eid}/people/${k}/sentAt`, Date.now()])));
    v.querySelectorAll('[data-sent]').forEach((a) => a.addEventListener('click', (e) => {
      if (playground) { e.preventDefault(); toast('On the real site, this opens your email app.'); }
      markSent([a.dataset.sent]);
    }));
    v.querySelector('#send-all')?.addEventListener('click', () => markSent(invitePeople().filter((p) => !p.joinedUid).map((p) => p.k)));
    v.querySelector('#copy-emails')?.addEventListener('click', async (e) => { const ok = await copyText(invitePeople().filter((p) => !p.joinedUid).map((p) => p.email).join(', ')); e.target.textContent = ok ? 'Copied' : 'Couldn’t copy'; });
    v.querySelector('#copy-msg')?.addEventListener('click', async (e) => { const ok = await copyText(`${inviteSubject()}\n\n${inviteBody()}`); e.target.textContent = ok ? 'Copied' : 'Couldn’t copy'; });
  }

  async function drawAll(btn, err) {
    const all = memberList();
    if (all.length < 3) { err.textContent = 'You need at least 3 people to draw names.'; return; }
    if (ui.armed !== 'fill') { ui.armed = 'fill'; render(); return; }
    ui.armed = null;
    btn.disabled = true;
    const a = drawNames(all.map((m) => ({ uid: m.uid })), blockedPairs());
    if (!a) { err.textContent = 'No fair draw is possible with these rules. Remove a rule, then try again.'; btn.disabled = false; return; }
    const thread = Object.fromEntries(all.map((m) => [m.uid, rid(12)])); // thread[giver] = giver↔giftee chat
    const santaOf = Object.fromEntries(Object.entries(a).map(([gv, r]) => [r, gv]));
    const updates = {};
    for (const m of all) {
      updates[`secret/${st.eid}/${m.uid}`] = {
        gifteeUid: a[m.uid], gifteeName: members()[a[m.uid]].name,
        gifteeThread: thread[m.uid], santaThread: thread[santaOf[m.uid]],
      };
    }
    try {
      await B.update(updates);
      await B.set(`events/${st.eid}/phase`, 'drawing');
      confetti();
      go('home');
    } catch (ex) { console.error(ex); err.textContent = 'Couldn’t draw names. Check your connection and try again.'; btn.disabled = false; }
  }

  /* ---------- admin (organizer only) ---------- */
  const RULE_TYPES = ['Spouses', 'Siblings', 'Parent & child', 'Same household', 'Other'];
  const ruleList = () => Object.entries(st.ev.rules || {}).map(([id, r]) => ({ id, label: r.label, uids: Object.keys(r.members || {}).filter((u) => members()[u]) }))
    .filter((r) => r.uids.length >= 2);
  function blockedPairs() {
    const set = new Set();
    for (const r of ruleList()) for (const a of r.uids) for (const b of r.uids) if (a !== b) set.add(`${a}|${b}`);
    return set;
  }
  const joinNames = (uids) => {
    const n = uids.map((u) => members()[u]?.name || '?');
    return n.length <= 2 ? n.join(' & ') : `${n.slice(0, -1).join(', ')} & ${n[n.length - 1]}`;
  };

  function adminView(v) {
    if (st.adminOK === undefined || st.adminOK === null) { v.innerHTML = '<p class="loading">Checking…</p>'; return; }
    if (!st.adminOK) return adminLock(v);
    if (!st.ev.settings.adminPassChanged) return adminSetPass(v, true);
    return adminPanel(v);
  }

  const passInput = (id, label) => `<label>${label}<input id="${id}" class="pin" type="password" inputmode="numeric" autocomplete="off" maxlength="8" pattern="[0-9]{8}" placeholder="••••••••"></label>`;

  function adminLock(v) {
    v.innerHTML = `
      <p class="greet">Admin</p>
      <form class="card lock" id="lf" novalidate>
        <div class="lock-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></div>
        <h2>Enter the admin password</h2>
        <p class="hint">Admins invite the family, set draw rules and draw names. Ask the organizer for the 8-digit password.</p>
        ${passInput('a-pass', 'Admin password')}
        <p class="err" id="lerr"></p>
        <button class="btn full">Unlock</button>
      </form>`;
    const f = v.querySelector('#lf');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const pass = val(v, '#a-pass'), err = v.querySelector('#lerr');
      if (!/^\d{8}$/.test(pass)) { err.textContent = 'The password is 8 digits.'; return; }
      const btn = f.querySelector('button'); btn.disabled = true;
      try { await unlockAdmin(pass); toast('Admin unlocked'); }
      catch { err.textContent = 'That password isn’t right.'; btn.disabled = false; v.querySelector('#a-pass').value = ''; }
    });
  }

  function adminSetPass(v, forced) {
    v.innerHTML = `
      ${forced ? '<p class="greet">Admin</p>' : ''}
      <form class="card" id="pf2" novalidate>
        <h2>${forced ? 'Set a new admin password' : 'Change admin password'}</h2>
        <p class="hint">${forced ? 'You’re using the starting password (00000000). Choose your own 8 digits before going further.' : 'Anyone who knows the new password can open Admin. Other admins will need to enter it again.'}</p>
        ${passInput('np1', 'New password (8 digits)')}
        ${passInput('np2', 'Type it again')}
        <p class="err" id="perr"></p>
        <button class="btn full">Save password</button>
        ${forced ? '' : '<p style="text-align:center;margin:10px 0 0"><button type="button" class="link-btn" id="pcancel">Cancel</button></p>'}
      </form>`;
    v.querySelector('#pcancel')?.addEventListener('click', () => { ui.changingPass = false; render(); });
    v.querySelector('#pf2').addEventListener('submit', async (e) => {
      e.preventDefault();
      const a = val(v, '#np1'), b = val(v, '#np2'), err = v.querySelector('#perr');
      if (!/^\d{8}$/.test(a)) { err.textContent = 'Use exactly 8 digits.'; return; }
      if (a === DEFAULT_PASS) { err.textContent = 'Pick something other than 00000000.'; return; }
      if (a !== b) { err.textContent = 'The two passwords don’t match.'; return; }
      try { await changeAdminPass(a); ui.changingPass = false; toast('Admin password saved'); await checkAdmin(); }
      catch (ex) { console.error(ex); err.textContent = 'Couldn’t save. Check your connection and try again.'; }
    });
  }

  function adminPanel(v) {
    if (ui.changingPass) return adminSetPass(v, false);
    const ev = st.ev, s = ev.settings, all = memberList(), signup = ev.phase === 'signup';
    const ready = all.filter((m) => m.ready).length, pulledN = all.filter((m) => m.pulled).length;
    const rules = ruleList();
    const feasible = all.length < 3 || !!drawNames(all.map((m) => ({ uid: m.uid })), blockedPairs());
    v.innerHTML = `
      <p class="greet">Admin</p>
      ${signup ? inviteCard() : ''}
      <section class="card">
        ${holly()}
        <h2>Family (${all.length})</h2>
        <p class="hint">${signup ? `${ready} of ${all.length} have finished their wishlist.` : `${pulledN} of ${all.length} have pulled their slip.`}</p>
        ${all.map((m) => `<div class="member">${mono(m.name)}
          <span class="nm">${esc(m.name)}${m.uid === uid() ? ' (you)' : ''}</span>
          <span class="st">${signup ? (m.ready ? '✓ Ready' : 'Setting up') : (m.pulled ? '✓ Pulled' : 'Not yet')}</span>
          ${signup && m.uid !== uid() && m.uid !== s.organizerUid ? `<button class="icon-btn" data-rm="${esc(m.uid)}" aria-label="Remove ${esc(m.name)}">${ui.armed === 'rm-' + m.uid ? '?' : '✕'}</button>` : ''}</div>`).join('')}
        ${ui.armed?.startsWith('rm-') ? '<p class="hint" style="margin:8px 0 0">Tap ? again to remove them.</p>' : ''}
      </section>

      <section class="card">
        <h2>Draw rules</h2>
        <p class="hint">People in the same rule will never get each other. Use it for spouses, siblings, or anyone who already swaps gifts.</p>
        ${rules.length ? `<div class="rules">${rules.map((r) => `
          <div class="rule">
            <div class="rule-txt"><span class="rule-type">${esc(r.label)}</span><span class="rule-who">${esc(joinNames(r.uids))}</span></div>
            ${signup ? `<button class="icon-btn" data-rule-rm="${esc(r.id)}" aria-label="Remove rule">✕</button>` : ''}
          </div>`).join('')}</div>` : '<p class="empty" style="padding:10px 0 4px">No rules yet. Anyone can get anyone.</p>'}
        ${signup ? `
        <form class="rule-form" id="rf">
          <label>Who are they? <select id="rule-type">${RULE_TYPES.map((t) => `<option>${esc(t)}</option>`).join('')}</select></label>
          <b class="rule-pick-label">Pick 2 or more people</b>
          <div class="pick">${all.map((m) => `<label class="pick-p"><input type="checkbox" id="rp-${esc(m.uid)}" value="${esc(m.uid)}"><span>${mono(m.name, 'sm')}${esc(m.name)}</span></label>`).join('')}</div>
          <p class="err" id="rule-err"></p>
          <button class="btn green full">Add rule</button>
        </form>
        <p class="feasible ${feasible ? 'ok' : 'bad'}">${all.length < 3 ? 'Add at least 3 people to draw names.' : feasible ? '✓ A fair draw is possible with these rules.' : 'These rules leave no possible draw. Remove one.'}</p>` : '<p class="hint" style="margin:10px 0 0">Names are drawn, so rules are locked.</p>'}
      </section>

      ${signup ? `
      <section class="card" style="text-align:center">
        <h2>Draw names</h2>
        <p class="hint">You’re in the draw too: you’ll get someone to buy for and have your own Secret Santa. Everyone, including you, pulls their own slip, so even you won’t see who got who.${rules.length ? ` ${rules.length} rule${rules.length === 1 ? '' : 's'} will be applied.` : ''}</p>
        <p class="err" id="err"></p>
        <button class="btn full" id="fill" ${feasible && all.length >= 3 ? '' : 'disabled'}>${ui.armed === 'fill' ? `${all.length - ready ? `${all.length - ready} still setting up. ` : ''}Tap again to draw` : 'Draw names'}</button>
      </section>` : ''}

      <form class="card" id="sf">
        <h2>Event settings</h2>
        <label>Name <input id="s-name" maxlength="60" value="${esc(s.name)}"></label>
        <div class="row2">
          <label>Budget <input id="s-budget" maxlength="30" value="${esc(s.budget)}"></label>
          <label>Gift day <input id="s-date" type="date" value="${esc(s.date)}"></label>
        </div>
        <button class="btn green small">Save settings</button>
      </form>
      <section class="card">
        <h2>Admin access</h2>
        <p class="hint">Anyone with the 8-digit password can open Admin.</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn ghost small" id="chpass">Change password</button>
          ${isCreator() ? '' : '<button class="btn ghost small" id="lockme">Lock Admin on my account</button>'}
        </div>
      </section>`;

    v.querySelector('#chpass').addEventListener('click', () => { ui.changingPass = true; render(); });
    v.querySelector('#lockme')?.addEventListener('click', async () => {
      await B.set(`adminGrants/${st.eid}/${uid()}`, null);
      st.adminOK = false; render(); toast('Admin locked');
    });
    bindInviteCard(v);
    v.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.rm;
      if (ui.armed !== 'rm-' + id) { ui.armed = 'rm-' + id; render(); return; }
      ui.armed = null;
      await B.set(`events/${st.eid}/members/${id}`, null);
      toast('Removed');
    }));
    v.querySelector('#rf')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const picked = [...v.querySelectorAll('.pick input:checked')].map((x) => x.value);
      const err = v.querySelector('#rule-err');
      if (picked.length < 2) { err.textContent = 'Pick at least 2 people.'; return; }
      const label = v.querySelector('#rule-type').value;
      await B.push(`events/${st.eid}/rules`, { label, members: Object.fromEntries(picked.map((u) => [u, true])), ts: Date.now() });
      v.querySelectorAll('.pick input').forEach((x) => { x.checked = false; });
      toast(`Rule added: ${joinNames(picked)}`);
    });
    v.querySelectorAll('[data-rule-rm]').forEach((b) => b.addEventListener('click', async () => {
      await B.set(`events/${st.eid}/rules/${b.dataset.ruleRm}`, null);
      toast('Rule removed');
    }));
    v.querySelector('#fill')?.addEventListener('click', (e) => drawAll(e.currentTarget, v.querySelector('#err')));
    v.querySelector('#sf').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = val(v, '#s-name') || s.name;
      await B.update({
        [`events/${st.eid}/settings/name`]: name, [`events/${st.eid}/settings/budget`]: val(v, '#s-budget'),
        [`events/${st.eid}/settings/date`]: v.querySelector('#s-date').value, [`eventInfo/${st.eid}/name`]: name,
      });
      toast('Settings saved');
    });
  }

  /* ---------- my list ---------- */
  function myListView(v) {
    const p = st.profiles[uid()] || {};
    v.innerHTML = `
      <section class="card">${holly()}<h2>My wishlist</h2>${wishEditor(wl(uid()))}</section>
      <form class="card" id="hf">
        <label>Notes for your Santa
          <textarea id="p-hints" maxlength="300" placeholder="Sizes, favourite colours, things you don’t want…">${esc(p.hints)}</textarea></label>
        <button class="btn green small">Save notes</button>
      </form>`;
    bindWishEditor(v);
    v.querySelector('#hf').addEventListener('submit', async (e) => {
      e.preventDefault();
      await B.set(`profiles/${st.eid}/${uid()}/hints`, val(v, '#p-hints'));
      toast('Notes saved');
    });
  }

  /* ---------- chat: giftee / my Santa / group ---------- */
  function chatView(v) {
    const drawn = st.ev.phase !== 'signup' && !!st.secret;
    const me = meM(), s = st.secret || {}, a = st.animal;
    const g = members()[s.gifteeUid] || { name: s.gifteeName || 'Your giftee' };
    const canGiftee = drawn && !!me.pulled;
    if ((ui.chatTab === 'giftee' && !canGiftee) || (ui.chatTab === 'santa' && !drawn)) ui.chatTab = 'group';
    const tab = ui.chatTab;
    const { c, u } = unreadCounts();
    store.set(seenKey(tab), c[tab]);
    u[tab] = 0;

    let rows = [], intro = '', send;
    if (tab === 'group') {
      rows = st.lounge.map((m) => ({ mine: a && m.n === a.name, who: m.n, text: m.text, ts: m.ts }));
      intro = a ? `Everyone here goes by a secret animal name. You’re <b>${esc(a.name)}</b>.` : 'Getting your secret name…';
      if (a) send = (text) => B.push(`lounge/${st.eid}`, { n: a.name, e: a.emoji, text, ts: Date.now() });
      else if (st.animalLoaded && !st.claiming) { st.claiming = true; claimAnimal(st.eid).catch(console.error); }
    } else if (tab === 'giftee') {
      rows = msgsOf(st.threads.giftee).map((m) => ({ mine: m.from === 'santa', who: m.from === 'santa' ? 'You' : g.name, text: m.text, ts: m.ts }));
      intro = `${esc(g.name)} sees your messages as coming from “Secret Santa”.`;
      send = (text) => B.push(`threads/${st.eid}/${s.gifteeThread}/messages`, { from: 'santa', text, ts: Date.now() });
    } else {
      rows = msgsOf(st.threads.santa).map((m) => ({ mine: m.from === 'giftee', who: m.from === 'giftee' ? 'You' : 'Secret Santa', text: m.text, ts: m.ts }));
      intro = 'Your Secret Santa can ask you questions here. You won’t see who they are.';
      send = (text) => B.push(`threads/${st.eid}/${s.santaThread}/messages`, { from: 'giftee', text, ts: Date.now() });
    }
    const segs = [['giftee', canGiftee ? g.name : 'Your giftee', !canGiftee], ['santa', 'Your Santa', !drawn], ['group', 'Group', false]];
    v.innerHTML = `
      <section class="card">
        <div class="ctabs" role="tablist">${segs.map(([k, l, off]) => `<button data-go="chats" data-tab="${k}" class="${tab === k ? 'on' : ''}" ${off ? 'disabled' : ''}>${esc(l)}<span class="badge">${u[k] || ''}</span></button>`).join('')}</div>
        <p class="hint" style="margin:0 2px 4px">${intro} <span class="egg">Psst: type “ho ho ho”.</span></p>
        <div class="msgs" id="msgs-${tab}">${rows.length ? threadHtml(rows)
          : `<p class="empty">${tab === 'group' ? 'No messages yet. Say hello!' : tab === 'giftee' ? `Say hi to ${esc(g.name)}. They won’t know it’s you.` : 'No messages from your Santa yet.'}</p>`}</div>
        ${send ? `<form class="composer" id="comp"><input id="msg-${tab}" maxlength="500" autocomplete="off" aria-label="Message" placeholder="Write a message"><button class="btn">Send</button></form>` : ''}
        ${!drawn ? '<p class="hint" style="margin:10px 0 0">Private chats with your giftee and your Santa open after names are drawn.</p>' : ''}
      </section>`;
    if (send) bindComposer(v, `msg-${tab}`, send);
  }

  function dayLabel(ts) {
    const d = new Date(ts), t = new Date(); t.setHours(0, 0, 0, 0);
    const diff = Math.round((t - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    return diff === 0 ? 'Today' : diff === 1 ? 'Yesterday' : d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function threadHtml(rows) {
    let out = '', lastDay = '', prev = null;
    rows.forEach((r, i) => {
      const day = dayLabel(r.ts);
      if (day !== lastDay) { out += `<div class="day">${esc(day)}</div>`; lastDay = day; prev = null; }
      const next = rows[i + 1];
      const first = !prev || prev.who !== r.who || r.ts - prev.ts > 5 * 60000;
      const last = !next || next.who !== r.who || next.ts - r.ts > 5 * 60000 || dayLabel(next.ts) !== day;
      out += `<div class="msg ${r.mine ? 'me' : ''} ${first ? 'first' : ''} ${last ? 'last' : ''}">
        ${first && !r.mine ? `<span class="w">${esc(r.who)}</span>` : ''}
        <div class="bub">${esc(r.text)}</div>
        ${last ? `<span class="t">${new Date(r.ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>` : ''}</div>`;
      prev = r;
    });
    return out;
  }

  function bindComposer(v, inputId, send) {
    const inp = v.querySelector('#' + inputId); if (!inp) return;
    v.querySelector('#comp').addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = inp.value.trim().slice(0, 500); if (!text) return;
      inp.value = '';
      ui.sent = true;
      if (SNOW_WORDS.test(text)) snowBurst();
      try { await send(text); } catch (ex) {
        console.error(ex);
        const cur = document.getElementById(inputId);
        if (cur) { cur.value = text; cur.placeholder = 'Not sent. Check your connection and try again.'; }
      }
    });
  }

  /* ---------- me: account ---------- */
  function meView(v) {
    v.innerHTML = `
      <section class="card">
        <div class="me-head">${mono(st.user.name, 'lg')}<div><h2 style="margin:0">${esc(st.user.name)}</h2><p class="hint" style="margin:0">${esc(B.email())}</p></div></div>
        ${st.animal ? `<p class="hint" style="margin:0">In the group chat you’re <b>${esc(st.animal.name)}</b>. Keep it secret.</p>` : ''}
      </section>
      <button class="btn ghost full" id="logout" style="background:#fff">Log out</button>`;
    v.querySelector('#logout').addEventListener('click', () => { ui.authTab = 'login'; B.signOut(); });
  }

  /* ======================= playground bar ======================= */
  function renderBar() {
    const bar = document.getElementById('pg');
    if (!playground || !bar) return;
    const accts = Object.values(B.accounts()).sort((x, y) => (x.uid < y.uid ? -1 : 1));
    bar.hidden = false;
    bar.innerHTML = `
      <span>🎮 <b>Playground</b> · logged in as</span>
      <select id="pg-who" aria-label="Switch family member"><option value="">— logged out —</option>
        ${accts.map((a) => `<option value="${esc(a.uid)}" ${a.uid === uid() ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
      ${accts.length ? '' : '<button id="pg-sample">✨ Sample family</button>'}
      ${accts.length ? `<button id="pg-reset">${ui.armed === 'reset' ? 'Erase everything? Tap again' : 'Start over'}</button>` : ''}`;
    bar.querySelector('#pg-who').addEventListener('change', (e) => { ui.view = 'home'; if (e.target.value) B.switchTo(e.target.value); else B.signOut(); });
    bar.querySelector('#pg-sample')?.addEventListener('click', sampleFamily);
    bar.querySelector('#pg-reset')?.addEventListener('click', () => {
      if (ui.armed !== 'reset') { ui.armed = 'reset'; renderBar(); return; }
      ui.armed = null; ui.authTab = 'signup';
      Object.keys(localStorage).filter((k) => k.startsWith('ss-')).forEach((k) => store.del(k));
      B.reset();
      toast('Fresh start ✨');
    });
  }

  async function sampleFamily() {
    const fam = [
      ['Ali', 'Tan family', '🎅', 'Shirt L. Loves badminton and gadgets. No more socks please!', [['Wireless earbuds', 'https://shopee.com.my/'], ['Badminton grip tape'], ['Nice coffee beans']]],
      ['Siti', 'Tan family', '🤶', 'Into plants and baking. Not a fan of glittery things.', [['Small succulent set'], ['Silicone baking mats', 'https://www.lazada.com.my/'], ['Asian desserts cookbook']]],
      ['Mei', 'Lim family', '🧝', 'Loves drawing, cats and bubble tea.', [['Watercolour pencils'], ['Cat-shaped mug'], ['Bubble tea voucher']]],
      ['Jason', 'Lim family', '🦊', 'Football, coffee and Lego. Shirt XL.', [['Lego Technic car'], ['Pour-over coffee kit']]],
      ['Grandma Rose', '', '🍪', 'Gardening and jigsaw puzzles. Keep it simple!', [['1000-piece jigsaw puzzle'], ['Gardening gloves'], ['A framed family photo']]],
      ['Uncle Raj', '', '🐻‍❄️', 'Cricket, spicy snacks and karaoke.', [['Bluetooth karaoke mic'], ['Spicy snack hamper']]],
    ];
    const eid = rid(9), code = rid(6), now = Date.now();
    const d = new Date(); d.setDate(d.getDate() + 19);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const animals = shuffle(ANIMAL_ADJ.flatMap((x) => ANIMALS.map(([e, n]) => ({ name: `${x} ${n}`, emoji: e }))));
    const uids = [];
    for (const [name] of fam) {
      const email = `${name.toLowerCase().replace(/\s+/g, '.')}@family.test`;
      uids.push((await B.signUp(name, email, '123456')).uid);
    }
    const u = {
      [`events/${eid}`]: {
        settings: { name: `Family Secret Santa ${YEAR}`, budget: 'RM 50', date, note: '', organizerUid: uids[0], organizerName: 'Ali', adminPassChanged: false },
        phase: 'signup', createdAt: now,
        members: Object.fromEntries(fam.map(([name, , avatar], i) => [uids[i], { name, avatar, ready: true, pulled: false, joinedAt: now + i }])),
      },
      [`invites/${eid}/code`]: code, [`adminPass/${eid}`]: DEFAULT_PASS, [`eventInfo/${eid}`]: { name: `Family Secret Santa ${YEAR}`, organizerName: 'Ali' },
    };
    fam.forEach(([name], i) => {
      if (i === 0) return;
      const email = `${name.toLowerCase().replace(/\s+/g, '.')}@family.test`;
      u[`invites/${eid}/people/${emailKey(email)}`] = { name, email, invitedAt: now + i, sentAt: now + i, joinedUid: uids[i] };
    });
    u[`invites/${eid}/people/${emailKey('auntie.lin@family.test')}`] = { name: 'Auntie Lin', email: 'auntie.lin@family.test', invitedAt: now + 9 };
    u[`events/${eid}`].rules = {
      r1: { label: 'Spouses', members: { [uids[0]]: true, [uids[1]]: true }, ts: now },
      r2: { label: 'Siblings', members: { [uids[2]]: true, [uids[3]]: true }, ts: now },
    };
    fam.forEach(([, household, , hints, wishes], i) => {
      u[`userEvents/${uids[i]}/${eid}`] = now;
      u[`profiles/${eid}/${uids[i]}`] = { hints };
      u[`animals/${eid}/${uids[i]}`] = animals[i];
      u[`animalTaken/${eid}/${animals[i].name}`] = true;
      wishes.forEach(([text, link], k) => { u[`wishlists/${eid}/${uids[i]}/w${now}${k}`] = { text, link: link || '', ts: now + k }; });
    });
    u[`lounge/${eid}/a${now}`] = { n: animals[4].name, e: animals[4].emoji, text: 'Ho ho ho! Who’s excited? 🎄', ts: now - 600000 };
    u[`lounge/${eid}/b${now}`] = { n: animals[5].name, e: animals[5].emoji, text: 'Me!! Already know what I’m buying 😏', ts: now - 300000 };
    await B.update(u);
    ui.nextView = 'admin';
    B.switchTo(uids[0]);
    toast('Sample family added. You’re Ali, the organizer.');
  }

  render();
}

export function showFatal(e) {
  const app = document.getElementById('app');
  const msg = e?.code === 'auth/invalid-api-key' || /api-key/i.test(e?.message || '')
    ? 'The Firebase config in config.js looks wrong. Copy it again from the Firebase console.'
    : 'Couldn’t connect to the Secret Santa database. Check your internet and refresh.';
  app.innerHTML = `<section class="card" style="text-align:center"><h2>Can’t connect</h2><p>${msg}</p></section>`;
}
