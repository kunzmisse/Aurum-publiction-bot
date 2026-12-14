const sb = supabase.createClient(AURUM_CONFIG.url, AURUM_CONFIG.key);
const $ = id => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
let me = null, prof = null, bots = [], names = {}, filter = 'all', signup = false;

function toast(m, err) {
  const t = $('toast'); t.textContent = m; t.className = 'toast show' + (err ? ' err' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.className = 'toast', 4500);
}
function show(v) {
  document.querySelectorAll('[data-view]').forEach(s => s.hidden = s.dataset.view !== v);
  if (v === 'catalog') loadCatalog();
  if (v === 'dev') renderDev();
  if (v === 'admin') renderAdmin();
}
const isAdmin = () => prof && prof.role === 'admin';
const isDev = () => prof && (prof.role === 'developer' || prof.role === 'admin');

async function loadProfile() {
  const { data: { session } } = await sb.auth.getSession();
  me = session ? session.user : null; prof = null;
  if (me) { const r = await sb.from('profiles').select('*').eq('id', me.id).single(); prof = r.data; }
  $('who').textContent = prof ? prof.pseudo + (prof.is_premium ? ' ★' : '') : '';
  $('n-in').hidden = !!me; $('n-out').hidden = !me;
  $('n-dev').hidden = !me; $('n-adm').hidden = !isAdmin();
}

/* ---------- Galerie ---------- */
async function loadCatalog() {
  const [b, p] = await Promise.all([
    sb.from('bots').select('*').order('created_at', { ascending: false }),
    sb.from('public_profiles').select('id,pseudo')
  ]);
  if (b.error) return toast(b.error.message, true);
  bots = b.data; names = {}; (p.data || []).forEach(x => names[x.id] = x.pseudo);
  drawCatalog();
}
const canGet = b => !b.is_premium || (prof && (prof.is_premium || isAdmin() || b.owner_id === prof.id));

function drawCatalog() {
  const list = $('list'); list.replaceChildren();
  const shown = bots.filter(b => filter === 'all' || (filter === 'prem' ? b.is_premium : !b.is_premium));
  $('empty').hidden = shown.length > 0;
  shown.forEach(b => {
    const c = el('div', 'card' + (b.is_premium ? ' prem' : ''));
    if (b.cover_path) { const i = el('img', 'cover'); i.alt = ''; i.loading = 'lazy'; i.src = sb.storage.from('covers').getPublicUrl(b.cover_path).data.publicUrl; c.appendChild(i); }
    c.appendChild(el('h3', '', b.title));
    c.appendChild(el('p', '', b.description));
    const m = el('div', 'meta');
    m.appendChild(el('span', 'badge' + (b.is_premium ? ' prem' : ''), b.is_premium ? 'Premium' : 'Gratuit'));
    m.appendChild(el('span', 'price', b.price_cents > 0 ? (b.price_cents / 100).toFixed(2) + ' €' : ''));
    c.appendChild(m);
    c.appendChild(el('div', 'who', 'par ' + (names[b.owner_id] || 'inconnu')));
    const btn = el('button', 'btn small gold', !me ? 'Se connecter' : canGet(b) ? 'Télécharger' : 'Réservé aux premium');
    btn.type = 'button'; btn.style.marginTop = '.8rem';
    if (me && !canGet(b)) { btn.disabled = true; btn.className = 'btn small ghost'; }
    btn.addEventListener('click', () => getBot(b));
    c.appendChild(btn); list.appendChild(c);
  });
}
async function getBot(b) {
  if (!me) return show('auth');
  const { data, error } = await sb.storage.from('bot-files').createSignedUrl(b.file_path, 120, { download: true });
  if (error) return toast('Téléchargement refusé.', true);
  location.href = data.signedUrl;
}
$('filters').addEventListener('click', e => {
  const f = e.target.dataset.f; if (!f) return;
  filter = f; document.querySelectorAll('#filters .mode').forEach(x => x.classList.toggle('on', x === e.target)); drawCatalog();
});

/* ---------- Connexion ---------- */
function setMode(s) {
  signup = s;
  $('a-title').textContent = s ? 'Créer un compte' : 'Connexion';
  $('a-go').textContent = s ? 'S’inscrire' : 'Se connecter';
  $('a-switch').textContent = s ? 'J’ai déjà un compte' : 'Créer un compte';
  $('a-pseudo-box').hidden = !s;
}
$('a-switch').addEventListener('click', () => setMode(!signup));
$('a-form').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('a-mail').value.trim(), password = $('a-pass').value;
  if (signup) {
    const pseudo = $('a-pseudo').value.trim();
    if (!/^[A-Za-z0-9_]{3,20}$/.test(pseudo)) return toast('Pseudo : 3 à 20 lettres, chiffres ou _.', true);
    if (password.length < 8) return toast('Mot de passe : 8 caractères minimum.', true);
    const { data, error } = await sb.auth.signUp({ email, password, options: { data: { pseudo } } });
    if (error) return toast(error.message, true);
    if (!data.session) return toast('Compte créé. Confirme ton e-mail puis connecte-toi.');
  } else {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return toast('E-mail ou mot de passe incorrect.', true);
  }
  await loadProfile(); show('catalog');
});

