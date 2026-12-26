/* لقيتها — نسخة تجريبية: البيانات كلها في localStorage على الجهاز.
   مفيش Firebase هنا خالص. الصور لوحدها بتروح Cloudinary. */

const CATEGORIES = [
  'كارنيه / بطاقة جامعية', 'محفظة', 'موبايل', 'سماعة', 'مفاتيح', 'ساعة',
  'كتب وملازم', 'لابتوب', 'شاحن / كابل', 'شنطة', 'مستندات', 'حاجة تانية'
];

const CLOUDINARY = { cloud: 'iumv5prf', preset: 'la2eetha_demo_unsigned' };
const ALLOWED_DOMAINS = ['eng.dmu.edu.eg', 'dmu.edu.eg'];
const ALLOWED_HINT = 'name@eng.dmu.edu.eg';
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

function isUniversityEmail(email) {
  const m = String(email || '').toLowerCase().trim().match(/^[^@\s]+@([^@\s]+\.[^@\s]+)$/);
  if (!m) return false;
  const d = m[1];
  return ALLOWED_DOMAINS.some(a => d === a || d.endsWith('.' + a));
}

/* ---------- store ---------- */
const K = { users: 'l2_users', items: 'l2_items', claims: 'l2_claims', reports: 'l2_reports', session: 'l2_session' };
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || '[]'); } catch (_) { return []; } };
const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
async function hashPw(pw) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('l2::' + pw));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

const state = {
  user: null,
  openItems: [],
  myItems: [],
  claimsOnMine: [],
  myClaims: [],
  view: 'browse',
  filters: { type: '', q: '', category: '', place: '', from: '', to: '' },
  mineTab: 'posts',
  currentItem: null,
  postType: 'lost',
  busy: false
};

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (v) => {
  if (!v) return '';
  const d = new Date(v);
  if (isNaN(d)) return '';
  return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' });
};
const dayKey = (v) => {
  const d = v ? new Date(v) : new Date();
  return isNaN(d) ? '' : d.toISOString().slice(0, 10);
};
function toast(text, ms = 2600) {
  const t = $('#toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, ms);
}
function loader(on) { $('#loader').hidden = !on; }
function msg(el, text, kind = 'err') { el.textContent = text; el.className = 'form-msg ' + kind; el.hidden = false; }

/* ---------- routing ---------- */
const VIEWS = ['auth', 'browse', 'post', 'item', 'mine', 'notifs'];
function show(view) {
  state.view = view;
  VIEWS.forEach(v => { $('#view-' + v).hidden = v !== view; });
  const signedIn = !!state.user;
  $('#topnav').hidden = !signedIn;
  $('#bottomnav').hidden = !signedIn;
  $$('.navbtn[data-nav]').forEach(b => b.classList.toggle('active', b.dataset.nav === view));
  window.scrollTo(0, 0);
}
document.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-nav]');
  if (!nav) return;
  e.preventDefault();
  const v = nav.dataset.nav;
  if (!state.user) { show('auth'); return; }
  if (v === 'browse') renderBrowse();
  if (v === 'mine') renderMine();
  if (v === 'notifs') renderNotifs();
  show(v);
});

/* ---------- auth ---------- */
$$('[data-authtab]').forEach(btn => btn.addEventListener('click', () => {
  $$('[data-authtab]').forEach(b => b.classList.toggle('active', b === btn));
  const isLogin = btn.dataset.authtab === 'login';
  $('#loginForm').hidden = !isLogin;
  $('#signupForm').hidden = isLogin;
}));

