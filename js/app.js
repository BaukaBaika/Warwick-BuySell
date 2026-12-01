import { CONFIG } from './config.js';
import { CATEGORIES, CONDITIONS, REPORT_REASONS, UNIVERSITIES, catById, catName, condName, uniName, universityForEmail } from './constants.js';
import { api, DEMO } from './api.js';
import { compressImage } from './images.js';

// ── Helpers ───────────────────────────────────────────────────
const $app = document.getElementById('app');
const state = { user: null, me: null, favs: new Set() };
const filters = { q: '', unis: [], cat: '', size: '', cond: [], min: '', max: '', sort: 'new' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => (Number(n) === 0 ? 'Free' : '£' + Number(n).toFixed(2).replace(/\.00$/, ''));
const fullName = (p) => (p ? `${p.first_name} ${p.last_name ?? ''}`.trim() : 'Student');
const go = (hash) => { if (location.hash === '#' + hash || (!hash && !location.hash)) router(); else location.hash = hash; };

function timeAgo(iso) {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return 'just now';
  const units = [[60, 'minute'], [24, 'hour'], [7, 'day'], [4.35, 'week'], [12, 'month'], [Infinity, 'year']];
  let v = s / 60;
  for (const [k, name] of units) { if (v < k) { v = Math.floor(v); return `${v} ${name}${v === 1 ? '' : 's'} ago`; } v /= k; }
}
function fmtDate(iso) { return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }

const emailAllowed = (email) => !!universityForEmail(email);
const UNI_HELP = `Use your university email. We support ${UNIVERSITIES.length} UK universities — if yours is missing, email ${CONFIG.ADMIN_EMAIL}.`;

// Heart button on cards and item pages (event delegation)
const heart = (id) => `<button class="fav ${state.favs.has(id) ? 'on' : ''}" data-fav="${esc(id)}" aria-pressed="${state.favs.has(id)}" aria-label="Save item" title="Save">
  <svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.9 3.6 4.5 7 4.5c2 0 3.6 1.1 5 2.9 1.4-1.8 3-2.9 5-2.9 3.4 0 5.6 3.4 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/></svg></button>`;
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-fav]');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const id = b.dataset.fav, on = !state.favs.has(id);
  on ? state.favs.add(id) : state.favs.delete(id);
  document.querySelectorAll(`[data-fav="${CSS.escape(id)}"]`).forEach((x) => { x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
  updateSavedCount();
  try { await api.setFavourite(id, on); if (on) toast('Saved to your list', 'ok'); }
  catch (err) { on ? state.favs.delete(id) : state.favs.add(id); toast(err.message, 'err'); updateSavedCount(); }
});
function updateSavedCount() { const c = document.getElementById('savedCount'); if (c) c.textContent = state.favs.size || ''; }

function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = msg;
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), 3200);
  setTimeout(() => t.remove(), 3700);
}

function modal(html, onMount) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  document.body.append(back);
  const close = () => { back.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  back.addEventListener('click', (e) => { if (e.target === back || e.target.closest('[data-close]')) close(); });
  onMount?.(back, close);
  back.querySelector('input,select,textarea,button.btn-primary')?.focus();
  return close;
}

function confirmBox(title, text, okLabel = 'Confirm', danger = false) {
  return new Promise((resolve) => {
    let done = false;
    const close = modal(`
      <h2>${esc(title)}</h2><p class="muted">${esc(text)}</p>
      <div class="modal-actions">
        <button class="btn" data-close>Cancel</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="ok">${esc(okLabel)}</button>
      </div>`, (el) => {
      el.querySelector('#ok').onclick = () => { done = true; close(); resolve(true); };
      new MutationObserver((_, obs) => { if (!el.isConnected) { obs.disconnect(); if (!done) resolve(false); } })
        .observe(document.body, { childList: true });
    });
  });
}

async function busy(btn, label, fn) {
  const old = btn.textContent;
  btn.disabled = true; btn.textContent = label;
  try { return await fn(); }
  catch (e) { toast(e.message || 'Something went wrong', 'err'); }
  finally { if (btn.isConnected) { btn.disabled = false; btn.textContent = old; } }
}

async function copyText(text, btn) {
  try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; setTimeout(() => (btn.textContent = 'Copy'), 1500); }
  catch { toast('Copy failed — select the address and copy it manually.'); }
}

// ── Layout shell ──────────────────────────────────────────────
function shell(inner, active = '') {
  const inApp = state.user && state.me && !state.me.banned;
  return `
  ${DEMO ? `<div class="demo-bar">Demo mode · fake data that resets on reload · sign-in code is <b>123456</b></div>` : ''}
  <header class="topbar"><div class="wrap topbar-in">
    <a class="logo" href="#"><span class="logo-mark" aria-hidden="true">${esc(CONFIG.APP_NAME[0])}</span><span>${esc(CONFIG.APP_NAME)}</span></a>
    ${inApp ? `
    <form class="top-search" id="topSearch" role="search">
      <input name="q" type="search" placeholder="Search for items…" value="${esc(filters.q)}" aria-label="Search">
      <button aria-label="Search"><svg viewBox="0 0 24 24" width="18" height="18"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
    </form>
    <nav class="topnav">
      <a href="#saved" class="${active === 'saved' ? 'on' : ''}">Saved <span class="count" id="savedCount">${state.favs.size || ''}</span></a>
      <a href="#me" class="${active === 'me' ? 'on' : ''}">My listings</a>
      ${state.me.is_admin ? `<a href="#admin" class="${active === 'admin' ? 'on' : ''}">Admin</a>` : ''}
      <button class="linkbtn" id="signOut">Sign out</button>
      <a href="#sell" class="btn btn-primary">Sell an item</a>
    </nav>` : ''}
  </div></header>
  <main class="wrap main">${inner}</main>
  <footer class="footer"><div class="wrap footer-in">
    <div><b>${esc(CONFIG.APP_NAME)}</b> — buy and sell between students at UK universities.<br>
    <span class="muted">Independent student project. Not affiliated with or endorsed by any university.</span></div>
    <div class="footer-links"><a href="#terms">Rules, Terms &amp; Privacy</a><span class="muted">Contact: ${esc(CONFIG.ADMIN_EMAIL)}</span></div>
  </div></footer>`;
}

function mount(html, active) {
  $app.innerHTML = shell(html, active);
  window.scrollTo(0, 0);
  const ts = document.getElementById('topSearch');
  if (ts) ts.onsubmit = (e) => { e.preventDefault(); filters.q = ts.q.value.trim(); go(''); };
  const so = document.getElementById('signOut');
  if (so) so.onclick = async () => { await api.signOut(); state.user = state.me = null; go(''); };
}