/* ---------- Développeur ---------- */
const safe = n => n.replace(/[^A-Za-z0-9._-]/g, '_');
async function renderDev() {
  if (!me) return show('auth');
  $('dev-become').hidden = isDev(); $('dev-main').hidden = !isDev();
  if (isDev()) {
    const { data } = await sb.from('bots').select('*').eq('owner_id', me.id).order('created_at', { ascending: false });
    drawList($('mine'), data || [], false);
  }
}
function drawList(box, list, withOwner) {
  box.replaceChildren();
  if (!list.length) box.appendChild(el('p', 'who', 'Aucun bot.'));
  list.forEach(b => {
    const l = el('div', 'line');
    l.appendChild(el('span', '', b.title + (b.is_premium ? ' ★' : '') + (withOwner ? ' · ' + (names[b.owner_id] || '?') : '')));
    const d = el('button', 'btn ghost', 'Supprimer'); d.type = 'button';
    d.addEventListener('click', () => delBot(b));
    l.appendChild(d); box.appendChild(l);
  });
}
async function delBot(b) {
  if (!confirm('Supprimer « ' + b.title + ' » ?')) return;
  if (b.file_path) await sb.storage.from('bot-files').remove([b.file_path]);
  if (b.cover_path) await sb.storage.from('covers').remove([b.cover_path]);
  const { error } = await sb.from('bots').delete().eq('id', b.id);
  if (error) return toast(error.message, true);
  toast('Bot supprimé.'); show(document.querySelector('[data-view=admin]').hidden ? 'dev' : 'admin');
}
$('become').addEventListener('click', async () => {
  const { error } = await sb.rpc('become_developer');
  if (error) return toast(error.message, true);
  await loadProfile(); renderDev(); toast('Tu es maintenant développeur.');
});
$('d-form').addEventListener('submit', async e => {
  e.preventDefault();
  const f = $('d-file').files[0], c = $('d-cover').files[0], title = $('d-title').value.trim();
  if (title.length < 2) return toast('Donne un titre au bot.', true);
  if (!f) return toast('Choisis le fichier du bot.', true);
  if (f.size > 50 * 1048576 || (c && c.size > 5 * 1048576)) return toast('Fichier trop gros.', true);
  const base = prof.id + '/' + Date.now() + '-';
  const fp = base + safe(f.name); let cp = null;
  toast('Envoi en cours…');
  let r = await sb.storage.from('bot-files').upload(fp, f);
  if (r.error) return toast(r.error.message, true);
  if (c) { cp = base + safe(c.name); r = await sb.storage.from('covers').upload(cp, c); if (r.error) return toast(r.error.message, true); }
  const price = Math.max(0, Math.round(parseFloat(($('d-price').value || '0').replace(',', '.')) * 100) || 0);
  const { error } = await sb.from('bots').insert({ owner_id: prof.id, title, description: $('d-desc').value.trim(), price_cents: price, is_premium: $('d-prem').checked, file_path: fp, cover_path: cp });
  if (error) return toast(error.message, true);
  $('d-form').reset(); toast('Bot publié !'); renderDev();
});

/* ---------- Admin ---------- */
async function renderAdmin() {
  if (!isAdmin()) return show('catalog');
  const [s, u, b, p] = await Promise.all([
    sb.rpc('admin_stats'),
    sb.from('profiles').select('id,pseudo,role,is_premium').order('created_at', { ascending: false }),
    sb.from('bots').select('*').order('created_at', { ascending: false }),
    sb.from('public_profiles').select('id,pseudo')
  ]);
  if (s.error) return toast(s.error.message, true);
  (p.data || []).forEach(x => names[x.id] = x.pseudo);
  const st = $('stats'); st.replaceChildren();
  [['users', 'Utilisateurs'], ['developers', 'Développeurs'], ['premium', 'Premium'], ['bots', 'Bots']].forEach(([k, l]) => {
    const d = el('div', 'stat'); d.appendChild(el('b', '', String(s.data[k]))); d.appendChild(el('span', 'who', l)); st.appendChild(d);
  });
  const box = $('users'); box.replaceChildren();
  (u.data || []).forEach(x => {
    const l = el('div', 'line');
    l.appendChild(el('span', '', x.pseudo + ' · ' + x.role + (x.is_premium ? ' ★' : '')));
    const t = el('button', 'btn ' + (x.is_premium ? 'ghost' : 'gold'), x.is_premium ? 'Retirer premium' : 'Passer premium'); t.type = 'button';
    t.addEventListener('click', async () => {
      const r = await sb.rpc('admin_set_premium', { target: x.id, val: !x.is_premium });
      if (r.error) return toast(r.error.message, true);
      renderAdmin();
    });
    l.appendChild(t); box.appendChild(l);
  });
  drawList($('abots'), b.data || [], true);
}

/* ---------- Navigation ---------- */
$('n-cat').addEventListener('click', () => show('catalog'));
$('n-dev').addEventListener('click', () => show('dev'));
$('n-adm').addEventListener('click', () => show('admin'));
$('n-in').addEventListener('click', () => { setMode(false); show('auth'); });
$('n-out').addEventListener('click', async () => { await sb.auth.signOut(); await loadProfile(); show('catalog'); });

loadProfile().then(() => show('catalog'));

/* ---------- Menu à trois barres ---------- */
function menu(open) {
  document.body.classList.toggle('menu-open', open);
  $('burger').setAttribute('aria-expanded', String(open));
  $('burger').setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
}
$('burger').addEventListener('click', () => menu(!document.body.classList.contains('menu-open')));
$('scrim').addEventListener('click', () => menu(false));
document.addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
$('drawer').addEventListener('click', e => { if (e.target.closest('button, a')) menu(false); });