$('#signupForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = $('#signupName').value.trim();
  const email = $('#signupEmail').value.trim().toLowerCase();
  const pass = $('#signupPassword').value;
  const pass2 = $('#signupPassword2').value;
  const box = $('#signupMsg');
  box.hidden = true;
  if (name.length < 2) return msg(box, 'اكتب اسمك.');
  if (!isUniversityEmail(email)) return msg(box, 'لازم بريد جامعي — ' + ALLOWED_HINT);
  if (pass.length < 6) return msg(box, 'كلمة السر 6 حروف على الأقل.');
  if (pass !== pass2) return msg(box, 'كلمتا السر مش متطابقتين.');
  const users = read(K.users);
  if (users.some(u => u.email === email)) return msg(box, 'البريد ده متسجل قبل كده — جرّب تسجيل الدخول.');
  const user = { uid: newId(), name, email, passHash: await hashPw(pass), createdAt: Date.now() };
  users.push(user); write(K.users, users);
  localStorage.setItem(K.session, user.uid);
  startSession(user);
  toast('الحساب جاهز — دي نسخة تجريبية، البيانات على الجهاز بس');
});

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('#loginEmail').value.trim().toLowerCase();
  const pass = $('#loginPassword').value;
  const box = $('#loginMsg');
  box.hidden = true;
  if (!isUniversityEmail(email)) return msg(box, 'لازم بريد جامعي — ' + ALLOWED_HINT);
  const user = read(K.users).find(u => u.email === email);
  if (!user) return msg(box, 'مفيش حساب بالبريد ده على الجهاز.');
  if (user.passHash !== await hashPw(pass)) return msg(box, 'كلمة السر غلط.');
  localStorage.setItem(K.session, user.uid);
  startSession(user);
});

$('#resetBtn').addEventListener('click', () => {
  msg($('#loginMsg'), 'النسخة التجريبية مفيش فيها استرجاع كلمة سر — اعمل حساب جديد.', 'ok');
});

function demoSignOut() {
  localStorage.removeItem(K.session);
  state.user = null;
  state.openItems = []; state.myItems = []; state.myClaims = []; state.claimsOnMine = [];
  show('auth');
}
document.addEventListener('click', (e) => {
  if (e.target.closest('#signOutBtn, .signout-btn')) demoSignOut();
});

// على الموبايل مفيش شريط علوي، فبنضيف زرار خروج في صفحة «إعلاناتي»
document.addEventListener('DOMContentLoaded', () => {});
(function addMobileSignOut() {
  const head = document.querySelector('#view-mine .page-head');
  if (!head || head.querySelector('.signout-btn')) return;
  const btn = document.createElement('button');
  btn.className = 'btn ghost signout-btn';
  btn.textContent = 'خروج من الحساب';
  const actions = head.querySelector('.head-actions') || head;
  actions.appendChild(btn);
})();

function startSession(user) {
  state.user = { uid: user.uid, name: user.name, email: user.email, emailVerified: false };
  renderBrowse().then(() => show('browse'));
}

function restoreSession() {
  const id = localStorage.getItem(K.session);
  const user = id ? read(K.users).find(u => u.uid === id) : null;
  if (user) { startSession(user); return; }
  show('auth');
}

/* ---------- categories + dates ---------- */
function fillCategories() {
  CATEGORIES.forEach(c => {
    const o = document.createElement('option'); o.value = c; o.textContent = c; $('#fCategory').appendChild(o);
    const p = document.createElement('option'); p.value = c; p.textContent = c; $('#pCategory').appendChild(p);
  });
}
fillCategories();
$('#pDate').value = new Date().toISOString().slice(0, 10);

/* ---------- browse ---------- */
function loadOpenItems() {
  state.openItems = read(K.items)
    .filter(i => i.status === 'open' && !i.hidden)
    .sort((a, b) => b.createdAt - a.createdAt);
}

function matchesFilters(it) {
  const f = state.filters;
  if (f.type && it.type !== f.type) return false;
  if (f.category && it.category !== f.category) return false;
  if (f.place && !String(it.place || '').toLowerCase().includes(f.place.toLowerCase())) return false;
  if (f.from && dayKey(it.date) < f.from) return false;
  if (f.to && dayKey(it.date) > f.to) return false;
  if (f.q) {
    const hay = (it.title + ' ' + it.description + ' ' + it.place + ' ' + it.category).toLowerCase();
    if (!hay.includes(f.q.toLowerCase())) return false;
  }
  return true;
}