// ── Router ────────────────────────────────────────────────────
async function router() {
  const h = location.hash.replace(/^#/, '');
  try {
    state.user = await api.getUser();
    if (state.user && !state.me) {
      state.me = await api.me();
      if (state.me) state.favs = await api.favouriteIds().catch(() => new Set());
    }
    if (!state.user) { state.me = null; state.favs = new Set(); }
  } catch (e) { console.error(e); }

  if (h === 'terms') return viewTerms();
  if (!state.user) return viewLogin();
  if (!state.me) return viewRegister();
  if (state.me.banned) return viewBanned();
  if (h === '' || h === 'browse') return viewBrowse();
  if (h.startsWith('item-')) return viewItem(h.slice(5));
  if (h === 'sell') return viewSell();
  if (h === 'me') return viewMe();
  if (h === 'saved') return viewSaved();
  if (h === 'admin' && state.me.is_admin) return viewAdmin();
  go('');
}
window.addEventListener('hashchange', router);

// ── Login (email → one-time code) ─────────────────────────────
function viewLogin() {
  mount(`
  <section class="auth">
    <div class="auth-art" aria-hidden="true">${authArt()}</div>
    <div class="auth-card">
      <h1>Buy and sell on campus</h1>
      <p class="muted">For students and staff at ${UNIVERSITIES.length} UK universities. Sign in with your university email — we'll send you a one-time code. No passwords.</p>
      <form id="emailForm" class="stack" novalidate>
        <label>University email
          <input type="email" name="email" required placeholder="you@university.ac.uk" autocomplete="email">
        </label>
        <p class="field-err" id="emailErr"></p>
        <button class="btn btn-primary btn-block">Send code</button>
      </form>
      <form id="codeForm" class="stack hidden" novalidate>
        <p>We sent a code to <b id="sentTo"></b>. It may take a minute.</p>
        <div class="hint-box">
          <b>Can't see the code?</b> Check your <b>Junk / Spam</b> folder and mark the email as “Not junk”.
          University Outlook accounts may also hold it in <b>quarantine</b> — open
          <a href="https://security.microsoft.com/quarantine" target="_blank" rel="noopener">security.microsoft.com/quarantine</a>
          and release the email from <b>noreply@campusswap.uk</b>.
        </div>
        <label>One-time code
          <input name="code" class="code-input" inputmode="numeric" autocomplete="one-time-code" maxlength="8" required placeholder="••••••">
        </label>
        <button class="btn btn-primary btn-block">Verify and continue</button>
        <div class="row-between">
          <button type="button" class="linkbtn" id="changeEmail">Use a different email</button>
          <button type="button" class="linkbtn" id="resend" disabled>Resend code</button>
        </div>
      </form>
      <p class="small muted">By continuing you agree to the <a href="#terms">Rules, Terms &amp; Privacy notice</a>.</p>
    </div>
  </section>`);

  const ef = document.getElementById('emailForm'), cf = document.getElementById('codeForm');
  const resend = document.getElementById('resend');
  let email = '', timer;
  const startCooldown = () => {
    let n = 60; resend.disabled = true; clearInterval(timer);
    timer = setInterval(() => { resend.textContent = `Resend code (${--n}s)`; if (n <= 0) { clearInterval(timer); resend.disabled = false; resend.textContent = 'Resend code'; } }, 1000);
  };
  ef.onsubmit = (e) => {
    e.preventDefault();
    const err = document.getElementById('emailErr');
    email = ef.email.value.trim().toLowerCase();
    if (!emailAllowed(email)) { err.textContent = UNI_HELP; return; }
    err.textContent = '';
    busy(ef.querySelector('button'), 'Sending…', async () => {
      await api.sendCode(email);
      document.getElementById('sentTo').textContent = email;
      ef.classList.add('hidden'); cf.classList.remove('hidden'); cf.code.focus(); startCooldown();
    });
  };
  cf.onsubmit = (e) => {
    e.preventDefault();
    const code = cf.code.value.replace(/\D/g, '');
    if (code.length < 6) { toast('Enter the code from the email', 'err'); return; }
    busy(cf.querySelector('.btn-primary'), 'Checking…', async () => {
      await api.verifyCode(email, code);
      clearInterval(timer);
      state.me = null;
      router();
    });
  };
  document.getElementById('changeEmail').onclick = () => { cf.classList.add('hidden'); ef.classList.remove('hidden'); clearInterval(timer); };
  resend.onclick = () => busy(resend, 'Sending…', async () => { await api.sendCode(email); toast('New code sent'); startCooldown(); });
}

function authArt() {
  // Simple illustration: price tags and a parcel.
  return `<svg viewBox="0 0 420 420" role="img">
    <circle cx="210" cy="210" r="190" fill="var(--brand-soft)"/>
    <g transform="translate(120 150)">
      <rect x="0" y="40" width="180" height="140" rx="10" fill="#c9a96b"/>
      <rect x="0" y="40" width="180" height="34" rx="10" fill="#b8955a"/>
      <rect x="78" y="40" width="24" height="140" fill="#e8d6ae"/>
      <ellipse cx="90" cy="192" rx="100" ry="10" fill="#000" opacity=".08"/>
    </g>
    <g transform="rotate(-14 110 120)"><rect x="60" y="90" width="120" height="62" rx="10" fill="var(--brand)"/><circle cx="78" cy="121" r="7" fill="var(--brand-soft)"/><text x="132" y="131" font-size="26" font-weight="700" fill="#fff" text-anchor="middle" font-family="inherit">£25</text></g>
    <g transform="rotate(10 300 110)"><rect x="250" y="80" width="110" height="58" rx="10" fill="#fff" stroke="var(--brand)" stroke-width="3"/><circle cx="267" cy="109" r="6" fill="var(--brand)"/><text x="315" y="118" font-size="22" font-weight="700" fill="var(--brand)" text-anchor="middle" font-family="inherit">SOLD</text></g>
  </svg>`;
}

// ── Registration (name + rules) ───────────────────────────────
function viewRegister() {
  mount(`
  <section class="auth-card narrow">
    <h1>Create your profile</h1>
    <p class="muted">Signed in as <b>${esc(state.user.email)}</b> · <b>${esc(universityForEmail(state.user.email)?.name ?? '')}</b>. Your name and university are shown to other students on your listings.</p>
    <form id="regForm" class="stack">
      <div class="two">
        <label>First name<input name="first" required maxlength="50" autocomplete="given-name"></label>
        <label>Last name<input name="last" required maxlength="50" autocomplete="family-name"></label>
      </div>
      <label class="check"><input type="checkbox" name="agree" required>
        <span>I have read and agree to the <a href="#terms" target="_blank">Rules, Terms &amp; Privacy notice</a>. I will use other users' email addresses only to arrange purchases on this site.</span></label>
      <button class="btn btn-primary btn-block">Create profile</button>
    </form>
  </section>`);
  const f = document.getElementById('regForm');
  f.onsubmit = (e) => {
    e.preventDefault();
    const first_name = f.first.value.trim(), last_name = f.last.value.trim();
    if (!first_name || !last_name) return toast('Please enter your name', 'err');
    busy(f.querySelector('button'), 'Saving…', async () => {
      await api.createProfile({ first_name, last_name });
      state.me = await api.me();
      state.favs = await api.favouriteIds().catch(() => new Set());
      toast(`Welcome, ${first_name}!`, 'ok');
      go('');
    });
  };
}

function viewBanned() {
  mount(`<section class="auth-card narrow"><h1>Account suspended</h1>
    <p class="muted">Your account has been suspended for breaking the rules. If you think this is a mistake, email ${esc(CONFIG.ADMIN_EMAIL)}.</p></section>`);
}

// ── Browse ────────────────────────────────────────────────────
function card(l) {
  return `<a class="card" href="#item-${esc(l.id)}">
    <div class="card-img"><img loading="lazy" src="${esc(api.photoUrl(l.photos?.[0]))}" alt="">${heart(l.id)}</div>
    <div class="card-body">
      <div class="price">${money(l.price)}</div>
      <div class="title">${esc(l.title)}</div>
      <div class="meta">${esc([catName(l.category), l.size, condName(l.condition)].filter(Boolean).join(' · '))}</div>
      <div class="meta uni">${esc(uniName(l.university_id))}</div>
      <div class="meta">${timeAgo(l.created_at)}</div>
    </div></a>`;
}

function viewBrowse() {
  const cat = catById(filters.cat);
  const myUni = state.me.university_id;
  const anyFilter = filters.q || filters.unis.length || filters.cat || filters.size || filters.cond.length || filters.min !== '' || filters.max !== '';
  mount(`
  <div class="browse">
    <aside class="filters" aria-label="Filters">
      <h3>University</h3>
      <div class="seg">
        <button data-uniseg="all">All</button>
        <button data-uniseg="mine">My uni</button>
      </div>
      <div class="uni-picker" id="uniPicker">
        <div class="uni-chips" id="uniChips"></div>
        <input id="uniInput" type="text" placeholder="Type a university, e.g. War…" autocomplete="off"
          role="combobox" aria-expanded="false" aria-controls="uniList" aria-label="Search universities">
        <div class="uni-list" id="uniList" role="listbox" aria-multiselectable="true" hidden></div>
      </div>
      <h3>Category</h3>
      <ul class="catlist">
        <li><button data-cat="" class="${!filters.cat ? 'on' : ''}">All items</button></li>
        ${CATEGORIES.map((c) => `<li><button data-cat="${c.id}" class="${filters.cat === c.id ? 'on' : ''}">${esc(c.name)}</button></li>`).join('')}
      </ul>
      ${cat?.sizes ? `<h3>Size</h3><div class="chips">${cat.sizes.map((s) => `<button class="chip ${filters.size === s ? 'on' : ''}" data-size="${esc(s)}">${esc(s)}</button>`).join('')}</div>` : ''}
      <h3>Condition</h3>
      ${Object.entries(CONDITIONS).map(([k, v]) => `<label class="check"><input type="checkbox" data-cond="${k}" ${filters.cond.includes(k) ? 'checked' : ''}> <span>${v}</span></label>`).join('')}
      <h3>Price, £</h3>
      <form class="price-row" id="priceForm">
        <input type="number" min="0" step="1" name="min" placeholder="Min" value="${esc(filters.min)}" aria-label="Minimum price">
        <span>–</span>
        <input type="number" min="0" step="1" name="max" placeholder="Max" value="${esc(filters.max)}" aria-label="Maximum price">
        <button class="btn btn-sm">Go</button>
      </form>
      ${anyFilter ? `<button class="linkbtn" id="clearFilters">Clear all filters</button>` : ''}
    </aside>
    <section class="results">
      <div class="results-head">
        <div><h1>${cat ? esc(cat.name) : 'All items'}${filters.q ? ` <span class="muted">· “${esc(filters.q)}”</span>` : ''}</h1>
        <p class="muted small uni-line" id="uniLine"></p>
        <p class="muted small" id="count">Loading…</p></div>
        <label class="sort">Sort
          <select id="sort">
            <option value="new" ${filters.sort === 'new' ? 'selected' : ''}>Newest first</option>
            <option value="price_asc" ${filters.sort === 'price_asc' ? 'selected' : ''}>Price: low to high</option>
            <option value="price_desc" ${filters.sort === 'price_desc' ? 'selected' : ''}>Price: high to low</option>
          </select></label>
      </div>
      <div class="grid" id="grid">${'<div class="card skeleton"></div>'.repeat(8)}</div>
      <div class="center"><button class="btn" id="more" hidden>Load more</button></div>
    </section>
  </div>`);

  document.querySelectorAll('[data-cat]').forEach((b) => (b.onclick = () => { filters.cat = b.dataset.cat; filters.size = ''; viewBrowse(); }));
  document.querySelectorAll('[data-size]').forEach((b) => (b.onclick = () => { filters.size = filters.size === b.dataset.size ? '' : b.dataset.size; viewBrowse(); }));
  document.querySelectorAll('[data-cond]').forEach((c) => (c.onchange = () => {
    filters.cond = [...document.querySelectorAll('[data-cond]:checked')].map((x) => x.dataset.cond); viewBrowse();
  }));
  const pf = document.getElementById('priceForm');
  pf.onsubmit = (e) => { e.preventDefault(); filters.min = pf.min.value; filters.max = pf.max.value; viewBrowse(); };
  document.getElementById('sort').onchange = (e) => { filters.sort = e.target.value; viewBrowse(); };
  const clr = document.getElementById('clearFilters');
  if (clr) clr.onclick = () => { Object.assign(filters, { q: '', unis: [], cat: '', size: '', cond: [], min: '', max: '' }); viewBrowse(); };

  const grid = document.getElementById('grid'), more = document.getElementById('more'), count = document.getElementById('count');
  let page = 0, ticket = 0;
  const load = async () => {
    const my = ++ticket;
    try {
      const { items, hasMore, total } = await api.searchListings(filters, page);
      if (my !== ticket) return; // a newer search started
      if (page === 0) grid.innerHTML = '';
      count.textContent = `${total} item${total === 1 ? '' : 's'}`;
      if (!items.length && page === 0) {
        grid.innerHTML = `<div class="empty"><h3>Nothing here yet</h3><p class="muted">Try other filters — or be the first to sell something.</p><a class="btn btn-primary" href="#sell">Sell an item</a></div>`;
      }
      grid.insertAdjacentHTML('beforeend', items.map(card).join(''));
      more.hidden = !hasMore;
    } catch (e) { grid.innerHTML = `<div class="empty"><p>${esc(e.message)}</p></div>`; }
  };
  more.onclick = () => busy(more, 'Loading…', async () => { page++; await load(); });
  const reload = () => { page = 0; more.hidden = true; count.textContent = 'Loading…'; load(); };

  // ── University multi-select with type-ahead ──
  const input = document.getElementById('uniInput'), list = document.getElementById('uniList');
  const chipsBox = document.getElementById('uniChips'), uniLine = document.getElementById('uniLine');
  let matches = [], active = 0;

  const syncUniUI = () => {
    chipsBox.innerHTML = filters.unis.map((id) =>
      `<span class="uni-chip">${esc(uniName(id))}<button data-unrm="${esc(id)}" aria-label="Remove ${esc(uniName(id))}">×</button></span>`).join('');
    chipsBox.querySelectorAll('[data-unrm]').forEach((b) => (b.onclick = () => toggleUni(b.dataset.unrm)));
    const n = filters.unis.length;
    document.querySelector('[data-uniseg=all]').classList.toggle('on', n === 0);
    document.querySelector('[data-uniseg=mine]').classList.toggle('on', n === 1 && filters.unis[0] === myUni);
    uniLine.textContent = n === 0 ? '' : n === 1 ? uniName(filters.unis[0]) : `${n} universities`;
    uniLine.hidden = n === 0;
  };
  const toggleUni = (id) => {
    const i = filters.unis.indexOf(id);
    i >= 0 ? filters.unis.splice(i, 1) : filters.unis.push(id);
    syncUniUI(); if (!list.hidden) renderList(); reload();
  };
  // Rank: main name ("Warwick" in "University of Warwick") starts with query, then full name,
  // then any word, then email domain, then anywhere. Ties: shorter main name first.
  const norm = (t) => t.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const keyOf = (name) => norm(name.replace(/\(.*?\)/g, '')
    .replace(/^(the )?university (of|for) (the )?/i, '').replace(/,? university of london$/i, '').replace(/ university$/i, ''));
  const search = (q) => {
    q = norm(q);
    if (!q) return [...UNIVERSITIES].sort((a, b) => filters.unis.includes(b.id) - filters.unis.includes(a.id));
    const scored = [];
    for (const u of UNIVERSITIES) {
      const key = keyOf(u.name), n = norm(u.name);
      const s = key.startsWith(q) ? 0 : n.startsWith(q) ? 1 : n.split(' ').some((w) => w.startsWith(q)) ? 2
        : u.domains.some((d) => d.startsWith(q.replace(/ /g, ''))) ? 3 : n.includes(q) ? 4 : -1;
      if (s >= 0) scored.push([s, key.length, u]);
    }
    return scored.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2].name.localeCompare(b[2].name)).map((x) => x[2]);
  };
  const renderList = () => {
    matches = search(input.value);
    active = Math.min(active, Math.max(0, matches.length - 1));
    list.innerHTML = matches.length ? matches.map((u, i) => `
      <div class="uni-opt ${i === active ? 'act' : ''}" role="option" aria-selected="${filters.unis.includes(u.id)}" data-pick="${esc(u.id)}">
        <span class="box">${filters.unis.includes(u.id) ? '✓' : ''}</span><span>${esc(u.name)}</span>
      </div>`).join('') : `<div class="uni-empty">No university found. Missing yours? Email ${esc(CONFIG.ADMIN_EMAIL)}</div>`;
    list.querySelectorAll('[data-pick]').forEach((o) => (o.onmousedown = (e) => { e.preventDefault(); toggleUni(o.dataset.pick); }));
    list.querySelector('.act')?.scrollIntoView({ block: 'nearest' });
  };
  const open = () => { list.hidden = false; input.setAttribute('aria-expanded', 'true'); renderList(); };
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); };
  input.onfocus = open;
  input.oninput = () => { active = 0; open(); };
  input.onblur = () => setTimeout(close, 120);
  input.onkeydown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (list.hidden) open(); active = Math.min(active + 1, matches.length - 1); renderList(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(active - 1, 0); renderList(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (matches[active]) { toggleUni(matches[active].id); input.value = ''; active = 0; renderList(); } }
    else if (e.key === 'Escape') { close(); input.blur(); }
    else if (e.key === 'Backspace' && !input.value && filters.unis.length) toggleUni(filters.unis[filters.unis.length - 1]);
  };
  document.querySelector('[data-uniseg=all]').onclick = () => { filters.unis = []; syncUniUI(); reload(); };
  document.querySelector('[data-uniseg=mine]').onclick = () => { filters.unis = myUni ? [myUni] : []; syncUniUI(); reload(); };
  syncUniUI();

  load();
}

