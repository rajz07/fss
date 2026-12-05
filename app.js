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

  function dateLabel(s) {
    if (!s) return '';
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(y, m - 1, d), today = new Date(); today.setHours(0, 0, 0, 0);
    const days = Math.round((dt - today) / 86400000);
    const pretty = dt.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
    if (days > 1) return `📅 ${pretty} · ${days} days to go`;
    if (days === 1) return '📅 Tomorrow!';
    if (days === 0) return '🎉 Gift day is today!';
    return `📅 Was ${pretty}`;
  }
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
    const cs = ['#c0392b', '#f4c542', '#1e6b45', '#ffffff', '#e67e22'];
    for (let i = 0; i < 90; i++) {
      const c = document.createElement('div');
      c.className = 'confetti';
      c.style.cssText = `left:${Math.random() * 100}vw;background:${cs[i % 5]};animation-delay:${Math.random() * .6}s;animation-duration:${2.2 + Math.random() * 1.6}s;border-radius:${Math.random() > .5 ? '50%' : '2px'}`;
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

  /* ======================= names & draw ======================= */
  const CODE_ADJ = ['Sneaky', 'Sparkly', 'Cozy', 'Twinkly', 'Giggly', 'Mysterious', 'Cheeky', 'Glittery', 'Toasty', 'Whimsical', 'Sugary', 'Dashing'];
  const CODE_NOUN = ['Gingerbread', 'Candy Cane', 'Snowflake', 'Mitten', 'Nutcracker', 'Pudding', 'Sleigh', 'Pinecone', 'Cocoa', 'Jingle Bell', 'Marshmallow', 'Snow Globe'];
  const ANIMAL_ADJ = ['Frosty', 'Jolly', 'Merry', 'Snowy', 'Tinsel', 'Fluffy', 'Jingly', 'Sleepy', 'Bouncy', 'Sparkle', 'Cocoa', 'Velvet'];
  const ANIMALS = [['🦌', 'Reindeer'], ['🐧', 'Penguin'], ['🐻‍❄️', 'Polar Bear'], ['🦉', 'Snowy Owl'], ['🦊', 'Arctic Fox'], ['🐕', 'Husky'], ['🐦', 'Robin'], ['🫎', 'Moose'], ['🦭', 'Seal'], ['🐇', 'Snow Hare'], ['🐿️', 'Squirrel'], ['🐑', 'Woolly Lamb']];
  const AVATARS = ['🎅', '🤶', '🧝', '⛄', '🦌', '🐧', '🍪', '🎄', '⭐', '🐻‍❄️', '🦊', '🧸'];
  const QUESTIONS = ['What’s your favourite colour these days?', 'Coffee, tea or hot chocolate? ☕', 'What’s something you’ve wanted for ages?', 'Any new hobbies this year?', 'Sweet or savoury snacks? 🍫', 'What’s your comfort movie?', 'Useful gifts or fun gifts?', 'Anything you definitely DON’T want? 😅', 'Books, games or gadgets?', 'What would your perfect Saturday be?'];
  const EMOJIS = ['🎄', '😂', '🤫', '👀', '🎁', '❤️', '🙏'];

  function drawNames(people) { // [{uid, household}] -> {giverUid: receiverUid} | null
    const n = people.length, norm = (s) => (s || '').trim().toLowerCase();
    const can = (g, r) => g !== r && !(norm(people[g].household) && norm(people[g].household) === norm(people[r].household));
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
    lounge: '<path d="M12 2 6 10h3l-4 6h5v5h4v-5h5l-4-6h3z"/>',
    org: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>',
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
  const isOrg = () => st.ev?.settings?.organizerUid === uid();
  const wl = (id) => Object.entries(st.wishes[id] || {}).map(([k, v]) => ({ id: k, ...v })).sort((a, b) => a.ts - b.ts);
  const msgsOf = (t) => Object.entries(t?.messages || {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, m]) => m);
  const seenKey = (k) => `ss-seen-${uid()}-${st.eid}-${k}`;

  /* ======================= data loading ======================= */
  let authGen = 0;
  B.onUser(async (u) => {
    const gen = ++authGen;
    ui.chatTab = 'giftee'; ui.armed = null;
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
    const [info, already] = await Promise.all([
      B.get(`eventInfo/${eid}`).catch(() => null),
      B.get(`userEvents/${uid()}/${eid}`).catch(() => null),
    ]);
    if (already) { session.del('ss-join'); return openEvent(eid); }
    st.join.info = info;
    if (!info) st.join.error = 'This invite link doesn’t work. Ask your organizer to send it again.';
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
      if (v && v.settings?.organizerUid === me && !st.inviteWatched) { st.inviteWatched = true; watch(`invites/${eid}`, (x) => { st.invite = x; render(); }); }
      render();
    });
    st.inviteWatched = false;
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
    else if (st.mode === 'loading' || (st.mode === 'event' && !st.ev)) $app.innerHTML = '<p class="loading">🎄 Loading…</p>';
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
  function go(v, tab) { ui.view = v; if (tab) ui.chatTab = tab; ui.armed = null; render(); }
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    if (g) { e.preventDefault(); go(g.dataset.go, g.dataset.tab); }
  });

  /* ---------- 1. login / sign up ---------- */
  function authView() {
    const t = ui.authTab;
    const joining = session.get('ss-join');
    $app.innerHTML = `
      <header class="hero"><div class="big">🎅</div><h1>Family Secret Santa</h1>
        <p>${joining ? 'You’ve been invited! Log in or create an account to join.' : 'Log in to see your wishlist, pull your slip and chat in secret.'}</p></header>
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
          <button class="btn full ${t === 'signup' ? 'green' : ''}" id="a-go">${t === 'login' ? 'Log in' : t === 'signup' ? 'Create my account 🎄' : 'Send reset link'}</button>
          <p style="text-align:center;margin:14px 0 0">
            ${t === 'login' ? '<button type="button" class="link-btn" data-at="reset">Forgot your password?</button>' : ''}
            ${t === 'reset' ? '<button type="button" class="link-btn" data-at="login">← Back to log in</button>' : ''}
          </p>
          ${playground && t !== 'reset' ? '<p class="hint" style="text-align:center;margin:12px 0 0">🎮 Playground: tap ✨ Sample family in the yellow bar to skip ahead.</p>' : ''}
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
        else { await B.resetPassword(email); toast(playground ? 'In the real app, a reset email would be sent 📧' : 'Check your email for the reset link 📧'); ui.authTab = 'login'; render(); }
      } catch (ex) { err.textContent = authError(ex); btn.disabled = false; }
    });
  }

  /* ---------- join via invite link ---------- */
  function joinView() {
    const j = st.join;
    $app.innerHTML = `
      <header class="hero"><div class="big">🎟️</div><h1>${j.info ? esc(j.info.name) : 'You’re invited!'}</h1>
        ${j.info ? `<p>${esc(j.info.organizerName)} invited you to the family Secret Santa.</p>` : ''}</header>
      <section class="card tag" style="text-align:center">
        ${j.error ? `<p class="err">${esc(j.error)}</p><button class="btn ghost small" id="j-cancel">Continue without joining</button>`
          : !j.info ? '<p class="loading" style="color:var(--muted);padding:20px 0">Checking your invite…</p>'
          : `<p style="margin-top:0">You’ll join as <b>${esc(st.user.name)}</b>.</p>
             <p class="err" id="err"></p>
             <button class="btn full green" id="j-go">Join the Secret Santa 🎄</button>
             <p style="margin:12px 0 0"><button class="link-btn" id="j-cancel">Not now</button></p>`}
      </section>`;
    $app.querySelector('#j-cancel')?.addEventListener('click', () => { session.del('ss-join'); route(); });
    $app.querySelector('#j-go')?.addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      try {
        await B.set(`events/${j.eid}/members/${uid()}`, { name: st.user.name, avatar: pick(AVATARS), ready: false, pulled: false, code: j.inv, joinedAt: Date.now() });
        await B.set(`userEvents/${uid()}/${j.eid}`, Date.now());
        await claimAnimal(j.eid);
        session.del('ss-join');
        confetti();
        openEvent(j.eid);
      } catch (ex) {
        console.error(ex);
        $app.querySelector('#err').textContent = 'Couldn’t join. Sign-ups may be closed (the hat is already filled), or the link is out of date.';
        e.currentTarget.disabled = false;
      }
    });
  }

  /* ---------- no event yet: start one ---------- */
  function noEventView() {
    const d = new Date(); d.setDate(d.getDate() + 19);
    $app.innerHTML = `
      <header class="hero"><div class="big">🎅</div><h1>Hi ${esc(st.user.name)}!</h1>
        <p>You’re not in a Secret Santa yet.</p></header>
      <section class="card" style="text-align:center">
        <div style="font-size:40px">📩</div>
        <p style="margin:6px 0 0"><b>Joining your family’s?</b> Open the invite link your organizer shared (for example in the family WhatsApp group).</p>
      </section>
      <form class="card" id="cf">
        <h2>Or start a new one</h2>
        <p class="hint">You’ll be the organizer. Next you’ll get an invite link to share with the family.</p>
        <label>Event name <input id="c-name" name="name" maxlength="60" value="Family Secret Santa ${YEAR}"></label>
        <div class="row2">
          <label>Budget <input id="c-budget" name="budget" maxlength="30" value="RM 50"></label>
          <label>Gift exchange date <input id="c-date" name="date" type="date"></label>
        </div>
        <label>Note for everyone (optional) <textarea id="c-note" name="note" maxlength="300" placeholder="e.g. Homemade gifts get bonus points! 🍪"></textarea></label>
        <p class="err" id="err"></p>
        <button class="btn full">Create Secret Santa 🎩</button>
      </form>`;
    const f = $app.querySelector('#cf');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = Object.fromEntries(new FormData(f));
      const btn = f.querySelector('button.full'); btn.disabled = true;
      const eid = rid(9), code = rid(6), me = uid(), now = Date.now();
      const settings = { name: v.name.trim() || `Family Secret Santa ${YEAR}`, budget: v.budget.trim(), date: v.date, note: v.note.trim(), organizerUid: me, organizerName: st.user.name };
      try {
        await B.set(`events/${eid}`, { settings, phase: 'signup', createdAt: now, members: { [me]: { name: st.user.name, avatar: pick(AVATARS), ready: false, pulled: false, joinedAt: now } } });
        await B.update({
          [`invites/${eid}`]: { code },
          [`eventInfo/${eid}`]: { name: settings.name, organizerName: st.user.name },
          [`userEvents/${me}/${eid}`]: now,
        });
        await claimAnimal(eid);
        confetti();
        openEvent(eid);
        toast('Created! Set up your profile, then share the invite 👑');
      } catch (ex) {
        console.error(ex);
        $app.querySelector('#err').textContent = 'Couldn’t create it. Check your connection and the Firebase rules (see README).';
        btn.disabled = false;
      }
    });
  }

  /* ---------- event shell ---------- */
  function eventView() {
    const me = meM();
    if (!me) {
      $app.innerHTML = `<section class="card" style="text-align:center"><div style="font-size:48px">🤔</div><h2>You’re not in this Secret Santa anymore</h2>
        <p class="hint">The organizer may have removed you. Ask them for a new invite link.</p><button class="btn ghost small" id="x">Log out</button></section>`;
      $app.querySelector('#x').addEventListener('click', () => B.signOut());
      return;
    }
    if (!st.profiles[uid()]) return profileView(true, $app);
    if (!me.ready) return wishlistView(true, $app);

    const sn = (k) => store.get(seenKey(k), 0);
    const cG = msgsOf(st.threads.giftee).filter((m) => m.from === 'giftee').length;
    const cS = msgsOf(st.threads.santa).filter((m) => m.from === 'santa').length;
    const cL = st.lounge.filter((m) => m.n !== st.animal?.name).length;
    const unreadChats = Math.max(0, cG - sn('giftee')) + Math.max(0, cS - sn('santa'));
    const unreadLounge = Math.max(0, cL - sn('lounge'));
    const tabs = [['home', 'Home', ''], ['wish', 'Wishlist', ''], ['chats', 'Chats', unreadChats || ''], ['lounge', 'Lounge', unreadLounge || '']];
    if (isOrg()) tabs.push(['org', 'Organizer', '']);
    if (ui.view !== 'me' && !tabs.some(([k]) => k === ui.view)) ui.view = 'home';
    const s = st.ev.settings;
    $app.innerHTML = `
      <header class="topbar">
        <div class="tb-title"><span class="tb-event">${esc(s.name)}</span><span class="tb-sub">${esc(subline(s))}</span></div>
        <button class="tb-me ${ui.view === 'me' ? 'on' : ''}" data-go="me" aria-label="Your profile">${me.avatar}</button>
      </header>
      <div id="view"></div>
      <nav class="tabbar" aria-label="Sections">${tabs.map(([k, l, b]) => `<button data-go="${k}" class="${ui.view === k ? 'on' : ''}" aria-current="${ui.view === k ? 'page' : 'false'}">${icon(k)}<span>${l}</span><span class="badge">${b}</span></button>`).join('')}</nav>`;
    const v = $app.querySelector('#view');
    ({ home: homeView, wish: (x) => wishlistView(false, x), chats: chatsView, lounge: loungeView, org: orgView, me: (x) => profileView(false, x) })[ui.view](v);
  }

  function subline(s) {
    const parts = [];
    if (s.budget) parts.push(`${s.budget} budget`);
    if (s.date) {
      const [y, m, d] = s.date.split('-').map(Number);
      const t = new Date(); t.setHours(0, 0, 0, 0);
      const days = Math.round((new Date(y, m - 1, d) - t) / 86400000);
      parts.push(days > 1 ? `${days} days to gift day` : days === 1 ? 'gift day is tomorrow' : days === 0 ? 'gift day is today 🎉' : 'gift day has passed');
    }
    return parts.length ? parts.join(', ') : 'Secret Santa';
  }
  function eventHeader() {
    const s = st.ev.settings;
    return `<header class="hero"><h1>${esc(s.name)}</h1><div class="pills">
      ${s.budget ? `<span class="pill">💰 Budget: ${esc(s.budget)}</span>` : ''}
      ${s.date ? `<span class="pill">${esc(dateLabel(s.date))}</span>` : ''}</div></header>`;
  }

  /* ---------- 2. profile (+ account) ---------- */
  function profileView(onboarding, target) {
    const me = meM(), p = st.profiles[uid()] || {}, locked = st.ev.phase !== 'signup';
    const households = [...new Set(Object.values(st.profiles).map((x) => x.household).filter(Boolean))];
    target.innerHTML = `
      ${onboarding ? `<header class="hero"><div class="big">${me.avatar}</div><h1>Welcome, ${esc(me.name)}!</h1><p>Let’s set you up so your Secret Santa knows what you like.</p></header>` : ''}
      <form class="card" id="pf">
        ${onboarding ? '<span class="step">Step 1 of 2 · Your profile</span>' : ''}
        <h2>Your profile</h2>
        <b style="font-size:14px">Pick an avatar</b>
        <div class="avatar-pick">${AVATARS.map((a, i) => `<label><input type="radio" id="av-${i}" name="avatar" value="${a}" ${a === me.avatar ? 'checked' : ''}><span>${a}</span></label>`).join('')}</div>
        <label>Household (optional)
          <input id="p-hh" name="household" maxlength="30" value="${esc(p.household)}" placeholder="e.g. Tan family" list="hh" ${locked ? 'disabled' : ''}>
        </label>
        <datalist id="hh">${households.map((h) => `<option value="${esc(h)}">`).join('')}</datalist>
        <p class="hint">${locked ? 'The hat is filled, so households are locked.' : 'People in the same household never draw each other. Use the exact same spelling.'}</p>
        <div class="row2">
          <label>Favourite colour <input id="p-col" name="colour" maxlength="40" value="${esc(p.colour)}" placeholder="e.g. Forest green"></label>
          <label>Sizes <input id="p-size" name="sizes" maxlength="60" value="${esc(p.sizes)}" placeholder="e.g. Shirt M, shoe 41"></label>
        </div>
        <label>I love… <textarea id="p-like" name="likes" maxlength="200" placeholder="e.g. Board games, matcha, anything cats">${esc(p.likes)}</textarea></label>
        <label>Please, no… <textarea id="p-dis" name="dislikes" maxlength="200" placeholder="e.g. Scented candles, more mugs">${esc(p.dislikes)}</textarea></label>
        <p class="err" id="err"></p>
        <button class="btn full ${onboarding ? '' : 'green'}">${onboarding ? 'Next: my wishlist →' : 'Save profile'}</button>
      </form>
      ${onboarding ? '' : `
      <section class="card">
        <h2>Account</h2>
        <p style="margin:0 0 4px">Logged in as <b>${esc(st.user.name)}</b></p>
        <p class="hint">${esc(B.email())}</p>
        ${st.animal ? `<p class="hint">In the Elf Lounge you’re <b>${st.animal.emoji} ${esc(st.animal.name)}</b>. Shh! 🤫</p>` : ''}
        ${st.eids.length > 1 ? `<label>Switch Secret Santa <select id="p-ev">${st.eids.map((id) => `<option value="${esc(id)}" ${id === st.eid ? 'selected' : ''}>${id === st.eid ? esc(st.ev.settings.name) : 'Another Secret Santa'}</option>`).join('')}</select></label>` : ''}
        <button class="btn ghost small" id="logout">Log out</button>
      </section>`}`;
    const f = target.querySelector('#pf');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f));
      const prof = { household: locked ? (p.household || '') : (d.household || '').trim(), colour: d.colour.trim(), sizes: d.sizes.trim(), likes: d.likes.trim(), dislikes: d.dislikes.trim() };
      try {
        await B.update({ [`profiles/${st.eid}/${uid()}`]: prof, [`events/${st.eid}/members/${uid()}/avatar`]: d.avatar || me.avatar });
        if (!onboarding) toast('Profile saved ✓');
      } catch (ex) { console.error(ex); target.querySelector('#err').textContent = 'Couldn’t save. Check your connection.'; }
    });
    target.querySelector('#logout')?.addEventListener('click', () => B.signOut());
    target.querySelector('#p-ev')?.addEventListener('change', (e) => openEvent(e.target.value));
  }

  /* ---------- 3. my wishlist ---------- */
  const stars = (n) => '⭐'.repeat(n || 1);
  function wishlistView(onboarding, target) {
    const items = wl(uid()), s = st.ev.settings;
    target.innerHTML = `
      ${onboarding ? `<header class="hero"><div class="big">📝</div><h1>Your ${YEAR} wishlist</h1><p>Your Secret Santa sees this after they pull your name.</p></header>` : ''}
      <section class="card">
        ${onboarding ? '<span class="step">Step 2 of 2 · Your wishlist</span>' : ''}
        <h2>My ${YEAR} wishlist</h2>
        <p class="hint">Add a few ideas at different prices.${s.budget ? ` The budget is ${esc(s.budget)}.` : ''} You can change it anytime; your Santa sees updates straight away.</p>
        <div id="list">${items.length ? items.map((it) => `
          <div class="wish">
            <span class="stars" title="${['', 'Nice to have', 'Really want', 'Dream gift'][it.stars] || ''}">${stars(it.stars)}</span>
            <div class="body"><span>${esc(it.text)}</span>${it.link ? `<br><a href="${esc(it.link)}" target="_blank" rel="noopener">${esc(safeHost(it.link))} ↗</a>` : ''}</div>
            <button class="icon-btn" data-del="${esc(it.id)}" aria-label="Remove ${esc(it.text)}">✕</button>
          </div>`).join('') : '<p class="empty">Nothing here yet. What would make you smile this Christmas? 🎁</p>'}</div>
        <form class="addwish" id="add">
          <input id="w-text" name="text" maxlength="100" placeholder="e.g. Cosy wool socks" aria-label="Wish">
          <select id="w-stars" name="stars" aria-label="How much you want it"><option value="1">⭐ Nice</option><option value="2" selected>⭐⭐ Really want</option><option value="3">⭐⭐⭐ Dream</option></select>
          <input id="w-link" name="link" class="full" type="text" inputmode="url" autocapitalize="off" maxlength="300" placeholder="Link (optional), e.g. shopee.com.my/…" aria-label="Link">
          <button class="btn green full">+ Add to my wishlist</button>
        </form>
        <p class="err" id="err"></p>
        ${onboarding ? `<button class="btn full" id="done" ${items.length ? '' : 'disabled'}>Finish & go to my dashboard 🎄</button>` : ''}
      </section>`;
    target.querySelector('#add').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = target.querySelector('#err');
      const text = target.querySelector('#w-text').value.trim();
      let link = target.querySelector('#w-link').value.trim();
      if (!text) { err.textContent = 'Type what you’d like first.'; return; }
      if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
      try { if (link) new URL(link); } catch { err.textContent = 'That link doesn’t look right.'; return; }
      target.querySelector('#w-text').value = ''; target.querySelector('#w-link').value = '';
      try {
        await B.push(`wishlists/${st.eid}/${uid()}`, { text: text.slice(0, 100), link, stars: +target.querySelector('#w-stars').value, ts: Date.now() });
        document.getElementById('w-text')?.focus();
      } catch (ex) { console.error(ex); err.textContent = 'Couldn’t save. Check your connection.'; }
    });
    target.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => B.set(`wishlists/${st.eid}/${uid()}/${b.dataset.del}`, null)));
    target.querySelector('#done')?.addEventListener('click', async () => {
      await B.set(`events/${st.eid}/members/${uid()}/ready`, true);
      confetti();
      if (isOrg()) { ui.view = 'org'; toast('All set! Now invite the family 👑'); }
    });
  }

  /* ---------- 4 & 5. home: hat, match, their wishlist ---------- */
  function homeView(v) {
    const ev = st.ev, all = memberList(), me = meM();
    let html = '';
    if (ev.phase === 'signup') {
      const ready = all.filter((m) => m.ready).length;
      html += `
        <section class="card">
          <h2>Who’s in</h2>
          <p class="hint">${all.length} joined · ${ready} wishlist${ready === 1 ? '' : 's'} ready</p>
          ${all.map((m) => `<div class="member"><span class="av">${m.avatar}</span><span class="nm">${esc(m.name)}${m.uid === uid() ? ' (you)' : ''} ${m.uid === ev.settings.organizerUid ? '<span class="crown">👑 organizer</span>' : ''}</span>
            <span class="st">${m.ready ? '✅ ready' : '✏️ setting up'}</span></div>`).join('')}
        </section>
        <section class="card" style="text-align:center"><div style="font-size:56px">⏳</div>
          ${isOrg() ? '<p style="margin:6px 0 12px">When everyone’s in, fill the hat from your organizer tab.</p><button class="btn small" data-go="org">👑 Go to organizer tab</button>'
            : `<p style="margin:6px 0 0">Waiting for <b>${esc(ev.settings.organizerName)}</b> to fill the hat with names…</p>`}
        </section>`;
    } else if (!me.pulled || !st.secret) {
      html += `
        <section class="card" style="text-align:center">
          <h2>The hat is full!</h2>
          <p class="hint" style="margin:0">Make sure nobody’s peeking, then tap the hat to pull your slip.</p>
          <button class="stage" id="stage" aria-label="Pull your slip from the hat"><span class="slip">?</span>${HAT}</button>
          <p class="tap">👆 Tap the hat</p>
        </section>` + progressCard();
    } else {
      const s = st.secret, g = members()[s.gifteeUid] || { name: s.gifteeName, avatar: '🎁' }, gp = st.profiles[s.gifteeUid] || {};
      const items = wl(s.gifteeUid), res = st.reserved;
      const facts = [['🎨 Favourite colour', gp.colour], ['📏 Sizes', gp.sizes], ['❤️ Loves', gp.likes, 1], ['🙅 Please, no', gp.dislikes, 1]].filter((f) => f[1]);
      html += `
        <section class="card match tag">
          <p class="to">You’re the Secret Santa for</p>
          <div class="who">${esc(g.name)}</div>
          <div class="av lg" style="margin:16px auto 4px">${g.avatar}</div>
          <p class="codename">Your secret codename is <b>🎅 ${esc(s.codename)}</b>.<br>When you chat, ${esc(g.name)} only sees this name.</p>
          ${ev.settings.note ? `<blockquote style="text-align:left">📝 ${esc(ev.settings.note)}</blockquote>` : ''}
          ${facts.length ? `<div class="facts">${facts.map(([k, val, w]) => `<div class="fact ${w ? 'wide' : ''}"><b>${k}</b>${esc(val)}</div>`).join('')}</div>` : ''}
        </section>
        <section class="card">
          <h2>${esc(g.name)}’s wishlist</h2>
          <p class="hint">Tick what you’re buying. Only you can see your ticks 🤫</p>
          ${items.length ? items.map((it) => `
            <div class="wish ${res[it.id] ? 'got' : ''}">
              <span class="stars">${stars(it.stars)}</span>
              <div class="body"><span>${esc(it.text)}</span>${it.link ? `<br><a href="${esc(it.link)}" target="_blank" rel="noopener">${esc(safeHost(it.link))} ↗</a>` : ''}
                <label class="tick"><input type="checkbox" id="r-${esc(it.id)}" data-res="${esc(it.id)}" ${res[it.id] ? 'checked' : ''}> I’m getting this</label></div>
            </div>`).join('') : `<p class="empty">${esc(g.name)} hasn’t added anything yet. Ask them in the chat!</p>`}
          <button class="btn green full" data-go="chats" data-tab="giftee" style="margin-top:12px">💬 Chat with ${esc(g.name)} as ${esc(s.codename)}</button>
        </section>` + progressCard();
    }
    const last = st.lounge.slice(-2);
    html += `
      <section class="card">
        <h2>Elf Lounge</h2>
        <p class="hint">The family group chat, where everyone is a secret Christmas animal.</p>
        ${last.map((m) => `<div class="member"><span class="av">${m.e}</span><span class="nm" style="font-weight:400"><b>${esc(m.n)}:</b> ${esc(m.text)}</span></div>`).join('')}
        <button class="btn ghost small" data-go="lounge" style="margin-top:10px">Open the Elf Lounge →</button>
      </section>`;
    v.innerHTML = html;
    v.querySelector('#stage')?.addEventListener('click', async (e) => {
      const stg = e.currentTarget;
      if (stg.classList.contains('pulling')) return;
      if (!st.secret) { toast('Hmm, your slip isn’t ready yet. Try again in a moment.'); return; }
      stg.classList.add('pulling');
      await sleep(1900);
      await B.set(`events/${st.eid}/members/${uid()}/pulled`, true);
      confetti();
    });
    v.querySelectorAll('[data-res]').forEach((c) => c.addEventListener('change', () => B.set(`reserved/${st.eid}/${uid()}/${c.dataset.res}`, c.checked || null)));
  }
  function progressCard() {
    const all = memberList(), n = all.filter((m) => m.pulled).length;
    return `<section class="card">
      <h2>Slips pulled</h2>
      <p class="hint" style="margin:0">${n} of ${all.length} family members have pulled their slip</p>
      <div class="bar"><i style="width:${Math.round(n / Math.max(1, all.length) * 100)}%"></i></div>
      <div class="avatars">${all.map((m) => `<span class="av ${m.pulled ? '' : 'dim'}" title="${esc(m.name)}${m.pulled ? ' has pulled' : ' hasn’t pulled yet'}">${m.avatar}</span>`).join('')}</div>
    </section>`;
  }

  /* ---------- 6. secret 1-to-1 chats ---------- */
  function chatsView(v) {
    const s = st.secret;
    if (st.ev.phase === 'signup' || !s) {
      v.innerHTML = `<section class="card" style="text-align:center"><div style="font-size:56px">💬</div><h2>Chats open after the draw</h2>
        <p class="hint" style="margin:0">Once the hat is filled, you can chat secretly with your giftee, and your Santa can chat with you.</p>
        <p style="margin:14px 0 0"><button class="btn ghost small" data-go="lounge">Meanwhile, visit the Elf Lounge →</button></p></section>`;
      return;
    }
    const tab = ui.chatTab, me = meM();
    const g = members()[s.gifteeUid] || { name: s.gifteeName };
    const pulledMe = !!me.pulled;
    const t = tab === 'giftee' ? st.threads.giftee : st.threads.santa;
    const tid = tab === 'giftee' ? s.gifteeThread : s.santaThread;
    const role = tab === 'giftee' ? 'santa' : 'giftee';
    const can = tab === 'giftee' ? pulledMe : true;
    const msgs = msgsOf(t), guess = t?.guess?.name, revealed = t?.revealed?.name;
    const cG = msgsOf(st.threads.giftee).filter((m) => m.from === 'giftee').length;
    const cS = msgsOf(st.threads.santa).filter((m) => m.from === 'santa').length;
    if (can) store.set(seenKey(tab), tab === 'giftee' ? cG : cS);
    const unread = { giftee: Math.max(0, cG - store.get(seenKey('giftee'), 0)), santa: Math.max(0, cS - store.get(seenKey('santa'), 0)) };
    let intro;
    if (tab === 'giftee') {
      intro = !can ? 'Pull your slip from the hat first to find out who you’re chatting with! 🎩' : `
        You’re chatting as <b>🎅 ${esc(s.codename)}</b>. Ask sneaky questions to find the perfect gift!
        ${guess ? `<div class="alert">${guess === me.name ? `😱 ${esc(g.name)} has guessed it’s you!` : `🕵️ ${esc(g.name)} thinks their Santa is <b>${esc(guess)}</b>. Wrong! 😏`}</div>` : ''}
        <div class="row">${revealed ? `<span>🎭 You’ve revealed yourself to ${esc(g.name)}.</span>`
          : `<button class="btn ghost small" id="reveal">${ui.armed === 'reveal' ? `Sure? ${esc(g.name)} will see your name. Tap again` : '🎭 Reveal who I am'}</button>`}</div>`;
    } else {
      const others = memberList().filter((m) => m.uid !== uid()).map((m) => m.name);
      intro = revealed ? `🎉 Your Secret Santa is <b>${esc(revealed)}</b>!`
        : `Your Santa goes by <b>🎅 ${esc(s.santaCodename)}</b>. Who could it be? 🤔
          <div class="row"><select id="guess" aria-label="Guess your Santa"><option value="">${guess ? 'Change my guess…' : 'Make a guess…'}</option>
            ${others.map((n) => `<option ${guess === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
          ${guess ? `<div class="alert">Your guess: ${esc(guess)}. Your Santa can see it 👀</div>` : ''}`;
    }
    const theirName = tab === 'giftee' ? g.name : (revealed || `🎅 ${s.santaCodename}`);
    const items = msgs.map((m) => `<div class="msg ${m.from === role ? 'me' : ''}"><span class="w">${m.from === role ? 'You' : esc(theirName)}</span><div class="bub">${esc(m.text)}</div><span class="t">${timeLabel(m.ts)}</span></div>`);
    if (revealed) items.push(`<div class="msg sys"><div class="bub">🎭 ${tab === 'giftee' ? 'You revealed yourself' : `${esc(revealed)} revealed themselves as your Santa`}!</div></div>`);
    const chips = (tab === 'giftee' ? shuffle([...QUESTIONS]).slice(0, 3).map((q) => `<button type="button" class="chip" data-q="${esc(q)}">💡 ${esc(q)}</button>`) : [])
      .concat(EMOJIS.map((e) => `<button type="button" class="chip" data-e="${e}">${e}</button>`));
    v.innerHTML = `
      <section class="card">
        <h2>Secret chats</h2>
        <div class="ctabs" role="tablist">
          <button data-go="chats" data-tab="giftee" class="${tab === 'giftee' ? 'on' : ''}">🎁 ${pulledMe ? esc(g.name) : 'My giftee'}<span class="badge">${tab !== 'giftee' && unread.giftee ? unread.giftee : ''}</span></button>
          <button data-go="chats" data-tab="santa" class="${tab === 'santa' ? 'on' : ''}">🎅 My Santa<span class="badge">${tab !== 'santa' && unread.santa ? unread.santa : ''}</span></button>
        </div>
        <div class="intro">${intro}</div>
        <div class="msgs" id="msgs-${tab}">${items.length ? items.join('') : `<p class="empty">${!can ? '🔒' : tab === 'giftee' ? `No messages yet. Say hi to ${esc(g.name)}. They won’t know it’s you! 🤫` : 'Your Santa hasn’t said anything yet. You can message them first!'}</p>`}</div>
        ${can ? `<div class="chips">${chips.join('')}</div>
        <form class="composer" id="comp"><input id="msg-${tab}" maxlength="500" autocomplete="off" aria-label="Message" placeholder="${tab === 'giftee' ? `Message ${esc(g.name)} as ${esc(s.codename)}…` : 'Message your Secret Santa…'}"><button class="btn">Send</button></form>` : ''}
      </section>`;
    bindComposer(v, `msg-${tab}`, (text) => B.push(`threads/${st.eid}/${tid}/messages`, { from: role, text, ts: Date.now() }));
    v.querySelector('#reveal')?.addEventListener('click', async () => {
      if (ui.armed !== 'reveal') { ui.armed = 'reveal'; render(); return; }
      ui.armed = null;
      await B.set(`threads/${st.eid}/${tid}/revealed`, { name: me.name, ts: Date.now() });
      confetti();
    });
    v.querySelector('#guess')?.addEventListener('change', (e) => { if (e.target.value) B.set(`threads/${st.eid}/${tid}/guess`, { name: e.target.value, ts: Date.now() }); });
  }

  function bindComposer(v, inputId, send) {
    const inp = v.querySelector('#' + inputId); if (!inp) return;
    v.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { inp.value = b.dataset.q; inp.focus(); }));
    v.querySelectorAll('[data-e]').forEach((b) => b.addEventListener('click', () => { inp.value += b.dataset.e; inp.focus(); }));
    v.querySelector('#comp').addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = inp.value.trim().slice(0, 500); if (!text) return;
      inp.value = '';
      ui.sent = true;
      try { await send(text); } catch (ex) {
        console.error(ex);
        const cur = document.getElementById(inputId);
        if (cur) { cur.value = text; cur.placeholder = 'Didn’t send. Check your connection and try again.'; }
      }
    });
  }

  /* ---------- 7. Elf Lounge (anonymous group chat) ---------- */
  function loungeView(v) {
    const a = st.animal;
    const cL = st.lounge.filter((m) => m.n !== a?.name).length;
    store.set(seenKey('lounge'), cL);
    const items = st.lounge.map((m) => {
      const mine = a && m.n === a.name;
      return `<div class="msg ${mine ? 'me' : ''}"><span class="w">${mine ? `You (${m.e} ${esc(m.n)})` : `${m.e} ${esc(m.n)}`}</span><div class="bub">${esc(m.text)}</div><span class="t">${timeLabel(m.ts)}</span></div>`;
    });
    v.innerHTML = `
      <section class="card">
        <div class="lounge-head"><span class="av">${a?.emoji || '🧝'}</span><div><h2 style="margin:0">Elf Lounge</h2>
          <span class="hint" style="margin:0;display:block">${a ? `You appear as <b>${esc(a.name)}</b>. Real names are never shown here.` : 'Getting your secret animal…'}</span></div></div>
        <div class="msgs" id="msgs-lounge" style="margin-top:14px">${items.length ? items.join('') : '<p class="empty">The lounge is quiet… Start some festive gossip! 🦌</p>'}</div>
        <div class="chips">${['Who’s ready for Christmas? 🎄', 'Hint: my giftee will LOVE their gift 😏', 'Budget is so hard this year 😅'].map((q) => `<button type="button" class="chip" data-q="${esc(q)}">💡 ${esc(q)}</button>`).join('')}${EMOJIS.map((e) => `<button type="button" class="chip" data-e="${e}">${e}</button>`).join('')}</div>
        ${a ? `<form class="composer" id="comp"><input id="msg-lounge" maxlength="500" autocomplete="off" aria-label="Message" placeholder="Say something as ${esc(a.name)}…"><button class="btn">Send</button></form>` : ''}
      </section>`;
    if (!a && st.animalLoaded && !st.claiming) { st.claiming = true; claimAnimal(st.eid).catch(console.error); }
    bindComposer(v, 'msg-lounge', (text) => B.push(`lounge/${st.eid}`, { n: a.name, e: a.emoji, text, ts: Date.now() }));
  }

  /* ---------- organizer ---------- */
  function orgView(v) {
    const ev = st.ev, s = ev.settings, all = memberList(), signup = ev.phase === 'signup';
    const ready = all.filter((m) => m.ready).length;
    const inviteUrl = st.invite ? `${baseUrl()}#join=${st.eid}.${st.invite.code}` : '';
    const inviteMsg = `🎅 Ho ho ho! Join our ${s.name}!\n\nTap the link, create an account (or log in), then add your wishlist:\n${inviteUrl}`;
    v.innerHTML = `
      <section class="card tag">
        <h2>Invite the family</h2>
        ${!signup ? '<p class="hint" style="margin:0">The hat is filled, so sign-ups are closed.</p>' : playground
          ? `<div class="notice">🎮 <b>Playground:</b> on the real site, you share an invite link here (WhatsApp button + copy). To try being someone else, use the <b>logged in as</b> switcher in the yellow bar.</div>`
          : `<p class="hint">Share this link in the family WhatsApp group. Anyone who opens it can create an account and join, until you fill the hat.</p>
             <p class="invite-url">${esc(inviteUrl || 'Loading…')}</p>
             <div style="display:flex;gap:8px;flex-wrap:wrap">
               <a class="btn green small" href="https://wa.me/?text=${encodeURIComponent(inviteMsg)}" target="_blank" rel="noopener">Share on WhatsApp</a>
               <button class="btn ghost small" id="copy">Copy invite</button>
             </div>`}
      </section>
      <section class="card">
        <h2>Family (${all.length})</h2>
        <p class="hint">${ready} of ${all.length} have finished their profile and wishlist.</p>
        ${all.map((m) => `<div class="linkbox"><span class="av">${m.avatar}</span><span class="nm">${esc(m.name)}${m.uid === uid() ? ' (you)' : ''}</span>
          <span class="st">${signup ? (m.ready ? '✅ ready' : '✏️ setting up') : (m.pulled ? '🎩 pulled' : '⏳ not pulled')}</span>
          ${signup && m.uid !== uid() ? `<button class="icon-btn" data-rm="${esc(m.uid)}" aria-label="Remove ${esc(m.name)}" title="Remove">${ui.armed === 'rm-' + m.uid ? '?' : '✕'}</button>` : ''}</div>`).join('')}
        ${ui.armed?.startsWith('rm-') ? '<p class="hint" style="margin:8px 0 0">Tap ? again to remove them.</p>' : ''}
      </section>
      <form class="card" id="sf">
        <h2>Settings</h2>
        <label>Event name <input id="s-name" name="name" maxlength="60" value="${esc(s.name)}"></label>
        <div class="row2">
          <label>Budget <input id="s-budget" name="budget" maxlength="30" value="${esc(s.budget)}"></label>
          <label>Gift exchange date <input id="s-date" name="date" type="date" value="${esc(s.date)}"></label>
        </div>
        <label>Note for everyone <textarea id="s-note" name="note" maxlength="300">${esc(s.note)}</textarea></label>
        <button class="btn green small">Save settings</button>
      </form>
      ${signup ? `
      <section class="card" style="text-align:center">
        <div class="stage" style="height:200px;pointer-events:none">${HAT}</div>
        <h2>Fill the hat</h2>
        <p class="hint" style="margin:0 0 14px">This closes sign-ups and secretly decides who buys for whom. Then everyone pulls their own slip. Even you won’t see the matches.</p>
        <p class="err" id="err"></p>
        <button class="btn full" id="fill">${ui.armed === 'fill' ? `Sure? ${all.length - ready ? `${all.length - ready} still setting up. ` : ''}Tap again to fill the hat` : '🎩 Close sign-ups & fill the hat'}</button>
      </section>` : progressCard()}`;
    v.querySelector('#copy')?.addEventListener('click', async (e) => { const ok = await copyText(inviteMsg); e.target.textContent = ok ? 'Copied ✓' : 'Copy failed'; });
    v.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.rm;
      if (ui.armed !== 'rm-' + id) { ui.armed = 'rm-' + id; render(); return; }
      ui.armed = null;
      await B.set(`events/${st.eid}/members/${id}`, null);
      toast('Removed');
    }));
    v.querySelector('#sf').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(e.target));
      await B.update({
        [`events/${st.eid}/settings/name`]: d.name.trim() || s.name, [`events/${st.eid}/settings/budget`]: d.budget.trim(),
        [`events/${st.eid}/settings/date`]: d.date, [`events/${st.eid}/settings/note`]: d.note.trim(),
        [`eventInfo/${st.eid}/name`]: d.name.trim() || s.name,
      });
      toast('Settings saved ✓');
    });
    v.querySelector('#fill')?.addEventListener('click', async (e) => {
      const err = v.querySelector('#err');
      if (all.length < 3) { err.textContent = 'You need at least 3 people in the hat.'; return; }
      if (ui.armed !== 'fill') { ui.armed = 'fill'; render(); return; }
      ui.armed = null;
      e.currentTarget.disabled = true;
      const a = drawNames(all.map((m) => ({ uid: m.uid, household: st.profiles[m.uid]?.household })));
      if (!a) { err.textContent = 'No valid draw with these households. One household probably has more than half the people.'; e.currentTarget.disabled = false; return; }
      const codes = shuffle(CODE_ADJ.flatMap((x) => CODE_NOUN.map((y) => `${x} ${y}`)));
      const code = Object.fromEntries(all.map((m, i) => [m.uid, codes[i]]));
      const thread = Object.fromEntries(all.map((m) => [m.uid, rid(12)])); // thread[giver] = giver↔giftee chat
      const santaOf = Object.fromEntries(Object.entries(a).map(([gv, r]) => [r, gv]));
      const updates = {};
      for (const m of all) {
        const gUid = a[m.uid], sUid = santaOf[m.uid];
        updates[`secret/${st.eid}/${m.uid}`] = {
          gifteeUid: gUid, gifteeName: members()[gUid].name, codename: code[m.uid],
          gifteeThread: thread[m.uid], santaThread: thread[sUid], santaCodename: code[sUid],
        };
      }
      try {
        await B.update(updates);
        await B.set(`events/${st.eid}/phase`, 'drawing');
        confetti();
        go('home');
      } catch (ex) { console.error(ex); err.textContent = 'Couldn’t fill the hat. Check your connection and try again.'; e.currentTarget.disabled = false; }
    });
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
      ['Ali', 'Tan family', '🎅', 'Navy blue', 'Shirt L, shoe 43', 'Durian, badminton, gadgets', 'Socks (I have 40 pairs)', [['Wireless earbuds', 3, 'https://shopee.com.my/'], ['Badminton grip tape', 1], ['Kopi from a nice roastery', 2]]],
      ['Siti', 'Tan family', '🤶', 'Sage green', 'Dress M, shoe 38', 'Plants, baking, K-dramas', 'Anything glittery', [['Small succulent set', 2], ['Silicone baking mats', 2, 'https://www.lazada.com.my/'], ['Cookbook: Asian desserts', 3]]],
      ['Mei', 'Lim family', '🧝', 'Lavender', 'Shirt S', 'Drawing, cats, bubble tea', 'Perfume', [['Watercolour pencils', 3], ['Cat-shaped mug', 1], ['Bubble tea voucher', 2]]],
      ['Jason', 'Lim family', '🦊', 'Black', 'Shirt XL, shoe 44', 'Football, coffee, Lego', 'Ties', [['Lego Technic car', 3], ['Pour-over coffee kit', 2]]],
      ['Grandma Rose', '', '🍪', 'Red', '', 'Gardening, family photos, puzzles', 'Anything too complicated!', [['1000-piece jigsaw puzzle', 2], ['Gardening gloves', 1], ['A framed family photo', 3]]],
      ['Uncle Raj', '', '🐻‍❄️', 'Orange', 'Shirt L', 'Cricket, spicy snacks, karaoke', 'Diet books 😂', [['Bluetooth karaoke mic', 3], ['Spicy snack hamper', 2]]],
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
        settings: { name: `Family Secret Santa ${YEAR}`, budget: 'RM 50', date, note: 'Homemade gifts get bonus points! 🍪', organizerUid: uids[0], organizerName: 'Ali' },
        phase: 'signup', createdAt: now,
        members: Object.fromEntries(fam.map(([name, , avatar], i) => [uids[i], { name, avatar, ready: true, pulled: false, joinedAt: now + i }])),
      },
      [`invites/${eid}`]: { code }, [`eventInfo/${eid}`]: { name: `Family Secret Santa ${YEAR}`, organizerName: 'Ali' },
    };
    fam.forEach(([, household, , colour, sizes, likes, dislikes, wishes], i) => {
      u[`userEvents/${uids[i]}/${eid}`] = now;
      u[`profiles/${eid}/${uids[i]}`] = { household, colour, sizes, likes, dislikes };
      u[`animals/${eid}/${uids[i]}`] = animals[i];
      u[`animalTaken/${eid}/${animals[i].name}`] = true;
      wishes.forEach(([text, stars, link], k) => { u[`wishlists/${eid}/${uids[i]}/w${now}${k}`] = { text, stars, link: link || '', ts: now + k }; });
    });
    u[`lounge/${eid}/a${now}`] = { n: animals[4].name, e: animals[4].emoji, text: 'Ho ho ho! Who’s excited? 🎄', ts: now - 600000 };
    u[`lounge/${eid}/b${now}`] = { n: animals[5].name, e: animals[5].emoji, text: 'Me!! Already know what I’m buying 😏', ts: now - 300000 };
    await B.update(u);
    ui.nextView = 'org';
    B.switchTo(uids[0]);
    toast('Sample family added · logged in as Ali 👑');
  }

  render();
}

export function showFatal(e) {
  const app = document.getElementById('app');
  const msg = e?.code === 'auth/invalid-api-key' || /api-key/i.test(e?.message || '')
    ? 'The Firebase config in config.js looks wrong. Copy it again from the Firebase console.'
    : 'Couldn’t connect to the Secret Santa database. Check your internet and refresh.';
  app.innerHTML = `<section class="card" style="text-align:center"><div style="font-size:48px">🥶</div><h2>Brr, something froze</h2><p>${msg}</p></section>`;
}