function itemCard(it) {
  const isLost = it.type === 'lost';
  const thumb = it.photoUrl ? `<img src="${esc(it.photoUrl)}" alt="" loading="lazy">` : (isLost ? '🔎' : '🎒');
  return `<article class="item-card" data-item="${esc(it.id)}">
    <div class="item-thumb">${thumb}</div>
    <div class="item-body">
      <div class="item-title">
        <span>${esc(it.title)}</span>
        <span class="pill ${isLost ? 'lost' : 'found'}">${isLost ? 'مفقود' : 'معثور عليه'}</span>
      </div>
      <div class="item-meta"><span>📍 ${esc(it.place || '—')}</span><span>🗓 ${esc(fmtDate(it.date))}</span></div>
      <div class="item-meta"><span>${esc(it.category || '')}</span></div>
    </div>
  </article>`;
}

async function renderBrowse() {
  loadOpenItems();
  const rows = state.openItems.filter(matchesFilters);
  $('#itemsGrid').innerHTML = rows.map(itemCard).join('');
  $('#browseCount').textContent = rows.length ? `${rows.length} إعلان مفتوح` : '';
  $('#browseEmpty').hidden = rows.length > 0;
  $$('#itemsGrid .item-card').forEach(c => c.addEventListener('click', () => openItem(c.dataset.item)));
}

$('#typeFilter').addEventListener('click', (e) => {
  const b = e.target.closest('.seg'); if (!b) return;
  $$('#typeFilter .seg').forEach(x => x.classList.toggle('active', x === b));
  state.filters.type = b.dataset.type;
  renderBrowse();
});
['fSearch', 'fCategory', 'fPlace', 'fFrom', 'fTo'].forEach(id => {
  $('#' + id).addEventListener('input', () => {
    state.filters.q = $('#fSearch').value.trim();
    state.filters.category = $('#fCategory').value;
    state.filters.place = $('#fPlace').value.trim();
    state.filters.from = $('#fFrom').value;
    state.filters.to = $('#fTo').value;
    renderBrowse();
  });
});
$('#clearFilters').addEventListener('click', () => {
  state.filters = { type: '', q: '', category: '', place: '', from: '', to: '' };
  $('#fSearch').value = ''; $('#fCategory').value = ''; $('#fPlace').value = ''; $('#fFrom').value = ''; $('#fTo').value = '';
  $$('#typeFilter .seg').forEach(x => x.classList.toggle('active', x.dataset.type === ''));
  renderBrowse();
});

/* ---------- post ---------- */
$('#postType').addEventListener('click', (e) => {
  const b = e.target.closest('.seg'); if (!b) return;
  $$('#postType .seg').forEach(x => x.classList.toggle('active', x === b));
  state.postType = b.dataset.type;
});

$('#pPhoto').addEventListener('change', () => {
  const f = $('#pPhoto').files?.[0];
  const prev = $('#photoPreview');
  if (!f) { prev.hidden = true; prev.innerHTML = ''; return; }
  prev.innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`;
  prev.hidden = false;
});

function downscale(file, maxSide = 1600, quality = 0.85) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      if (scale >= 1 && file.size < 900 * 1024) { resolve(file); return; }
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => resolve(b || file), 'image/jpeg', quality);
    };
    img.onerror = () => resolve(file);
    img.src = URL.createObjectURL(file);
  });
}

async function uploadPhoto(file) {
  if (!state.user) throw new Error('لازم تسجل دخول الأول');
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) throw new Error('الصور بس (JPG أو PNG أو WebP)');
  if (file.size > MAX_UPLOAD_BYTES) throw new Error('الصورة أكبر من 5 ميجا — صغّرها وجرّب تاني');
  const blob = await downscale(file);
  const fd = new FormData();
  fd.append('file', blob, 'item.jpg');
  fd.append('upload_preset', CLOUDINARY.preset);
  fd.append('folder', 'demo/u/' + state.user.uid);
  fd.append('tags', 'uid_demo-' + state.user.uid + ',la2eetha,demo');
  const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY.cloud}/image/upload`, { method: 'POST', body: fd });
  if (!res.ok) {
    let detail = '';
    try { const j = await res.json(); detail = j?.error?.message || ''; } catch (_) {}
    throw new Error('فشل رفع الصورة' + (detail ? ': ' + detail : ''));
  }
  const data = await res.json();
  return { url: data.secure_url, publicId: data.public_id };
}