// ── Item page ─────────────────────────────────────────────────
async function viewItem(id) {
  mount(`<div class="loading">Loading…</div>`);
  let l;
  try { l = await api.getListing(id); } catch (e) { toast(e.message, 'err'); }
  if (!l) return mount(`<div class="empty"><h2>Listing not found</h2><p class="muted">It may have been sold or removed.</p><a class="btn" href="#">Back to all items</a></div>`);

  const own = l.seller_id === state.user.id;
  const isAdmin = state.me.is_admin;
  const photos = l.photos || [];
  const subject = `[${CONFIG.APP_NAME}] ${l.title}`;
  const body = `Hi ${l.seller?.first_name ?? ''},\n\nI saw your listing "${l.title}" (${money(l.price)}) on ${CONFIG.APP_NAME}. Is it still available?\n\nThanks,\n${fullName(state.me)}`;
  const mailto = `mailto:${l.contact_email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const statusBadge = l.status === 'sold' ? '<span class="badge sold">Sold</span>' : l.status === 'removed' ? '<span class="badge removed">Removed by moderator</span>' : '';

  mount(`
  <a class="back" href="#">← All items</a>
  <div class="item">
    <div class="gallery">
      <div class="slides" id="slides">${photos.map((p, i) => `<img src="${esc(api.photoUrl(p))}" alt="Photo ${i + 1} of ${esc(l.title)}">`).join('')}</div>
      ${photos.length > 1 ? `
      <button class="nav prev" aria-label="Previous photo">‹</button><button class="nav next" aria-label="Next photo">›</button>
      <div class="thumbs">${photos.map((p, i) => `<button data-i="${i}" class="${i === 0 ? 'on' : ''}"><img src="${esc(api.photoUrl(p))}" alt=""></button>`).join('')}</div>` : ''}
    </div>
    <div class="info">
      ${statusBadge}
      <div class="title-row"><h1>${esc(l.title)}</h1>${!own && l.status === 'active' ? heart(l.id) : ''}</div>
      <div class="big-price">${money(l.price)}</div>
      <dl class="facts">
        <dt>Category</dt><dd>${esc(catName(l.category))}</dd>
        ${l.size ? `<dt>Size</dt><dd>${esc(l.size)}</dd>` : ''}
        <dt>Condition</dt><dd>${esc(condName(l.condition))}</dd>
        <dt>Listed</dt><dd>${fmtDate(l.created_at)}</dd>
        <dt>Seller</dt><dd>${esc(fullName(l.seller))}${own ? ' (you)' : ''}</dd>
        <dt>University</dt><dd>${esc(uniName(l.university_id))}</dd>
      </dl>
      <p class="desc">${esc(l.description)}</p>

      ${own ? `
        <div class="panel">
          ${l.status === 'active' ? `<button class="btn btn-primary btn-block" id="sold">Mark as sold</button>` : ''}
          <button class="btn btn-block btn-ghost-danger" id="del">Delete listing</button>
        </div>` : l.status === 'active' ? `
        <div class="panel">
          <h3>Interested?</h3>
          <p class="small muted">Email the seller from your university account to agree a price and a place to meet.</p>
          <a class="btn btn-primary btn-block" href="${esc(mailto)}">Email the seller</a>
          <div class="copy-row"><code>${esc(l.contact_email)}</code><button class="btn btn-sm" id="copy">Copy</button></div>
          <ul class="safety small">
            <li>Meet in a busy public place, in daylight.${l.university_id !== state.me.university_id ? ' This seller is at another university — agree on travel or postage first.' : ''}</li>
            <li>Check the item before you pay. Never pay in advance to someone you haven't met.</li>
            <li>Use this email only to arrange this purchase.</li>
          </ul>
        </div>` : ''}

      ${!own ? `<button class="linkbtn report-link" id="report">Report this listing</button>` : ''}
      ${isAdmin && !own ? `
        <div class="panel admin-panel"><h3>Moderator</h3>
          ${l.status !== 'removed' ? `<button class="btn btn-danger btn-sm" id="aRemove">Remove listing</button>` : ''}
          <button class="btn btn-sm" id="aBan">Suspend seller</button></div>` : ''}
    </div>
  </div>`);

  // gallery
  const slides = document.getElementById('slides');
  const show = (i) => { i = (i + photos.length) % photos.length; slides.scrollTo({ left: i * slides.clientWidth, behavior: 'smooth' }); };
  const cur = () => Math.round(slides.scrollLeft / slides.clientWidth);
  slides.addEventListener('scroll', () => document.querySelectorAll('.thumbs button').forEach((b, i) => b.classList.toggle('on', i === cur())));
  document.querySelector('.prev')?.addEventListener('click', () => show(cur() - 1));
  document.querySelector('.next')?.addEventListener('click', () => show(cur() + 1));
  document.querySelectorAll('.thumbs button').forEach((b) => (b.onclick = () => show(+b.dataset.i)));
  slides.tabIndex = 0;
  slides.onkeydown = (e) => { if (e.key === 'ArrowLeft') show(cur() - 1); if (e.key === 'ArrowRight') show(cur() + 1); };

  const $ = (s) => document.getElementById(s);
  if ($('copy')) $('copy').onclick = () => copyText(l.contact_email, $('copy'));
  if ($('sold')) $('sold').onclick = async () => {
    if (await confirmBox('Mark as sold?', 'The listing will disappear from search. This can’t be undone.', 'Mark as sold'))
      busy($('sold'), 'Saving…', async () => { await api.markSold(l.id); toast('Marked as sold', 'ok'); viewItem(l.id); });
  };
  if ($('del')) $('del').onclick = async () => {
    if (await confirmBox('Delete this listing?', 'The listing and its photos will be permanently deleted.', 'Delete', true))
      busy($('del'), 'Deleting…', async () => { await api.deleteListing(l); toast('Listing deleted', 'ok'); go('me'); });
  };
  if ($('report')) $('report').onclick = () => reportDialog(l);
  if ($('aRemove')) $('aRemove').onclick = async () => {
    if (await confirmBox('Remove listing?', 'It will be hidden from everyone. Open reports for it will be marked resolved.', 'Remove', true))
      busy($('aRemove'), 'Removing…', async () => { await api.removeListing(l.id); toast('Listing removed', 'ok'); viewItem(l.id); });
  };
  if ($('aBan')) $('aBan').onclick = async () => {
    if (await confirmBox('Suspend this seller?', 'They will not be able to use the site, and all their active listings will be removed.', 'Suspend', true))
      busy($('aBan'), 'Suspending…', async () => { await api.setBan(l.seller_id, true); toast('Seller suspended', 'ok'); viewItem(l.id); });
  };
}

function reportDialog(l) {
  modal(`
    <h2>Report listing</h2>
    <p class="muted small">“${esc(l.title)}” — reports go to the site moderator.</p>
    <form id="repForm" class="stack">
      <label>Reason<select name="reason" required>
        <option value="">Choose a reason…</option>
        ${Object.entries(REPORT_REASONS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
      </select></label>
      <label>Details (optional)<textarea name="details" maxlength="1000" rows="3" placeholder="What's wrong with this listing?"></textarea></label>
      <div class="modal-actions"><button type="button" class="btn" data-close>Cancel</button><button class="btn btn-primary">Send report</button></div>
    </form>`, (el, close) => {
    const f = el.querySelector('#repForm');
    f.onsubmit = (e) => {
      e.preventDefault();
      if (!f.reason.value) return toast('Choose a reason', 'err');
      busy(f.querySelector('.btn-primary'), 'Sending…', async () => {
        await api.reportListing(l.id, f.reason.value, f.details.value.trim());
        close(); toast('Thanks — the moderator will review it.', 'ok');
      });
    };
  });
}

// ── Sell ──────────────────────────────────────────────────────
function viewSell() {
  const photos = []; // { file|blob, url }
  mount(`
  <a class="back" href="#">← All items</a>
  <div class="sell">
    <h1>Sell an item</h1>
    <form id="sellForm" class="stack" novalidate>
      <section class="block">
        <h3>Photos <span class="muted small">— at least 1, up to ${CONFIG.MAX_PHOTOS}. The first photo is the cover.</span></h3>
        <div class="drop" id="drop">
          <div class="thumbs-edit" id="thumbs"></div>
          <div class="drop-actions">
            <button type="button" class="btn" id="addPhotos">Upload photos</button>
            <button type="button" class="btn" id="camera">Take a photo</button>
            <span class="muted small">or drag images here</span>
          </div>
        </div>
        <input type="file" id="fileIn" accept="image/*" multiple hidden>
      </section>

      <section class="block stack">
        <label>Title<input name="title" required minlength="3" maxlength="80" placeholder="e.g. IKEA desk lamp, white"></label>
        <label>Description<textarea name="description" required minlength="10" maxlength="2000" rows="5" placeholder="Condition, size, brand, where to collect, why you're selling…"></textarea></label>
        <div class="two">
          <label>Category<select name="category" required>
            <option value="">Choose…</option>
            ${CATEGORIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}
          </select></label>
          <label id="sizeWrap" class="hidden">Size<select name="size"></select></label>
        </div>
        <div class="two">
          <label>Condition<select name="condition" required>
            <option value="">Choose…</option>
            ${Object.entries(CONDITIONS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
          </select></label>
          <label><span>Price, £ <span class="muted small">(0 = free)</span></span><input name="price" type="number" required min="0" max="10000" step="0.01" placeholder="0.00"></label>
        </div>
        <label><span>Contact email <span class="muted small">— buyers will email you here (university address only)</span></span>
          <input name="contact_email" type="email" required value="${esc(state.user.email)}"></label>
      </section>

      <label class="check"><input type="checkbox" name="agree" required>
        <span>This item is mine, it's legal to sell, it isn't listed here already, and it follows the <a href="#terms" target="_blank">rules</a>.</span></label>
      <p class="field-err" id="sellErr"></p>
      <button class="btn btn-primary btn-lg" id="publish">Publish listing</button>
    </form>
  </div>`);

  const f = document.getElementById('sellForm');
  const thumbs = document.getElementById('thumbs');
  const fileIn = document.getElementById('fileIn');
  const drop = document.getElementById('drop');

  const renderThumbs = () => {
    thumbs.innerHTML = photos.map((p, i) => `
      <div class="t ${i === 0 ? 'cover' : ''}">
        <img src="${p.url}" alt="">
        ${i === 0 ? '<span class="tag">Cover</span>' : `<button type="button" class="mk" data-cover="${i}">Make cover</button>`}
        <button type="button" class="rm" data-rm="${i}" aria-label="Remove photo">×</button>
      </div>`).join('');
    thumbs.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { URL.revokeObjectURL(photos[b.dataset.rm].url); photos.splice(+b.dataset.rm, 1); renderThumbs(); }));
    thumbs.querySelectorAll('[data-cover]').forEach((b) => (b.onclick = () => { photos.unshift(...photos.splice(+b.dataset.cover, 1)); renderThumbs(); }));
    drop.classList.toggle('has', photos.length > 0);
  };
  const addFiles = (files) => {
    for (const file of files) {
      if (!file.type.startsWith('image/')) { toast(`"${file.name}" is not an image`, 'err'); continue; }
      if (photos.length >= CONFIG.MAX_PHOTOS) { toast(`Maximum ${CONFIG.MAX_PHOTOS} photos`, 'err'); break; }
      photos.push({ file, url: URL.createObjectURL(file) });
    }
    renderThumbs();
  };
  document.getElementById('addPhotos').onclick = () => fileIn.click();
  fileIn.onchange = () => { addFiles(fileIn.files); fileIn.value = ''; };
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); };
  document.getElementById('camera').onclick = () => cameraDialog((blob) => addFiles([new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' })]));

  f.category.onchange = () => {
    const c = catById(f.category.value);
    const wrap = document.getElementById('sizeWrap');
    wrap.classList.toggle('hidden', !c?.sizes);
    f.size.innerHTML = c?.sizes ? `<option value="">Choose…</option>` + c.sizes.map((s) => `<option>${esc(s)}</option>`).join('') : '';
  };

  f.onsubmit = (e) => {
    e.preventDefault();
    const err = document.getElementById('sellErr');
    const v = {
      title: f.title.value.trim(), description: f.description.value.trim(), category: f.category.value,
      size: f.size.value || null, condition: f.condition.value, price: f.price.value, contact_email: f.contact_email.value.trim().toLowerCase(),
    };
    const problems = [];
    if (!photos.length) problems.push('add at least one photo');
    if (v.title.length < 3) problems.push('title (3+ characters)');
    if (v.description.length < 10) problems.push('description (10+ characters)');
    if (!v.category) problems.push('category');
    if (catById(v.category)?.sizes && !v.size) problems.push('size');
    if (!v.condition) problems.push('condition');
    if (v.price === '' || +v.price < 0 || +v.price > 10000) problems.push('price between £0 and £10,000');
    if (!emailAllowed(v.contact_email)) problems.push('a university contact email');
    if (!f.agree.checked) problems.push('tick the confirmation box');
    if (problems.length) { err.textContent = 'Please fill in: ' + problems.join(', ') + '.'; return; }
    err.textContent = '';
    v.price = Math.round(+v.price * 100) / 100;
    busy(document.getElementById('publish'), 'Publishing…', async () => {
      const blobs = [];
      for (const p of photos) blobs.push(await compressImage(p.file));
      const id = await api.createListing(v, blobs);
      toast('Your listing is live!', 'ok');
      go('item-' + id);
    });
  };
}

function cameraDialog(onShot) {
  if (!navigator.mediaDevices?.getUserMedia) return toast('Camera is not available in this browser — upload a photo instead.', 'err');
  let stream;
  const close = modal(`
    <h2>Take a photo</h2>
    <div class="cam"><video id="vid" autoplay playsinline muted></video></div>
    <div class="modal-actions"><button class="btn" data-close>Cancel</button><button class="btn btn-primary" id="shoot" disabled>Capture</button></div>`,
  async (el) => {
    const vid = el.querySelector('#vid'), shoot = el.querySelector('#shoot');
    new MutationObserver((_, o) => { if (!el.isConnected) { o.disconnect(); stream?.getTracks().forEach((t) => t.stop()); } }).observe(document.body, { childList: true });
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1600 } } });
      vid.srcObject = stream; shoot.disabled = false;
    } catch { close(); toast('Could not open the camera — allow access or upload a photo instead.', 'err'); return; }
    shoot.onclick = () => {
      const c = document.createElement('canvas');
      c.width = vid.videoWidth; c.height = vid.videoHeight;
      c.getContext('2d').drawImage(vid, 0, 0);
      c.toBlob((b) => { onShot(b); close(); }, 'image/jpeg', 0.9);
    };
  });
}

// ── My listings ───────────────────────────────────────────────
async function viewMe(tab = 'active') {
  mount(`<div class="loading">Loading…</div>`, 'me');
  let items = [];
  try { items = await api.myListings(); } catch (e) { toast(e.message, 'err'); }
  const groups = { active: items.filter((l) => l.status === 'active'), sold: items.filter((l) => l.status === 'sold'), removed: items.filter((l) => l.status === 'removed') };
  const list = groups[tab] || [];
  mount(`
  <div class="me">
    <div class="me-head">
      <div class="avatar">${esc((state.me.first_name[0] || '') + (state.me.last_name?.[0] || ''))}</div>
      <div><h1>${esc(fullName(state.me))}</h1><p class="muted">${esc(state.user.email)}</p></div>
      <a class="btn btn-primary" href="#sell">Sell an item</a>
    </div>
    <div class="tabs" role="tablist">
      <button data-tab="active" class="${tab === 'active' ? 'on' : ''}">Active (${groups.active.length})</button>
      <button data-tab="sold" class="${tab === 'sold' ? 'on' : ''}">Sold (${groups.sold.length})</button>
      ${groups.removed.length ? `<button data-tab="removed" class="${tab === 'removed' ? 'on' : ''}">Removed (${groups.removed.length})</button>` : ''}
    </div>
    ${list.length ? `<div class="rows">${list.map((l) => `
      <div class="row">
        <a href="#item-${esc(l.id)}" class="row-img"><img src="${esc(api.photoUrl(l.photos?.[0]))}" alt=""></a>
        <div class="row-main"><a href="#item-${esc(l.id)}" class="row-title">${esc(l.title)}</a>
          <div class="muted small">${money(l.price)} · ${esc(catName(l.category))} · ${l.status === 'sold' ? 'sold ' + fmtDate(l.sold_at || l.created_at) : 'listed ' + timeAgo(l.created_at)}</div></div>
        <div class="row-actions">
          ${l.status === 'active' ? `<button class="btn btn-sm btn-primary" data-sold="${esc(l.id)}">Mark as sold</button>` : ''}
          <button class="btn btn-sm btn-ghost-danger" data-del="${esc(l.id)}">Delete</button>
        </div>
      </div>`).join('')}</div>`
    : `<div class="empty"><p class="muted">${tab === 'active' ? 'You have no active listings.' : tab === 'sold' ? 'Nothing sold yet.' : 'No removed listings.'}</p></div>`}
    ${tab === 'removed' ? `<p class="small muted">These listings were removed by a moderator for breaking the rules.</p>` : ''}
  </div>`, 'me');

  document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => viewMe(b.dataset.tab)));
  document.querySelectorAll('[data-sold]').forEach((b) => (b.onclick = async () => {
    if (await confirmBox('Mark as sold?', 'The listing will disappear from search.', 'Mark as sold'))
      busy(b, 'Saving…', async () => { await api.markSold(b.dataset.sold); toast('Marked as sold', 'ok'); viewMe(tab); });
  }));
  document.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (await confirmBox('Delete this listing?', 'It will be permanently deleted with its photos.', 'Delete', true))
      busy(b, 'Deleting…', async () => { await api.deleteListing(items.find((l) => l.id === b.dataset.del)); toast('Deleted', 'ok'); viewMe(tab); });
  }));
}

// ── Saved (favourites) ────────────────────────────────────────
async function viewSaved() {
  mount(`<div class="loading">Loading…</div>`, 'saved');
  let items = [];
  try { items = await api.favouriteListings(); } catch (e) { toast(e.message, 'err'); }
  mount(`
  <div class="saved">
    <h1>Saved items</h1>
    <p class="muted small">Tap the heart on any item to save it here. Sold or removed items disappear automatically.</p>
    <div class="grid">${items.length ? items.map(card).join('')
      : `<div class="empty"><h3>Nothing saved yet</h3><p class="muted">Tap ♥ on an item you like so you don't forget it.</p><a class="btn btn-primary" href="#">Browse items</a></div>`}</div>
  </div>`, 'saved');
}

// ── Admin ─────────────────────────────────────────────────────
async function viewAdmin(tab = 'reports', q = '') {
  mount(`<div class="loading">Loading…</div>`, 'admin');
  let reports = [], all = [], stats = null;
  try {
    [stats] = await Promise.all([
      api.adminStats().catch(() => null),
      tab === 'reports' ? api.listReports().then((r) => (reports = r)) : api.adminSearchListings(q).then((r) => (all = r)),
    ]);
  } catch (e) { toast(e.message, 'err'); }

  const reportRow = (r) => `
    <div class="row">
      <a class="row-img" href="${r.listing ? '#item-' + esc(r.listing.id) : '#admin'}"><img src="${esc(api.photoUrl(r.listing?.photos?.[0]))}" alt=""></a>
      <div class="row-main">
        <a class="row-title" href="${r.listing ? '#item-' + esc(r.listing.id) : '#admin'}">${esc(r.listing?.title ?? '(deleted listing)')}</a>
        ${r.listing?.status && r.listing.status !== 'active' ? `<span class="badge ${esc(r.listing.status)}">${esc(r.listing.status)}</span>` : ''}
        <div class="small"><b>${esc(REPORT_REASONS[r.reason] ?? r.reason)}</b>${r.details ? ' — ' + esc(r.details) : ''}</div>
        <div class="muted small">Reported by ${esc(fullName(r.reporter))} · ${timeAgo(r.created_at)}${r.listing?.contact_email ? ' · seller ' + esc(r.listing.contact_email) : ''}</div>
      </div>
      <div class="row-actions">
        ${r.listing && r.listing.status !== 'removed' ? `<button class="btn btn-sm btn-danger" data-remove="${esc(r.listing.id)}">Remove listing</button>` : ''}
        ${r.listing ? `<button class="btn btn-sm" data-ban="${esc(r.listing.seller_id)}">Suspend seller</button>` : ''}
        <button class="btn btn-sm" data-dismiss="${esc(r.id)}">Dismiss</button>
      </div>
    </div>`;
  const listingRow = (l) => `
    <div class="row">
      <a class="row-img" href="#item-${esc(l.id)}"><img src="${esc(api.photoUrl(l.photos?.[0]))}" alt=""></a>
      <div class="row-main"><a class="row-title" href="#item-${esc(l.id)}">${esc(l.title)}</a>
        ${l.status !== 'active' ? `<span class="badge ${esc(l.status)}">${esc(l.status)}</span>` : ''}
        <div class="muted small">${money(l.price)} · ${esc(fullName(l.seller))} · ${esc(l.contact_email)} · ${timeAgo(l.created_at)}</div></div>
      <div class="row-actions">
        ${l.status !== 'removed' ? `<button class="btn btn-sm btn-danger" data-remove="${esc(l.id)}">Remove</button>` : ''}
        <button class="btn btn-sm" data-ban="${esc(l.seller_id)}">Suspend seller</button>
      </div>
    </div>`;

  mount(`
  <div class="admin">
    <h1>Moderation</h1>
    ${stats ? `<div class="stats">
      <div class="stat"><b>${stats.users}</b><span>Users</span></div>
      <div class="stat"><b>${stats.active}</b><span>Active listings</span></div>
      <div class="stat"><b>${stats.sold}</b><span>Marked as sold</span></div>
      <div class="stat"><b>${stats.sold7}</b><span>Sold in last 7 days</span></div>
    </div>` : ''}
    <div class="tabs">
      <button data-tab="reports" class="${tab === 'reports' ? 'on' : ''}">Open reports${tab === 'reports' ? ` (${reports.length})` : ''}</button>
      <button data-tab="all" class="${tab === 'all' ? 'on' : ''}">All listings</button>
    </div>
    ${tab === 'all' ? `<form id="aSearch" class="admin-search"><input name="q" type="search" value="${esc(q)}" placeholder="Search by title or seller email…"><button class="btn">Search</button></form>` : ''}
    <div class="rows">${tab === 'reports'
      ? (reports.length ? reports.map(reportRow).join('') : `<div class="empty"><p class="muted">No open reports. 🎉</p></div>`)
      : (all.length ? all.map(listingRow).join('') : `<div class="empty"><p class="muted">No listings found.</p></div>`)}</div>
  </div>`, 'admin');

  const again = () => viewAdmin(tab, q);
  document.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => viewAdmin(b.dataset.tab)));
  const as = document.getElementById('aSearch');
  if (as) as.onsubmit = (e) => { e.preventDefault(); viewAdmin('all', as.q.value.trim()); };
  document.querySelectorAll('[data-remove]').forEach((b) => (b.onclick = async () => {
    if (await confirmBox('Remove listing?', 'It will be hidden from everyone and its open reports resolved.', 'Remove', true))
      busy(b, '…', async () => { await api.removeListing(b.dataset.remove); toast('Listing removed', 'ok'); again(); });
  }));
  document.querySelectorAll('[data-ban]').forEach((b) => (b.onclick = async () => {
    if (await confirmBox('Suspend seller?', 'They lose access and all their active listings are removed.', 'Suspend', true))
      busy(b, '…', async () => { await api.setBan(b.dataset.ban, true); toast('Seller suspended', 'ok'); again(); });
  }));
  document.querySelectorAll('[data-dismiss]').forEach((b) => (b.onclick = () =>
    busy(b, '…', async () => { await api.resolveReport(b.dataset.dismiss, 'dismissed'); again(); })));
}

// ── Terms / Rules / Privacy ───────────────────────────────────
function viewTerms() {
  const n = esc(CONFIG.APP_NAME), mail = esc(CONFIG.ADMIN_EMAIL);
  mount(`
  <a class="back" href="#">← Back</a>
  <article class="terms">
    <h1>Rules, Terms &amp; Privacy</h1>
    <p class="muted">Last updated: ${fmtDate(new Date().toISOString())}</p>

    <h2>1. What ${n} is</h2>
    <p>${n} is an independent, non-commercial student project that lets students and staff at UK universities post adverts for items they want to sell and contact each other by email. It is <b>not run, affiliated with or endorsed by any university</b>. University names are shown only so users can see where a seller studies or works.</p>
    <p>We only host adverts. We do not take part in any sale, process payments, hold money or items, check items, or verify what users say. Any agreement is made directly between the buyer and the seller.</p>

    <h2>2. Who can use it</h2>
    <p>Only people with a valid email address from one of the ${UNIVERSITIES.length} UK universities we support. Your university is detected from your email address and shown on your listings. You must give your real first and last name and keep your account to yourself.</p>

    <h2>3. Listing rules</h2>
    <ul>
      <li>One listing per item. Don't post the same item twice or re-post it to push it up the list.</li>
      <li>Use real photos of the actual item (at least one) and describe its condition honestly.</li>
      <li>Prices are in pounds sterling. Mark your listing as sold as soon as it's sold.</li>
      <li>Only sell things you own and are allowed to sell.</li>
      <li>Maximum ${CONFIG.MAX_ACTIVE_LISTINGS} active listings per person.</li>
    </ul>

    <h2>4. Things you can't sell</h2>
    <ul>
      <li>Weapons, knives, fireworks or anything dangerous; illegal drugs or drug paraphernalia.</li>
      <li>Alcohol, tobacco, vapes, nicotine products, prescription or pharmacy medicines.</li>
      <li>Stolen, counterfeit or replica goods; items that infringe someone's rights.</li>
      <li>Live animals; adult or offensive content.</li>
      <li>Essays, coursework, exam answers or any service that would breach academic integrity rules.</li>
      <li>Personal data, accounts, tickets sold above face value, or anything recalled or unsafe.</li>
      <li>Services, accommodation, jobs or advertising — this site is for second-hand items only.</li>
    </ul>

    <h2>5. Using other people's email addresses</h2>
    <p>A seller's email address is shown so that buyers can contact them about that item. You may use it <b>only</b> to ask about and arrange that purchase. You must not use it for spam, marketing, mailing lists, harassment, threats or anything unrelated, and you must not copy or collect addresses from the site. Misuse leads to suspension and may be reported to the user's university.</p>

    <h2>6. Staying safe</h2>
    <ul>
      <li>Meet in a busy public place during the day, or bring a friend.</li>
      <li>Inspect the item before paying. Don't pay in advance or send deposits to people you haven't met.</li>
      <li>If the seller is at another university, agree travel or postage clearly before paying; use a payment method with buyer protection for posted items.</li>
      <li>Be wary of anyone who asks for personal or bank details, or sends “payment links”.</li>
      <li>Check electrical items work, and that bikes are not stolen (ask for proof of purchase if unsure).</li>
    </ul>

    <h2>7. Reports and moderation</h2>
    <p>Anyone can report a listing. The moderator may remove any listing or suspend any account that breaks these rules, without notice. Report serious matters (threats, fraud, theft) to the police or your university's security team as well.</p>

    <h2>8. No warranties; our liability</h2>
    <p>The site is provided free “as is”. Sales between students are private sales: items are bought as described, and we do not guarantee the quality, safety, legality or existence of any item, or that users are who they say they are. To the extent the law allows, we are not responsible for any loss arising from transactions or contact between users. Nothing in these terms limits liability that cannot be limited under UK law.</p>

    <h2>9. Privacy notice (UK GDPR)</h2>
    <p><b>What we store:</b> your university email address and the university it belongs to, your first and last name, the listings and photos you post, items you save, reports you send, and basic technical login data (time of sign-in).</p>
    <p><b>Why:</b> to let you sign in, show your listings, let buyers contact you, and keep the site safe. The legal basis is our legitimate interest in running the service you asked to use.</p>
    <p><b>Who sees it:</b> other signed-in users see your name, your university, your listings and the contact email on your listings. Your saved items are visible only to you. The moderator can see reports. Data is hosted by our providers (Supabase for the database, Resend for sign-in emails) in the EU and is not sold or shared for marketing.</p>
    <p><b>How long:</b> listings stay until you delete them; deleted listings and photos are removed straight away. You can ask us to delete your account and data at any time.</p>
    <p><b>Your rights:</b> you can ask for a copy of your data, to correct it or to delete it by emailing <b>${mail}</b>. You can also complain to the Information Commissioner's Office (ico.org.uk).</p>

    <h2>10. Changes and contact</h2>
    <p>We may update these terms; the date above shows the latest version. Questions or complaints: <b>${mail}</b>.</p>
  </article>`);
}

router();