$('#postForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (state.busy) return;
  const box = $('#postMsg');
  box.hidden = true;
  const title = $('#pTitle').value.trim();
  const category = $('#pCategory').value;
  const description = $('#pDescription').value.trim();
  const place = $('#pPlace').value.trim();
  const date = $('#pDate').value;
  if (title.length < 2) return msg(box, 'اكتب اسم الغرض.');
  if (!category) return msg(box, 'اختار التصنيف.');
  if (description.length < 5) return msg(box, 'اكتب وصف أوضح.');
  if (!place) return msg(box, 'اكتب المكان.');
  if (!date) return msg(box, 'اختار التاريخ.');

  state.busy = true;
  $('#postBtn').disabled = true;
  loader(true);
  try {
    let photoUrl = '', photoPublicId = '';
    const file = $('#pPhoto').files?.[0];
    if (file) {
      const up = await uploadPhoto(file);
      photoUrl = up.url; photoPublicId = up.publicId;
    }
    const items = read(K.items);
    const item = {
      id: newId(),
      ownerId: state.user.uid,
      ownerName: state.user.name,
      type: state.postType,
      title, category, description, place, date,
      photoUrl, photoPublicId,
      status: 'open', hidden: false,
      createdAt: Date.now(), updatedAt: Date.now()
    };
    items.push(item); write(K.items, items);
    $('#postForm').reset();
    $('#pDate').value = new Date().toISOString().slice(0, 10);
    $('#photoPreview').hidden = true; $('#photoPreview').innerHTML = '';
    toast(state.postType === 'lost' ? 'الإعلان اتنشر — ربنا يرجّعلك حاجتك' : 'الإعلان اتنشر — شكرًا إنك ساعدت حد');
    openItem(item.id);
  } catch (err) {
    msg(box, err?.message?.startsWith('فشل') ? err.message : (err?.message || 'حصلت مشكلة'));
  } finally {
    state.busy = false; $('#postBtn').disabled = false; loader(false);
  }
});

/* ---------- item detail ---------- */
function findItem(id) { return read(K.items).find(i => i.id === id); }

function openItem(id) {
  const it = findItem(id);
  if (!it) { toast('الإعلان مش موجود'); show('browse'); return; }
  state.currentItem = it;
  const claims = it.ownerId === state.user.uid
    ? read(K.claims).filter(c => c.itemId === it.id).sort((a, b) => b.createdAt - a.createdAt)
    : [];
  renderItem(it, claims);
  show('item');
}

function renderItem(it, claims) {
  const isOwner = it.ownerId === state.user.uid;
  const isLost = it.type === 'lost';
  const photo = it.photoUrl ? `<img src="${esc(it.photoUrl)}" alt="">` : (isLost ? '🔎' : '🎒');

  let html = `<article class="detail">
    <div class="detail-photo">${photo}</div>
    <div class="detail-body">
      <div class="item-title" style="margin-bottom:4px">
        <h2>${esc(it.title)}</h2>
        <span class="pill ${isLost ? 'lost' : 'found'}">${isLost ? 'مفقود' : 'معثور عليه'}</span>
      </div>
      ${it.status === 'resolved' ? '<p class="pill resolved" style="display:inline-block;margin-bottom:10px">تم استرجاعه / مغلق</p>' : ''}
      ${it.hidden ? '<p class="pill resolved" style="display:inline-block;margin-bottom:10px">مخفي من القائمة</p>' : ''}
      <div class="detail-rows">
        <div class="detail-row"><b>التصنيف</b><span>${esc(it.category || '—')}</span></div>
        <div class="detail-row"><b>المكان</b><span>${esc(it.place || '—')}</span></div>
        <div class="detail-row"><b>التاريخ</b><span>${esc(fmtDate(it.date))}</span></div>
        <div class="detail-row"><b>الناشر</b><span>${esc(it.ownerName || 'مستخدم')}</span></div>
      </div>
      <div class="detail-desc">${esc(it.description || '')}</div>`;

  if (isOwner) {
    html += `<div class="panel">
      <h3>إدارة الإعلان</h3>
      <p class="muted">طلبات الاسترداد وبيانات إثبات الملكية بتظهر لك إنت بس — مش ظاهرة لأي حد تاني.</p>
      <div class="claim-actions">
        ${it.status === 'open'
          ? `<button class="btn primary" data-act="resolve">تم استرجاع الغرض — إغلاق الإعلان</button>`
          : `<button class="btn ghost" data-act="reopen">إعادة فتح الإعلان</button>`}
        ${it.hidden
          ? `<button class="btn ghost" data-act="unhide">إظهار في القائمة</button>`
          : `<button class="btn ghost" data-act="hide">إخفاء من القائمة</button>`}
        <button class="btn danger" data-act="delete">حذف الإعلان</button>
      </div>
    </div>
    <div class="panel">
      <h3>طلبات الاسترداد (${claims.length})</h3>
      ${claims.length ? claims.map(claimBlock).join('') : '<p class="muted">لسه محدش بعت طلب استرداد.</p>'}
    </div>`;
  } else if (it.status === 'open') {
    html += `<div class="panel">
      <h3>الغرض ده بتاعك؟</h3>
      <p class="muted">ابعت طلب استرداد واكتب تفاصيل تثبت إنه بتاعك. التفاصيل دي بتوصل لناشر الإعلان بس.</p>
      <form id="claimForm" class="auth-form" style="margin-top:10px">
        <label>تفاصيل إثبات الملكية
          <textarea id="cProof" rows="3" required minlength="5" maxlength="800" placeholder="اكتب الحاجة اللي تثبت إنه بتاعك — متكتبهاش في الوصف العام"></textarea>
        </label>
        <label>طريقة التواصل معاك <span class="muted">(تظهر للناشر بس)</span>
          <input type="text" id="cContact" maxlength="120" placeholder="رقم موبايل أو تليجرام">
        </label>
        <button type="submit" class="btn primary" id="claimBtn">ابعت طلب الاسترداد</button>
        <p class="form-msg" id="claimMsg" hidden></p>
      </form>
    </div>
    <details class="report-box panel">
      <summary>الإبلاغ عن الإعلان</summary>
      <form id="reportForm" class="auth-form" style="margin-top:10px">
        <label>سبب الإبلاغ
          <select id="rReason">
            <option>إعلان مشبوه أو مضلل</option>
            <option>محتوى غير لائق</option>
            <option>بيانات شخصية ظاهرة في الإعلان</option>
            <option>سبب تاني</option>
          </select>
        </label>
        <button type="submit" class="btn danger" id="reportBtn">ابعت الإبلاغ</button>
        <p class="form-msg" id="reportMsg" hidden></p>
      </form>
    </details>`;
  } else {
    html += `<div class="panel"><p class="notice">الإعلان ده اتقفل — الغرض اترجّع لصاحبه.</p></div>`;
  }
  html += `</div></article>`;
  $('#itemDetail').innerHTML = html;

  if (isOwner) {
    $('[data-act="resolve"]')?.addEventListener('click', () => setStatus(it, 'resolved'));
    $('[data-act="reopen"]')?.addEventListener('click', () => setStatus(it, 'open'));
    $('[data-act="hide"]')?.addEventListener('click', () => setHidden(it, true));
    $('[data-act="unhide"]')?.addEventListener('click', () => setHidden(it, false));
    $('[data-act="delete"]')?.addEventListener('click', () => removeItem(it));
    $$('#itemDetail [data-claim-accept]').forEach(b => b.addEventListener('click', () => decideClaim(b.dataset.claimAccept, 'accepted')));
    $$('#itemDetail [data-claim-reject]').forEach(b => b.addEventListener('click', () => decideClaim(b.dataset.claimReject, 'rejected')));
  }
  const rf = $('#reportForm');
  if (rf) rf.addEventListener('submit', (e) => sendReport(e, it));
  const cf = $('#claimForm');
  if (cf) cf.addEventListener('submit', (e) => sendClaim(e, it));
}

function claimBlock(c) {
  const st = c.status || 'pending';
  const label = st === 'accepted' ? 'مقبول' : st === 'rejected' ? 'مرفوض' : 'قيد المراجعة';
  return `<div class="claim">
    <div class="claim-head"><span>${esc(c.claimantName || 'مستخدم')}</span><span class="pill ${st}">${label}</span></div>
    <div class="claim-proof">${esc(c.proof || '')}</div>
    ${c.contact ? `<div class="item-meta" style="margin-top:6px"><span dir="ltr">📞 ${esc(c.contact)}</span></div>` : ''}
    <div class="item-meta"><span>${esc(fmtDate(c.createdAt))}</span></div>
    ${st === 'pending' ? `<div class="claim-actions">
      <button class="btn primary" data-claim-accept="${esc(c.id)}">قبول الطلب</button>
      <button class="btn danger" data-claim-reject="${esc(c.id)}">رفض</button>
    </div>` : ''}
  </div>`;
}

function patchItem(id, patch) {
  const items = read(K.items);
  const i = items.findIndex(x => x.id === id);
  if (i < 0 || items[i].ownerId !== state.user.uid) throw new Error('مش مسموح');
  items[i] = { ...items[i], ...patch, updatedAt: Date.now() };
  write(K.items, items);
  return items[i];
}

function setStatus(it, status) {
  try {
    patchItem(it.id, { status });
    toast(status === 'resolved' ? 'تم إغلاق الإعلان' : 'تم إعادة فتح الإعلان');
    openItem(it.id);
  } catch (err) { toast(err.message); }
}

function setHidden(it, hidden) {
  try {
    patchItem(it.id, { hidden });
    toast(hidden ? 'الإعلان اتحجب من القائمة' : 'الإعلان رجع للقائمة');
    openItem(it.id);
  } catch (err) { toast(err.message); }
}

function removeItem(it) {
  if (!confirm('تحذف الإعلان نهائيًا؟')) return;
  write(K.items, read(K.items).filter(x => !(x.id === it.id && x.ownerId === state.user.uid)));
  write(K.claims, read(K.claims).filter(c => c.itemId !== it.id));
  toast('الإعلان اتحذف');
  renderBrowse();
  show('browse');
}

function sendClaim(e, it) {
  e.preventDefault();
  const box = $('#claimMsg');
  box.hidden = true;
  const proof = $('#cProof').value.trim();
  const contact = $('#cContact').value.trim();
  if (proof.length < 5) return msg(box, 'اكتب تفاصيل أوضح تثبت الملكية.');
  const claims = read(K.claims);
  if (claims.some(c => c.itemId === it.id && c.claimantId === state.user.uid)) {
    return msg(box, 'إنت بعت طلب على الإعلان ده قبل كده.');
  }
  claims.push({
    id: newId(), itemId: it.id, itemTitle: it.title, ownerId: it.ownerId,
    claimantId: state.user.uid, claimantName: state.user.name,
    proof, contact, status: 'pending', createdAt: Date.now()
  });
  write(K.claims, claims);
  msg(box, 'طلبك وصل لناشر الإعلان. هيتواصل معاك لو التفاصيل مطابقة.', 'ok');
  $('#cProof').value = ''; $('#cContact').value = '';
}

function decideClaim(claimId, status) {
  const claims = read(K.claims);
  const c = claims.find(x => x.id === claimId);
  if (!c || c.ownerId !== state.user.uid) { toast('مش مسموح'); return; }
  c.status = status;
  write(K.claims, claims);
  toast(status === 'accepted' ? 'تم قبول الطلب' : 'تم رفض الطلب');
  if (state.currentItem) openItem(state.currentItem.id);
}

function sendReport(e, it) {
  e.preventDefault();
  const box = $('#reportMsg');
  box.hidden = true;
  if (it.ownerId === state.user.uid) return msg(box, 'مش ممكن تبلّغ عن إعلانك.');
  const reports = read(K.reports);
  reports.push({ id: newId(), itemId: it.id, itemTitle: it.title, reporterId: state.user.uid, reason: $('#rReason').value, createdAt: Date.now() });
  write(K.reports, reports);
  msg(box, 'وصلنا البلاغ، شكرًا. الإعلان هيتراجع.', 'ok');
  $('#reportBtn').disabled = true;
}

/* ---------- my data ---------- */
function loadMine() {
  const uid = state.user.uid;
  state.myItems = read(K.items).filter(i => i.ownerId === uid).sort((a, b) => b.createdAt - a.createdAt);
  state.myClaims = read(K.claims).filter(c => c.claimantId === uid).sort((a, b) => b.createdAt - a.createdAt);
  state.claimsOnMine = read(K.claims).filter(c => c.ownerId === uid);
  updateBadge();
}

$('#mineTabs').addEventListener('click', (e) => {
  const b = e.target.closest('.seg'); if (!b) return;
  $$('#mineTabs .seg').forEach(x => x.classList.toggle('active', x === b));
  state.mineTab = b.dataset.mine;
  renderMineList();
});

function renderMine() {
  loadMine();
  $('#mineUser').textContent = state.user.email + ' · حساب تجريبي على الجهاز';
  renderMineList();
}

function renderMineList() {
  const box = $('#mineList');
  const empty = $('#mineEmpty');
  if (state.mineTab === 'posts') {
    const rows = state.myItems;
    box.innerHTML = rows.map(it => {
      const c = state.claimsOnMine.filter(x => x.itemId === it.id);
      const pending = c.filter(x => (x.status || 'pending') === 'pending').length;
      const isLost = it.type === 'lost';
      return `<article class="item-card" data-item="${esc(it.id)}">
        <div class="item-thumb">${it.photoUrl ? `<img src="${esc(it.photoUrl)}" alt="" loading="lazy">` : (isLost ? '🔎' : '🎒')}</div>
        <div class="item-body">
          <div class="item-title"><span>${esc(it.title)}</span>
            <span class="pill ${it.status === 'resolved' ? 'resolved' : (isLost ? 'lost' : 'found')}">
              ${it.status === 'resolved' ? 'مغلق' : (isLost ? 'مفقود' : 'معثور')}
            </span>
          </div>
          <div class="item-meta"><span>${esc(fmtDate(it.date))}</span><span>${esc(it.place || '')}</span></div>
          <div class="item-meta"><span>${c.length ? `📨 ${c.length} طلب استرداد` : 'مفيش طلبات'}</span>${pending ? `<span class="pill pending">${pending} جديد</span>` : ''}</div>
        </div>
      </article>`;
    }).join('');
    empty.hidden = rows.length > 0;
  } else {
    const rows = state.myClaims;
    box.innerHTML = rows.map(c => {
      const st = c.status || 'pending';
      const label = st === 'accepted' ? 'مقبول' : st === 'rejected' ? 'مرفوض' : 'قيد المراجعة';
      return `<article class="item-card" data-item="${esc(c.itemId)}">
        <div class="item-thumb">📨</div>
        <div class="item-body">
          <div class="item-title"><span>${esc(c.itemTitle || 'إعلان')}</span><span class="pill ${st}">${label}</span></div>
          <div class="item-meta"><span>${esc(fmtDate(c.createdAt))}</span></div>
          <div class="item-meta"><span>${esc((c.proof || '').slice(0, 60))}${(c.proof || '').length > 60 ? '…' : ''}</span></div>
        </div>
      </article>`;
    }).join('');
    empty.hidden = rows.length > 0;
  }
  $$('#mineList .item-card').forEach(c => c.addEventListener('click', () => openItem(c.dataset.item)));
}

/* ---------- notifications ---------- */
function buildNotifications() {
  const out = [];
  const myId = state.user.uid;
  state.claimsOnMine.forEach(c => {
    const st = c.status || 'pending';
    out.push({
      icon: st === 'pending' ? '📨' : (st === 'accepted' ? '✅' : '↩️'),
      title: st === 'pending'
        ? `${c.claimantName || 'مستخدم'} بعت طلب استرداد على «${c.itemTitle || 'إعلانك'}»`
        : `طلب استرداد على «${c.itemTitle || 'إعلانك'}» اتحول لـ${st === 'accepted' ? 'مقبول' : 'مرفوض'}`,
      sub: st === 'pending' ? 'افتح الإعلان تشوف بيانات إثبات الملكية' : '',
      itemId: c.itemId, ts: c.createdAt
    });
  });
  state.myClaims.filter(c => (c.status || 'pending') !== 'pending').forEach(c => {
    out.push({
      icon: c.status === 'accepted' ? '🎉' : '🙏',
      title: c.status === 'accepted'
        ? `طلبك على «${c.itemTitle || 'إعلان'}» اتقبل — كلّم ناشر الإعلان`
        : `طلبك على «${c.itemTitle || 'إعلان'}» اترفض`,
      sub: 'التفاصيل في «إعلاناتي» ← طلبات الاسترداد',
      itemId: c.itemId, ts: c.createdAt
    });
  });
  const myLost = state.myItems.filter(i => i.type === 'lost' && i.status === 'open');
  myLost.forEach(mine => {
    state.openItems
      .filter(o => o.ownerId !== myId && o.type === 'found' && o.category === mine.category)
      .filter(o => o.createdAt > mine.createdAt)
      .forEach(o => out.push({
        icon: '🔗',
        title: `إعلان معثور عليه قد يطابق مفقودك: «${o.title}»`,
        sub: `${o.place || ''} · ${fmtDate(o.date)}`,
        itemId: o.id, ts: o.createdAt
      }));
  });
  out.sort((a, b) => b.ts - a.ts);
  return out;
}

function updateBadge() {
  const n = buildNotifications().length;
  const badge = $('#notifBadge'), dot = $('#notifDot');
  if (badge) { badge.textContent = n > 9 ? '9+' : String(n); badge.hidden = n === 0; }
  if (dot) dot.hidden = n === 0;
}

function renderNotifs() {
  loadMine(); loadOpenItems();
  const rows = buildNotifications();
  $('#notifsList').innerHTML = rows.map(n => `<div class="notif" data-item="${esc(n.itemId || '')}">
    <div class="notif-ico">${n.icon}</div>
    <div class="notif-body">
      <div class="notif-title">${esc(n.title)}</div>
      ${n.sub ? `<div class="notif-sub">${esc(n.sub)}</div>` : ''}
    </div>
  </div>`).join('');
  $('#notifsEmpty').hidden = rows.length > 0;
  $$('#notifsList .notif').forEach(el => el.addEventListener('click', () => {
    if (el.dataset.item) openItem(el.dataset.item);
  }));
}

/* ---------- boot ---------- */
show('auth');
restoreSession();
