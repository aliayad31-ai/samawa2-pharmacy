/* منصة شعبة الصيدلة - قطاع السماوة الثاني */
'use strict';
const SUPABASE_URL = 'https://rscvcqkzxskycalgyctw.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJzY3ZjcWt6eHNreWNhbGd5Y3R3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwOTU4NjMsImV4cCI6MjExMjY3MTg2M30.tdZSAmlgli2TXH-dZFMvRVPBMTa-9w__xbEp5VdTbEg';
const ADMIN_EMAIL = 'admin@samawa2.iq';
const SECTOR = 'قطاع السماوة الثاني';
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

const SECTIONS = [
  { key: 'missing', title: 'مفقود', c: '#c0392b', bg: '#fbeeed', full: 'المواد المفقودة', none: 'لا توجد مواد مفقودة', hint: 'المادة غير موجودة نهائياً في صيدلية المركز.' },
  { key: 'scarce', title: 'شحيح', c: '#94600f', bg: '#fdf5e4', full: 'المواد الشحيحة', none: 'لا توجد مواد شحيحة', hint: 'المادة موجودة لكنها لا تكفي المركز لمدة شهر.' },
  { key: 'near_expiry', title: 'قريبة نفاد', c: '#6b46c1', bg: '#f2eefb', full: 'المواد القريبة النفاد', none: 'لا توجد مواد قريبة النفاد', hint: 'المواد التي تنتهي صلاحيتها خلال 9 أشهر أو أقل.' },
  { key: 'surplus', title: 'فائض', c: '#2b6cb0', bg: '#eaf2fb', full: 'المواد الفائضة', none: 'لا توجد مواد فائضة', hint: 'الكمية الزائدة عن حاجة المركز.' },
];
const SEC = Object.fromEntries(SECTIONS.map(s => [s.key, s]));
const MONTHS = ['كانون الثاني','شباط','آذار','نيسان','أيار','حزيران','تموز','آب','أيلول','تشرين الأول','تشرين الثاني','كانون الأول'];

const S = { session: null, profile: null, centres: [], items: [], itemById: {}, needs: {}, periods: [] };
const $ = sel => document.querySelector(sel);
const app = () => $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const enDigits = v => String(v ?? '').replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 0x660).replace(/[\u06F0-\u06F9]/g, d => d.charCodeAt(0) - 0x6F0);
const toNum = v => { const t = enDigits(v).trim().replace(/[\u066C,\s]/g, '').replace(/\u066B/g, '.'); return t === '' ? null : Number(t); };
const fmtN = n => (n === null || n === undefined || n === '') ? '' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const periodName = p => p ? `${MONTHS[p.month - 1]} ${p.year}` : '';
const fmtExp = d => { if (!d) return ''; const [y, m] = d.split('-'); return `${m}/${y}`; };
const fmtDate = d => d ? new Date(d).toLocaleDateString('en-GB') : '';
function theme(sec) { const r = document.documentElement.style; if (sec) r.setProperty('--sc', sec.c); else r.removeProperty('--sc'); }
function toast(msg, ms = 2500) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.add('hidden'), ms); }
function openSheet(html) { $('#sheetBody').innerHTML = html; $('#sheet').classList.remove('hidden'); }
function closeSheet() { $('#sheet').classList.add('hidden'); $('#sheetBody').innerHTML = ''; }
document.addEventListener('click', e => { if (e.target.matches('[data-close]')) closeSheet(); });
function monthsUntil(dateStr) { const d = new Date(dateStr + 'T00:00:00'); const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + (d.getMonth() - n.getMonth()); }
function errMsg(e) { const m = (e && (e.message || e.error_description)) || String(e); if (/Invalid login/i.test(m)) return 'كلمة المرور غير صحيحة. تأكد منها وأعد المحاولة.'; if (/fetch|network/i.test(m)) return 'لا يوجد اتصال بالإنترنت أو الاتصال ضعيف. أعد المحاولة.'; return m; }
async function q(promise) { const { data, error } = await promise; if (error) throw error; return data; }

/* ---------------- Boot & auth ---------------- */
async function boot() {
  try {
    const { data } = await db.auth.getSession();
    S.session = data.session;
    if (!S.session) return renderLogin();
    await afterLogin();
  } catch (e) { app().innerHTML = `<div class="pad err">${esc(errMsg(e))}</div>`; }
}

async function renderLogin(msg) {
  theme(null);
  app().innerHTML = `<div class="login"><div class="logo"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="M9.7 8.7l4.6 6.6"/></svg></div>
    <h2 class="center" style="margin:0">شعبة الصيدلة</h2><p class="center muted" style="margin:4px 0 20px">${SECTOR}</p>
    <div class="card"><label class="f">المركز الصحي</label><select id="lgC" class="i"><option value="">جارِ تحميل المراكز…</option></select>
    <label class="f">كلمة المرور</label><input id="lgP" class="i" type="password" autocomplete="current-password">
    <div id="lgE"></div><div style="height:14px"></div><button id="lgB" class="btn block">دخول</button></div>
    <p class="center muted small">إذا نسيت كلمة المرور، راجع مسؤول شعبة الصيدلة.</p></div>`;
  if (msg) $('#lgE').innerHTML = `<div class="err">${esc(msg)}</div>`;
  try {
    const cs = await q(db.from('centres').select('id,name,login_email,sort,is_store').order('sort'));
    const last = localStorage.getItem('lastLogin') || '';
    $('#lgC').innerHTML = `<option value="">اختر المركز…</option>` + cs.map(c => `<option value="${esc(c.login_email)}" ${last === c.login_email ? 'selected' : ''}>${c.is_store ? '' : 'م ص '}${esc(c.name)}</option>`).join('') + `<option value="${ADMIN_EMAIL}" ${last === ADMIN_EMAIL ? 'selected' : ''}>مسؤول شعبة الصيدلة</option>`;
  } catch (e) { $('#lgE').innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; }
  const setMode = () => { $('#lgP').inputMode = $('#lgC').value === ADMIN_EMAIL ? 'text' : 'numeric'; };
  $('#lgC').onchange = setMode; setMode();
  $('#lgP').onkeydown = e => { if (e.key === 'Enter') $('#lgB').click(); };
  $('#lgB').onclick = async () => {
    const email = $('#lgC').value, password = enDigits($('#lgP').value.trim());
    if (!email) return $('#lgE').innerHTML = `<div class="err">اختر المركز أولاً.</div>`;
    if (!password) return $('#lgE').innerHTML = `<div class="err">اكتب كلمة المرور.</div>`;
    $('#lgB').disabled = true; $('#lgB').textContent = 'جارِ الدخول…';
    const { data, error } = await db.auth.signInWithPassword({ email, password });
    if (error) { $('#lgB').disabled = false; $('#lgB').textContent = 'دخول'; return $('#lgE').innerHTML = `<div class="err">${esc(errMsg(error))}</div>`; }
    localStorage.setItem('lastLogin', email);
    S.session = data.session; await afterLogin();
  };
}

async function logout() { await db.auth.signOut(); S.session = null; S.profile = null; renderLogin(); }

async function afterLogin() {
  app().innerHTML = `<div class="center muted pad">جارِ التحميل…</div>`;
  const prof = await q(db.from('profiles').select('role,centre_id').eq('user_id', S.session.user.id).maybeSingle());
  if (!prof) { await db.auth.signOut(); return renderLogin('هذا الحساب غير مربوط بمركز. راجع مسؤول الشعبة.'); }
  S.profile = prof;
  const [centres, items, periods] = await Promise.all([
    q(db.from('centres').select('*').order('sort')),
    q(db.from('items').select('*').order('name')),
    q(db.from('periods').select('*').order('year', { ascending: false }).order('month', { ascending: false })),
  ]);
  S.centres = centres; S.items = items; S.periods = periods;
  S.itemById = Object.fromEntries(items.map(i => [i.id, i]));
  if (prof.role === 'admin') { S.needsAll = await loadAllNeeds(); return adminHome(); }
  S.centre = centres.find(c => c.id === prof.centre_id);
  const needs = await q(db.from('centre_needs').select('item_id,annual_need').eq('centre_id', prof.centre_id));
  S.needs = Object.fromEntries(needs.map(n => [n.item_id, Number(n.annual_need)]));
  centreHome();
}

async function loadAllNeeds() {
  const all = []; let from = 0;
  while (true) { const part = await q(db.from('centre_needs').select('item_id,centre_id,annual_need').range(from, from + 999)); all.push(...part); if (part.length < 1000) break; from += 1000; }
  const m = {}; all.forEach(n => { (m[n.centre_id] ||= {})[n.item_id] = Number(n.annual_need); }); return m;
}

/* ---------------- Centre side ---------------- */
function centreHeader(sub, back) {
  return `<header class="top">${back ? `<button id="hBack">→ رجوع</button>` : ''}<h1>${esc(S.centre.is_store ? S.centre.name : 'م ص ' + S.centre.name)}<div class="sub">${esc(sub || SECTOR)}</div></h1><button id="hOut">خروج</button></header>`;
}
function bindHeader(backFn) { $('#hOut').onclick = logout; if (backFn && $('#hBack')) $('#hBack').onclick = backFn; }

async function centreHome() {
  theme(null);
  const [reps, reqs] = await Promise.all([q(db.from('reports').select('id,period_id,status,submitted_at,none_sections,report_lines(section)').eq('centre_id', S.centre.id)), q(db.from('item_requests').select('*').eq('centre_id', S.centre.id).order('created_at', { ascending: false }).limit(10))]);
  const reqB = r => r.status === 'added' ? '<span class="badge b-ok">أُضيفت للقائمة</span>' : r.status === 'rejected' ? '<span class="badge b-no">مرفوض</span>' : '<span class="badge b-dr">قيد المراجعة</span>';
  const byP = Object.fromEntries(reps.map(r => [r.period_id, r]));
  const open = S.periods.filter(p => p.is_open), closed = S.periods.filter(p => !p.is_open);
  const card = p => { const r = byP[p.id]; const st = r?.status === 'submitted' ? `<span class="badge b-ok">تم الإرسال</span>` : r ? `<span class="badge b-dr">قيد الإعداد</span>` : `<span class="badge b-no">لم يبدأ</span>`;
    const nd = r ? SECTIONS.filter(s => (r.none_sections || []).includes(s.key) || (r.report_lines || []).some(l => l.section === s.key)).length : 0;
    const act = r?.status === 'submitted' ? (p.is_open ? 'عرض أو تعديل الموقف' : 'عرض الموقف') : !p.is_open ? 'عرض الموقف' : r ? 'إكمال الموقف' : 'بدء الموقف';
    return `<div class="card pcard" data-p="${p.id}"><div class="row"><h3 class="grow">الموقف الشهري - ${esc(periodName(p))}</h3>${st}</div><div class="small muted">${p.is_open ? (p.deadline ? 'آخر موعد للتسليم: ' + fmtDate(p.deadline) : 'مفتوح') : 'مغلق'}</div>${r && r.status !== 'submitted' && p.is_open ? `<div class="prog"><div class="bar"><span style="width:${nd * 25}%"></span></div><span class="small">${nd} من 4 أقسام مكتملة</span></div>` : ''}${p.is_open || r ? `<button class="btn ${p.is_open && r?.status !== 'submitted' ? '' : 'light'} block" style="margin-top:12px">${act}</button>` : ''}</div>`; };
  app().innerHTML = centreHeader() + `<main>
    ${open.length ? `<h3 style="margin:6px 2px 10px">المطلوب منكم</h3>` + open.map(card).join('') : `<div class="card muted center">لا يوجد موقف مفتوح حالياً.</div>`}
    ${closed.length ? `<h3 style="margin:18px 2px 10px" class="muted">المواقف السابقة</h3>` + closed.map(card).join('') : ''}
    ${reqs.length ? `<h3 style="margin:18px 2px 10px" class="muted">طلبات إضافة المواد</h3><div class="card" style="padding:4px 12px">${reqs.map(r => `<div class="centre-row" style="cursor:default"><div class="grow"><b class="ltr">${esc(r.name)}</b><div class="small muted">${fmtDate(r.created_at)}</div></div>${reqB(r)}</div>`).join('')}</div>` : ''}
  </main>`;
  bindHeader();
  app().querySelectorAll('[data-p]').forEach(el => el.onclick = () => openReport(Number(el.dataset.p)));
}

async function ensureReport(period) {
  let r = await q(db.from('reports').select('*').eq('period_id', period.id).eq('centre_id', S.centre.id).maybeSingle());
  if (!r && period.is_open) r = await q(db.from('reports').insert({ period_id: period.id, centre_id: S.centre.id }).select().single());
  return r;
}

async function openReport(periodId, tab, editName) {
  const period = S.periods.find(p => p.id === periodId);
  app().innerHTML = centreHeader(`الموقف الشهري - ${periodName(period)}`, true) + `<main><div class="center muted pad">جارِ التحميل…</div></main>`;
  bindHeader(centreHome);
  let rep;
  try { rep = await ensureReport(period); } catch (e) { return $('main').innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; }
  if (!rep) { $('main').innerHTML = `<div class="card muted center">هذا الشهر مغلق ولم يُرسل موقف.</div>`; return; }
  const editable = period.is_open;

  // الخطوة الأولى: اسم معد الموقف
  if (editable && (!rep.filled_by || editName)) {
    $('main').innerHTML = `<div class="card"><h3>قبل البدء بالموقف</h3>
      <div class="small muted">اكتب اسم مسؤول الصيدلية الذي يعدّ موقف هذا الشهر.</div>
      <label class="f">اسم معد الموقف</label><input class="i" id="fb" value="${esc(rep.filled_by || '')}" autocomplete="name">
      <div id="fbE"></div><div style="height:14px"></div><button class="btn block" id="fbB">متابعة</button></div>`;
    $('#fb').focus();
    $('#fb').onkeydown = e => { if (e.key === 'Enter') $('#fbB').click(); };
    $('#fbB').onclick = async () => {
      const v = $('#fb').value.trim().replace(/\s+/g, ' ');
      if (v.length < 3) return $('#fbE').innerHTML = `<div class="err">اكتب الاسم الكامل لمعد الموقف.</div>`;
      $('#fbB').disabled = true;
      try { await q(db.from('reports').update({ filled_by: v, updated_at: new Date().toISOString() }).eq('id', rep.id)); openReport(periodId, tab); }
      catch (e) { $('#fbB').disabled = false; $('#fbE').innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; }
    };
    return;
  }

  const lines = await q(db.from('report_lines').select('*').eq('report_id', rep.id).order('created_at'));
  const none = new Set(rep.none_sections || []);
  const cur = tab || 'missing';
  const counts = Object.fromEntries(SECTIONS.map(s => [s.key, lines.filter(l => l.section === s.key).length]));
  const done = k => counts[k] > 0 || none.has(k);
  const secLines = lines.filter(l => l.section === cur);
  const sec = SEC[cur]; theme(sec);
  const isNone = none.has(cur) && !secLines.length;
  const missingSecs = SECTIONS.filter(s => !done(s.key));
  let body;
  if (secLines.length) body = (secLines.length > 5 ? `<input class="i lflt" id="lflt" placeholder="ابحث بالمواد المضافة (${secLines.length} مادة)">` : '') + `<div class="list">${secLines.map((l, i) => lineRow(l, i)).join('')}</div>`;
  else if (isNone) body = `<div class="nonebox">✓ ${esc(sec.none)} في المركز لهذا الشهر</div>`;
  else body = `<div class="card muted center">لم تُضف أي مادة إلى ${esc(sec.full)}.</div>`;
  $('main').innerHTML = `
    ${rep.status === 'submitted' ? `<div class="okbox">تم إرسال الموقف بتاريخ ${fmtDate(rep.submitted_at)}.${editable ? ' يمكنك التعديل حتى إغلاق الشهر، ويصل التعديل تلقائياً.' : ''}</div>` : ''}
    ${!editable ? `<div class="warn" style="margin-bottom:10px">هذا الشهر مغلق، يمكنك عرض الموقف فقط.</div>` : ''}
    <div class="namebar"><span class="grow">معد الموقف: <b>${esc(rep.filled_by || '-')}</b></span>${editable ? `<button class="btn sm ghost" id="chgName">تغيير</button>` : ''}</div>
    <div class="row tools"><button class="btn sm light grow" id="prBtn">طباعة الموقف</button></div>
    <div class="tabs sectabs">${SECTIONS.map(s => `<button class="tab ${s.key === cur ? 'on' : ''}" style="--sc:${s.c}" data-tab="${s.key}">${s.title}<span class="cnt">${none.has(s.key) && !counts[s.key] ? 'لا يوجد' : counts[s.key]}</span></button>`).join('')}</div>
    <div class="small muted" style="margin:0 2px 10px">${esc(sec.hint)}</div>
    ${body}
    ${editable ? (isNone
      ? `<button class="btn ghost block" id="undoNone">إلغاء "لا يوجد" وإضافة مواد</button>`
      : `<button class="btn light block" id="addBtn">+ إضافة مادة إلى ${esc(sec.title)}</button>${!secLines.length ? `<div style="height:8px"></div><button class="btn ghost block" id="setNone">${esc(sec.none)}</button>` : ''}`) : ''}
    ${editable ? `<div class="sendbox"><div class="t">إرسال الموقف لمسؤول الشعبة</div>
      <div class="secst">${SECTIONS.map(s => `<span class="${done(s.key) ? 'ok' : 'no'}">${done(s.key) ? '✓' : '✗'} ${s.title}</span>`).join('')}</div>
      ${missingSecs.length ? `<div class="small muted">أكمل الأقسام المؤشرة بـ ✗ (أضف مواد أو اختر "لا يوجد") لتتمكن من الإرسال.</div>` : ''}
      <button class="btn block" id="sendBtn">${rep.status === 'submitted' ? 'تحديث الإرسال' : 'إرسال الموقف'}</button></div>` : ''}
  </main>`;
  app().querySelectorAll('[data-tab]').forEach(b => b.onclick = () => openReport(periodId, b.dataset.tab));
  if ($('#lflt')) $('#lflt').oninput = () => { const t = enDigits($('#lflt').value).trim().toLowerCase(); app().querySelectorAll('.lrow').forEach(r => r.classList.toggle('hidden', !!t && !r.textContent.toLowerCase().includes(t))); };
  app().querySelectorAll('[data-open]').forEach(r => r.onclick = () => lineDetails(secLines.find(l => l.id == r.dataset.open), editable, {
    edit: l => { closeSheet(); lineForm({ rep, period, section: cur, line: l, onSaved: () => openReport(periodId, cur) }); },
    del: async l => { await q(db.from('report_lines').delete().eq('id', l.id)); closeSheet(); toast('حُذفت المادة'); openReport(periodId, cur); } }));
  const pack = { period, rep, lines, none };
  $('#prBtn').onclick = () => centrePrint(pack);
  if (!editable) return;
  const setNone = async on => {
    const ns = new Set(rep.none_sections || []); on ? ns.add(cur) : ns.delete(cur);
    try { await q(db.from('reports').update({ none_sections: [...ns], updated_at: new Date().toISOString() }).eq('id', rep.id)); openReport(periodId, cur); } catch (e) { toast(errMsg(e)); }
  };
  $('#chgName').onclick = () => openReport(periodId, cur, true);
  if ($('#setNone')) $('#setNone').onclick = () => setNone(true);
  if ($('#undoNone')) $('#undoNone').onclick = () => setNone(false);
  if ($('#addBtn')) $('#addBtn').onclick = () => lineForm({ rep, period, section: cur, onSaved: () => openReport(periodId, cur) });
  app().querySelectorAll('[data-edit]').forEach(b => b.onclick = () => lineForm({ rep, period, section: cur, line: secLines.find(l => l.id == b.dataset.edit), onSaved: () => openReport(periodId, cur) }));
  app().querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    if (b.dataset.confirm !== '1') { b.dataset.confirm = '1'; b.textContent = 'تأكيد الحذف؟'; b.style.background = 'var(--r2)'; return; }
    try { await q(db.from('report_lines').delete().eq('id', b.dataset.del)); toast('حُذفت المادة'); openReport(periodId, cur); } catch (e) { toast(errMsg(e)); }
  });
  $('#sendBtn').onclick = async () => {
    if (missingSecs.length) { toast(`أكمل هذه الأقسام أولاً (أضف مواد أو اختر "لا يوجد"): ${missingSecs.map(s => s.title).join('، ')}`, 4500); openReport(periodId, missingSecs[0].key); return; }
    openSheet(`<h2>تأكيد الإرسال</h2><p>هل تريد إرسال موقف ${esc(periodName(period))} لمسؤول الشعبة؟</p>
      <div class="secst">${SECTIONS.map(s => `<span class="ok">${s.title}: ${counts[s.key] ? counts[s.key] + ' مادة' : 'لا يوجد'}</span>`).join('')}</div>
      <div class="row sheet-acts"><button class="btn grow" id="cfSend">إرسال</button><button class="btn ghost" data-close>رجوع</button></div>`);
    $('#cfSend').onclick = async () => {
    $('#cfSend').disabled = true;
    try {
      await q(db.from('reports').update({ status: 'submitted', submitted_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('id', rep.id));
      closeSheet(); toast('تم إرسال الموقف'); openReport(periodId, cur);
    } catch (e) { $('#cfSend').disabled = false; toast(errMsg(e)); }
    };
  };
}

function centreRows(sec, lines, none) {
  const ls = lines.filter(l => l.section === sec);
  const code = l => (l.item_id && S.itemById[l.item_id]?.code) || '';
  let head, rows;
  if (sec === 'missing' || sec === 'scarce') {
    head = ['ت', 'الرمز الوطني', 'اسم المادة', 'الشكل الصيدلاني', 'الاحتياج السنوي', 'المطلوب لمدة 3 أشهر', ...(sec === 'scarce' ? ['الرصيد الحالي'] : []), 'الملاحظات'];
    rows = ls.map((l, i) => { const n = l.item_id ? S.needs[l.item_id] : null; return [i + 1, code(l), l.item_name, l.unit || '', n ?? '', n ? Math.round(n / 4 * 100) / 100 : '', ...(sec === 'scarce' ? [l.qty ?? ''] : []), l.notes || '']; });
  } else {
    head = ['ت', 'الرمز الوطني', 'اسم المادة', 'الشكل الصيدلاني', 'تاريخ النفاذ', 'الكمية', 'جهة التجهيز', ...(sec === 'near_expiry' ? ['موقف المادة'] : []), 'الملاحظات'];
    rows = ls.map((l, i) => [i + 1, code(l), l.item_name, l.unit || '', fmtExp(l.expiry), l.qty ?? '', l.supplier || '', ...(sec === 'near_expiry' ? [l.item_status || ''] : []), l.notes || '']);
  }
  return { head, rows, emptyText: !ls.length ? (none.has(sec) ? SEC[sec].none : 'لم تُضف مواد') : '' };
}
function centreExcel({ period, rep, lines, none }) {
  const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] };
  for (const s of SECTIONS) {
    const { head, rows, emptyText } = centreRows(s.key, lines, none);
    const aoa = [[`الموقف الشهري - ${s.full} - ${S.centre.name} - ${periodName(period)}`], [`معد الموقف: ${rep.filled_by || ''}`], head, ...(rows.length ? rows : [[emptyText]])];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: head.length - 1 } }, { s: { r: 1, c: 0 }, e: { r: 1, c: head.length - 1 } }];
    ws['!cols'] = head.map(h => ({ wch: h === 'اسم المادة' ? 50 : h === 'الملاحظات' ? 26 : h === 'ت' ? 5 : 15 }));
    ws['!views'] = [{ RTL: true }];
    XLSX.utils.book_append_sheet(wb, ws, s.title);
  }
  XLSX.writeFile(wb, `موقف ${S.centre.name} - ${periodName(period)}.xlsx`);
}
function centrePrint({ period, rep, lines, none }) {
  let pa = $('#printArea'); if (!pa) { pa = document.createElement('div'); pa.id = 'printArea'; document.body.appendChild(pa); }
  pa.innerHTML = `<h1>الموقف الشهري - ${esc(S.centre.name)} - ${esc(periodName(period))}</h1><div class="pmeta">${SECTOR} · معد الموقف: ${esc(rep.filled_by || '')}</div>` +
    SECTIONS.map(s => { const { head, rows, emptyText } = centreRows(s.key, lines, none);
      return `<h2>${esc(s.full)}</h2>` + (rows.length ? `<table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(typeof c === 'number' ? fmtN(c) : c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : `<div class="pnone">${esc(emptyText)}</div>`); }).join('') +
    `<div class="psign"><span>توقيع معد الموقف</span><span>توقيع مدير المركز</span></div>`;
  const oldTitle = document.title; document.title = ' ';
  const restore = () => { document.title = oldTitle; window.removeEventListener('afterprint', restore); };
  window.addEventListener('afterprint', restore);
  setTimeout(() => { window.print(); setTimeout(restore, 1500); }, 100);
}
function infoGrid(pairs) {
  return `<div class="info">${pairs.filter(p => p && p[1] !== '' && p[1] != null).map(([k, v, ltr]) => `<div><span class="k">${k}</span><span class="v${ltr ? ' ltr' : ''}"><bdi>${v}</bdi></span></div>`).join('')}</div>`;
}
function lineSummary(l) {
  if (l.section === 'missing' || l.section === 'scarce') {
    const need = l.item_id ? S.needs[l.item_id] : null; const a = [];
    if (l.section === 'scarce' && l.qty != null) a.push('الرصيد ' + fmtN(l.qty));
    if (need) a.push('المطلوب لـ3 أشهر ' + fmtN(need / 4));
    return a.length ? a.map(x => `<span>${x}</span>`).join('') : `<span>${esc(l.unit || '')}</span>`;
  }
  return ['النفاذ ' + fmtExp(l.expiry), 'الكمية ' + fmtN(l.qty), esc(l.supplier || ''), esc(l.item_status || '')].filter(x => x && x.trim()).map(x => `<span>${x}</span>`).join('');
}
function lineRow(l, i) {
  return `<div class="lrow" data-open="${l.id}"><span class="no">${i + 1}</span><div class="grow"><div class="nm">${esc(l.item_name)}</div><div class="sm">${lineSummary(l)}</div></div><span class="chev">‹</span></div>`;
}
function lineDetails(l, editable, h) {
  if (!l) return;
  openSheet(`<div class="nm ltrname">${esc(l.item_name)}</div>${lineCard(l, false).replace(/^<div class="card line"><div class="grow"><div class="nm">.*?<\/div>/, '<div><div>')}
    <div class="row sheet-acts">${editable ? `<button class="btn grow" id="ldE">تعديل</button><button class="btn ghostred" id="ldD">حذف</button>` : ''}<button class="btn ghost" data-close>إغلاق</button></div>`);
  if (!editable) return;
  $('#ldE').onclick = () => h.edit(l);
  $('#ldD').onclick = async () => { const b = $('#ldD'); if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'تأكيد الحذف؟'; b.style.background = 'var(--r2)'; return; } b.disabled = true; try { await h.del(l); } catch (e) { b.disabled = false; toast(errMsg(e)); } };
}
function lineCard(l, editable) {
  const it = l.item_id ? S.itemById[l.item_id] : null;
  const p = [['الرمز الوطني', esc(it?.code || ''), true], ['الشكل الصيدلاني', esc(l.unit || ''), true]];
  if (l.section === 'missing' || l.section === 'scarce') {
    const need = l.item_id ? S.needs[l.item_id] : null;
    if (need) p.push(['الاحتياج السنوي', fmtN(need)], ['المطلوب لـ3 أشهر', fmtN(need / 4)]);
    if (l.section === 'scarce' && l.qty != null) p.push(['الرصيد الحالي', fmtN(l.qty)]);
  } else {
    p.push(['تاريخ النفاذ', fmtExp(l.expiry)], ['الكمية', fmtN(l.qty)], ['جهة التجهيز', esc(l.supplier || '')]);
    if (l.item_status) p.push(['موقف المادة', esc(l.item_status)]);
  }
  return `<div class="card line"><div class="grow"><div class="nm">${esc(l.item_name)}</div>${infoGrid(p)}${l.notes ? `<div class="note">ملاحظة: ${esc(l.notes)}</div>` : ''}</div>
    ${editable ? `<div class="acts"><button class="btn sm light" data-edit="${l.id}">تعديل</button><button class="btn sm ghostred" data-del="${l.id}">حذف</button></div>` : ''}</div>`;
}

function requestItemForm(prefill) {
  openSheet(`<h2>طلب إضافة مادة للقائمة</h2>
    <div class="small muted">يصل الطلب إلى مسؤول شعبة الصيدلة، وبعد إضافتها يمكنك اختيارها من القائمة.</div>
    <label class="f">اسم المادة (بالإنكليزية مع التركيز)</label><input class="i ltr" id="rqN" value="${esc(prefill || '')}" placeholder="Paracetamol 500mg Tablet">
    <label class="f">الشكل الصيدلاني</label><input class="i ltr" id="rqF" placeholder="tablet, syrup, ampoule...">
    <label class="f">ملاحظات (اختياري)</label><input class="i" id="rqT">
    <div id="rqE"></div>
    <div class="row sheet-acts"><button class="btn grow" id="rqB">إرسال الطلب</button><button class="btn ghost" data-close>إلغاء</button></div>`);
  $('#rqB').onclick = async () => {
    const name = $('#rqN').value.trim().replace(/\s+/g, ' ');
    if (name.length < 3) return $('#rqE').innerHTML = `<div class="err">اكتب اسم المادة.</div>`;
    $('#rqB').disabled = true;
    try { await q(db.from('item_requests').insert({ centre_id: S.centre.id, name, form: $('#rqF').value.trim() || null, notes: $('#rqT').value.trim() || null })); closeSheet(); toast('أُرسل الطلب إلى مسؤول الشعبة', 3500); }
    catch (e) { $('#rqB').disabled = false; $('#rqE').innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; }
  };
}

function expYears(cur) { const y = new Date().getFullYear(); const ys = []; for (let i = 0; i <= 7; i++) ys.push(y + i); const c = cur ? Number(cur.slice(0, 4)) : null; if (c && !ys.includes(c)) ys.unshift(c); return ys; }
function expVal() { const m = $('#fExpM')?.value, y = $('#fExpY')?.value; return m && y ? `${y}-${m}` : ''; }
function lineForm({ rep, period, section, line, onSaved }) {
  if (!rep.filled_by) { toast('اكتب اسم معد الموقف أولاً'); return; }
  const sec = SEC[section];
  const st = { item: line?.item_id ? S.itemById[line.item_id] : null, free: line && !line.item_id, supplier: line?.supplier || '', status: line?.item_status || '' };
  const needsExpiry = section === 'near_expiry' || section === 'surplus';
  openSheet(`<h2>${line ? 'تعديل' : 'إضافة'} - ${esc(sec.full)}</h2>
    <div id="pickWrap"></div>
    <div id="fields"></div>
    <div id="fErr"></div>
    <div class="row sheet-acts"><button class="btn grow" id="fSave" disabled>حفظ المادة</button><button class="btn ghost" data-close>إلغاء</button></div>`);
  const renderPick = () => {
    const w = $('#pickWrap');
    if (st.item || st.free) {
      w.innerHTML = st.item
        ? `<div class="picked"><div class="nm">${esc(st.item.name)}</div>${infoGrid([['الرمز الوطني', esc(st.item.code || ''), true], ['الشكل الصيدلاني', esc(st.item.unit || ''), true]])}<button class="btn sm ghost" id="chg" style="margin-top:8px">تغيير المادة</button></div>`
        : `<div class="picked"><div class="nm">${esc(line?.item_name || '')}</div>${infoGrid([['الشكل الصيدلاني', esc(line?.unit || ''), true]])}<div class="small muted">مادة مضافة يدوياً سابقاً</div><button class="btn sm ghost" id="chg" style="margin-top:8px">اختيار من القائمة</button></div>`;
      $('#chg').onclick = () => { st.item = null; st.free = false; renderPick(); renderFields(); };
      $('#fSave').disabled = false;
      return;
    }
    $('#fSave').disabled = true;
    w.innerHTML = `<label class="f">ابحث عن المادة (اكتب أول حروف الاسم بالإنكليزية أو الرمز الوطني)</label><input class="i ltr" id="srch" placeholder="amox" autocomplete="off"><div class="results" id="res"></div>`;
    const draw = () => {
      const t = enDigits($('#srch').value.trim()).toLowerCase().replace(/\s+/g, ' ');
      const words = t.split(' ').filter(Boolean);
      let list = S.items.filter(i => { const h = (i.name + ' ' + (i.code || '')).toLowerCase(); return words.every(w => h.includes(w)); });
      const total = list.length; list = list.slice(0, 40);
      $('#res').innerHTML = list.map(i => `<div class="res" data-id="${i.id}"><div class="nm">${esc(i.name)}</div><div class="cd"><span>الرمز الوطني: <bdi>${esc(i.code || '-')}</bdi></span><span>الشكل الصيدلاني: <bdi>${esc(i.unit || '-')}</bdi></span>${i.category === 'supply' ? '<span>مستلزمات</span>' : ''}</div></div>`).join('')
        + (total > 40 ? `<div class="res muted small">${total - 40} نتيجة أخرى، اكتب حروفاً أكثر</div>` : '')
        + `<div class="res reqlink" data-req="1">المادة غير موجودة في القائمة؟ اطلب من مسؤول الشعبة إضافتها</div>`;
      $('#res').querySelectorAll('[data-id]').forEach(el => el.onclick = () => { st.item = S.itemById[el.dataset.id]; renderPick(); renderFields(); });
      $('#res').querySelector('[data-req]').onclick = () => requestItemForm($('#srch').value.trim());
    };
    $('#srch').oninput = draw; draw(); setTimeout(() => $('#srch')?.focus(), 50);
  };
  const renderFields = () => {
    const f = $('#fields');
    if (!st.item && !st.free) { f.innerHTML = ''; return; }
    let h = '';
    if ((section === 'missing' || section === 'scarce') && st.item) {
      const need = S.needs[st.item.id];
      h += need ? `<div class="kv" style="margin-top:10px"><span>احتياج المركز السنوي: <b>${fmtN(need)}</b></span><span>المطلوب لـ3 أشهر: <b>${fmtN(need / 4)}</b></span></div>` : `<div class="warn">لا يوجد احتياج سنوي مثبت لهذه المادة في مركزكم. إذا كنتم تحتاجونها اكتبوا الكمية المطلوبة في الملاحظات.</div>`;
    }
    if (section === 'scarce') h += `<label class="f">الرصيد الحالي (اختياري)</label><input class="i" id="fQty" type="text" inputmode="decimal" autocomplete="off" value="${line?.qty ?? ''}">`;
    if (needsExpiry) {
      h += `<label class="f">تاريخ النفاذ</label><div class="exp2"><select class="i" id="fExpM"><option value="">الشهر</option>${MONTHS.map((m, i) => `<option value="${String(i + 1).padStart(2, '0')}" ${line?.expiry && Number(line.expiry.slice(5, 7)) === i + 1 ? 'selected' : ''}>${i + 1} - ${m}</option>`).join('')}</select><select class="i" id="fExpY"><option value="">السنة</option>${expYears(line?.expiry).map(y => `<option value="${y}" ${line?.expiry && Number(line.expiry.slice(0, 4)) === y ? 'selected' : ''}>${y}</option>`).join('')}</select></div><div id="expWarn"></div>
        <label class="f">الكمية</label><input class="i" id="fQty" type="text" inputmode="decimal" autocomplete="off" value="${line?.qty ?? ''}">
        <label class="f">جهة التجهيز</label><div class="choice" id="sup"><button data-v="شركة">شركة</button><button data-v="مشتريات">مشتريات</button></div>`;
      if (section === 'near_expiry') h += `<label class="f">موقف المادة</label><div class="choice" id="sts"><button data-v="قيد الصرف">قيد الصرف</button><button data-v="فائض">فائض</button></div>`;
    }
    h += `<label class="f">ملاحظات (اختياري)</label><input class="i" id="fNotes" value="${esc(line?.notes || '')}">`;
    f.innerHTML = h;
    const choice = (id, key) => { const el = $('#' + id); if (!el) return; const paint = () => el.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === st[key])); el.querySelectorAll('button').forEach(b => b.onclick = () => { st[key] = b.dataset.v; paint(); }); paint(); };
    choice('sup', 'supplier'); choice('sts', 'status');
    if ($('#fExpM')) { const chk = () => { const v = expVal(); const m = v ? monthsUntil(v + '-01') : null;
      $('#expWarn').innerHTML = v && section === 'near_expiry' && m > 9 ? `<div class="warn">تاريخ النفاذ بعد ${m} شهراً، أي أنها ليست قريبة النفاد (الحد 9 أشهر). تأكد من التاريخ.</div>` : v && m < 0 ? `<div class="err">هذه المادة منتهية الصلاحية.</div>` : ''; };
      $('#fExpM').onchange = chk; $('#fExpY').onchange = chk; chk(); }
  };
  renderPick(); renderFields();
  $('#fSave').onclick = async () => {
    const err = m => { $('#fErr').innerHTML = `<div class="err">${esc(m)}</div>`; };
    if (!st.item && !st.free) return err('اختر المادة من القائمة.');
    const row = { report_id: rep.id, section };
    if (st.item) { row.item_id = st.item.id; row.item_name = st.item.name; row.unit = st.item.unit; }
    else { row.item_id = null; row.item_name = line.item_name; row.unit = line.unit; }
    row.qty = $('#fQty') ? toNum($('#fQty').value) : null;
    if (row.qty !== null && (isNaN(row.qty) || row.qty < 0)) return err('يجب أن تكون الكمية رقماً صحيحاً (بالأرقام العربية أو الإنكليزية).');
    if (needsExpiry) {
      const ev = expVal(); if (!ev) return err('اختر شهر وسنة النفاذ.');
      if (row.qty === null || !(row.qty > 0)) return err('اكتب الكمية.');
      if (!st.supplier) return err('اختر جهة التجهيز (شركة أو مشتريات).');
      row.expiry = ev + '-01'; row.supplier = st.supplier;
      if (section === 'near_expiry') { if (!st.status) return err('اختر موقف المادة (قيد الصرف أو فائض).'); row.item_status = st.status; }
    }
    row.notes = ($('#fNotes').value || '').trim() || null;
    $('#fSave').disabled = true;
    try {
      if (line) await q(db.from('report_lines').update(row).eq('id', line.id));
      else await q(db.from('report_lines').insert(row));
      const upd = { updated_at: new Date().toISOString() };
      if ((rep.none_sections || []).includes(section)) upd.none_sections = rep.none_sections.filter(x => x !== section);
      await db.from('reports').update(upd).eq('id', rep.id);
      closeSheet(); toast('حُفظت المادة'); onSaved();
    } catch (e) { $('#fSave').disabled = false; err(errMsg(e)); }
  };
}

/* ---------------- Admin side ---------------- */
const A = { tab: 'status', periodId: null, section: 'missing' };
function adminHeader() { return `<header class="top"><h1>لوحة مسؤول شعبة الصيدلة<div class="sub">${SECTOR}</div></h1><button id="hOut">خروج</button></header>`; }

async function adminHome() {
  theme(null);
  if (!A.periodId && S.periods.length) A.periodId = S.periods[0].id;
  let pendN = 0; try { pendN = (await db.from('item_requests').select('id', { count: 'exact', head: true }).eq('status', 'pending')).count || 0; } catch (e) {}
  const tabs = [['status', 'التسليم'], ['tables', 'الجداول المجمعة'], ['requests', 'طلبات المواد' + (pendN ? `<span class="cnt red">${pendN}</span>` : '')], ['periods', 'الأشهر'], ['accounts', 'الحسابات']];
  app().innerHTML = adminHeader() + `<main>
    <div class="tabs">${tabs.map(([k, t]) => `<button class="tab ${A.tab === k ? 'on' : ''}" data-at="${k}">${t}</button>`).join('')}</div>
    ${(A.tab === 'status' || A.tab === 'tables') ? `<div class="row" style="margin-bottom:10px"><select class="i" id="perSel">${S.periods.map(p => `<option value="${p.id}" ${p.id === A.periodId ? 'selected' : ''}>الموقف الشهري - ${esc(periodName(p))}${p.is_open ? '' : ' (مغلق)'}</option>`).join('')}</select></div>` : ''}
    ${pendN && A.tab !== 'requests' ? `<div class="warn" style="margin:0 0 10px;cursor:pointer" id="pendBn">أكو ${pendN} طلب إضافة مادة من المراكز بانتظار موافقتك. اضغط هنا.</div>` : ''}
    <div id="aBody"><div class="center muted pad">جارِ التحميل…</div></div></main>`;
  $('#hOut').onclick = logout;
  if ($('#pendBn')) $('#pendBn').onclick = () => { A.tab = 'requests'; adminHome(); };
  app().querySelectorAll('[data-at]').forEach(b => b.onclick = () => { A.tab = b.dataset.at; adminHome(); });
  if ($('#perSel')) $('#perSel').onchange = e => { A.periodId = Number(e.target.value); adminHome(); };
  try {
    if (A.tab === 'status') await adminStatus();
    else if (A.tab === 'tables') await adminTables();
    else if (A.tab === 'requests') await adminRequests();
    else if (A.tab === 'periods') adminPeriods();
    else adminAccounts();
  } catch (e) { $('#aBody').innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; }
}

async function loadPeriodData(pid) {
  const reps = await q(db.from('reports').select('*').eq('period_id', pid));
  let lines = [];
  if (reps.length) { let from = 0; while (true) { const part = await q(db.from('report_lines').select('*').in('report_id', reps.map(r => r.id)).order('id').range(from, from + 999)); lines.push(...part); if (part.length < 1000) break; from += 1000; } }
  const repById = Object.fromEntries(reps.map(r => [r.id, r]));
  lines.forEach(l => l.centre_id = repById[l.report_id]?.centre_id);
  return { reps, lines };
}

async function adminStatus() {
  const p = S.periods.find(x => x.id === A.periodId);
  if (!p) { $('#aBody').innerHTML = `<div class="card muted center">لا توجد أشهر بعد. افتح شهراً جديداً من تبويب الأشهر.</div>`; return; }
  const { reps, lines } = await loadPeriodData(p.id);
  const byC = Object.fromEntries(reps.map(r => [r.centre_id, r]));
  const late = p.deadline && new Date() > new Date(p.deadline + 'T23:59:59');
  const sub = S.centres.filter(c => byC[c.id]?.status === 'submitted').length;
  const dr = S.centres.filter(c => byC[c.id] && byC[c.id].status !== 'submitted').length;
  const no = S.centres.length - sub - dr;
  $('#aBody').innerHTML = `
    <div class="stats"><div class="stat"><div class="n" style="color:var(--g)">${sub}</div><div class="l">أرسلوا</div></div><div class="stat"><div class="n" style="color:var(--y)">${dr}</div><div class="l">مسودة</div></div><div class="stat"><div class="n" style="color:var(--r)">${no}</div><div class="l">لم يبدؤوا</div></div></div>
    <div class="small muted" style="margin:0 2px 8px">${p.is_open ? 'الشهر مفتوح' : 'الشهر مغلق'}${p.deadline ? ' · آخر موعد: ' + fmtDate(p.deadline) : ''}${late && p.is_open ? ' · <b style="color:var(--r)">انتهى الموعد</b>' : ''}</div>
    <div class="card" style="padding:4px 12px">${S.centres.map(c => { const r = byC[c.id]; const n = r ? lines.filter(l => l.report_id === r.id).length : 0;
      const b = r?.status === 'submitted' ? `<span class="badge b-ok">أرسل ${fmtDate(r.submitted_at)}</span>` : r ? `<span class="badge b-dr">مسودة</span>` : `<span class="badge b-no">${late ? 'متأخر' : 'لم يُرسل'}</span>`;
      return `<div class="centre-row" data-c="${c.id}"><div class="grow"><b>${esc(c.name)}</b><div class="small muted">${n} مادة${r?.filled_by ? ' · ' + esc(r.filled_by) : ''}</div></div>${b}</div>`; }).join('')}</div>`;
  $('#aBody').querySelectorAll('[data-c]').forEach(el => el.onclick = () => adminCentreReport(p, Number(el.dataset.c), byC[el.dataset.c], lines));
}

function adminCentreReport(p, cid, rep, lines) {
  const c = S.centres.find(x => x.id === cid);
  const mine = rep ? lines.filter(l => l.report_id === rep.id) : [];
  const saveNeeds = S.needs; S.needs = S.needsAll[cid] || {};
  const body = SECTIONS.map(s => { const ls = mine.filter(l => l.section === s.key); return `<h3 style="margin:14px 0 8px">${s.full} (${ls.length})</h3>` + (ls.length ? ls.map(l => lineCard(l, false)).join('') : (rep?.none_sections || []).includes(s.key) ? `<div class="nonebox">✓ ${esc(s.none)}</div>` : `<div class="small muted">لم يُعبّأ</div>`); }).join('');
  S.needs = saveNeeds;
  openSheet(`<div class="row"><h2 class="grow">${esc(c.name)} - ${esc(periodName(p))}</h2><button class="btn sm ghost" data-close>إغلاق</button></div>
    <div class="small muted">${rep ? (rep.status === 'submitted' ? 'أرسل بتاريخ ' + fmtDate(rep.submitted_at) : 'مسودة (لم يُرسل بعد)') : 'لم يبدأ بالموقف'}${rep?.filled_by ? ' · ' + esc(rep.filled_by) : ''}</div>${body}`);
}

/* Aggregation */
function aggregate(section, lines) {
  const cols = S.centres;
  const rows = new Map();
  for (const l of lines.filter(x => x.section === section)) {
    const it = l.item_id ? S.itemById[l.item_id] : null;
    const nameKey = l.item_id ? 'i' + l.item_id : 'n' + l.item_name.trim().toLowerCase();
    const key = (section === 'missing' || section === 'scarce') ? nameKey : [nameKey, l.expiry, l.supplier || '', l.item_status || ''].join('|');
    if (!rows.has(key)) rows.set(key, { item: it, name: l.item_name, unit: l.unit, code: it?.code || '', expiry: l.expiry, supplier: l.supplier, status: l.item_status, per: {}, notes: [] });
    const r = rows.get(key);
    if (section === 'missing' || section === 'scarce') {
      const need = l.item_id ? S.needsAll[l.centre_id]?.[l.item_id] : null;
      r.per[l.centre_id] = need ? need / 4 : '✓';
    } else r.per[l.centre_id] = (Number(r.per[l.centre_id]) || 0) + (Number(l.qty) || 0);
    if (l.notes) r.notes.push(`${S.centres.find(c => c.id === l.centre_id)?.name}: ${l.notes}`);
  }
  const list = [...rows.values()].sort((a, b) => a.name.localeCompare(b.name) || String(a.expiry).localeCompare(String(b.expiry)));
  let head, body;
  if (section === 'missing' || section === 'scarce') {
    head = ['ت', 'الرمز الوطني', 'اسم المادة', 'الشكل الصيدلاني', 'الاحتياج السنوي', 'الكمية المطلوبة لمدة ٣ اشهر', ...cols.map(c => c.name), 'عدد المراكز', 'الملاحظات'];
    body = list.map((r, i) => { const need = r.item?.sector_need; return [i + 1, r.code, r.name, r.unit || '', need ?? '', need ? need / 4 : '', ...cols.map(c => r.per[c.id] ?? ''), Object.keys(r.per).length, r.notes.join(' / ')]; });
  } else {
    const st = section === 'near_expiry';
    head = ['ت', 'اسم المادة', 'الشكل الصيدلاني', 'تاريخ النفاذ', 'الكمية', 'جهة التجهيز', ...(st ? ['موقف المادة'] : []), ...cols.map(c => c.name), 'الملاحظات'];
    body = list.map((r, i) => { const tot = Object.values(r.per).reduce((a, b) => a + Number(b || 0), 0); return [i + 1, r.name, r.unit || '', fmtExp(r.expiry), tot, r.supplier || '', ...(st ? [r.status || ''] : []), ...cols.map(c => r.per[c.id] ?? ''), r.notes.join(' / ')]; });
  }
  return { head, body };
}

async function adminTables() {
  theme(SEC[A.section]);
  const p = S.periods.find(x => x.id === A.periodId);
  if (!p) { $('#aBody').innerHTML = `<div class="card muted center">لا توجد أشهر بعد.</div>`; return; }
  const { reps, lines } = await loadPeriodData(p.id);
  A.data = { p, reps, lines };
  const counts = Object.fromEntries(SECTIONS.map(s => [s.key, aggregate(s.key, lines).body.length]));
  const { head, body } = aggregate(A.section, lines);
  const nameIdx = head.indexOf('اسم المادة');
  const totIdx = A.section === 'near_expiry' || A.section === 'surplus' ? head.indexOf('الكمية') : -1;
  $('#aBody').innerHTML = `
    <div class="row wrap" style="margin-bottom:10px"><button class="btn" id="xlsBtn">⬇️ تنزيل ملف إكسل (كل الشيتات)</button><span class="small muted">يشمل المراكز التي أرسلت والمسودات، وتُميّز المسودات في شيت التسليم.</span></div>
    <div class="tabs">${SECTIONS.map(s => `<button class="tab ${s.key === A.section ? 'on' : ''}" style="--sc:${s.c}" data-sec="${s.key}">${s.title}<span class="cnt">${counts[s.key]}</span></button>`).join('')}</div>
    ${body.length ? `<div class="tblwrap"><table class="t"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body.map(r => `<tr>${r.map((v, i) => `<td class="${i === nameIdx ? 'nm' : ''}${i === totIdx ? ' tot' : ''}">${esc(typeof v === 'number' ? fmtN(v) : v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<div class="card muted center">لا توجد مواد في هذا القسم لهذا الشهر.</div>`}`;
  $('#aBody').querySelectorAll('[data-sec]').forEach(b => b.onclick = () => { A.section = b.dataset.sec; adminTables(); });
  $('#xlsBtn').onclick = () => exportExcel(A.data);
}

function exportExcel({ p, reps, lines }) {
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  for (const s of SECTIONS) {
    const { head, body } = aggregate(s.key, lines);
    const aoa = [[`الموقف الشهري - ${s.full} - ${periodName(p)} - ${SECTOR}`], head, ...body];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: Math.min(head.length - 1, 10) } }];
    ws['!cols'] = head.map(h => ({ wch: h === 'اسم المادة' ? 55 : h === 'الملاحظات' ? 30 : h.length > 12 ? 16 : 11 }));
    ws['!views'] = [{ RTL: true }];
    XLSX.utils.book_append_sheet(wb, ws, s.title);
  }
  const byC = Object.fromEntries(reps.map(r => [r.centre_id, r]));
  const secCell = (r, k) => { if (!r) return ''; const n = lines.filter(l => l.report_id === r.id && l.section === k).length; return n ? n : (r.none_sections || []).includes(k) ? 'لا يوجد' : ''; };
  const st = [['المركز', 'الحالة', 'تاريخ الإرسال', 'معد الموقف', ...SECTIONS.map(x => x.title)], ...S.centres.map(c => { const r = byC[c.id]; return [c.name, r ? (r.status === 'submitted' ? 'أرسل' : 'مسودة') : 'لم يرسل', r?.submitted_at ? fmtDate(r.submitted_at) : '', r?.filled_by || '', ...SECTIONS.map(x => secCell(r, x.key))]; })];
  const ws2 = XLSX.utils.aoa_to_sheet(st); ws2['!cols'] = [{ wch: 18 }, { wch: 10 }, { wch: 14 }, { wch: 24 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 10 }]; ws2['!views'] = [{ RTL: true }];
  XLSX.utils.book_append_sheet(wb, ws2, 'التسليم');
  XLSX.writeFile(wb, `موقف ${periodName(p)} - ${SECTOR}.xlsx`);
}

async function adminRequests() {
  const reqs = await q(db.from('item_requests').select('*').order('created_at', { ascending: false }).limit(200));
  const cName = id => S.centres.find(c => c.id === id)?.name || '';
  const pend = reqs.filter(r => r.status === 'pending'), done = reqs.filter(r => r.status !== 'pending');
  const pc = r => `<div class="card" data-rq="${r.id}"><div class="row"><b class="grow">م ص ${esc(cName(r.centre_id))}</b><span class="small muted">${fmtDate(r.created_at)}</span></div>
      ${infoGrid([['المادة المطلوبة', esc(r.name), true], ['الشكل الصيدلاني', esc(r.form || ''), true], ['ملاحظة', esc(r.notes || '')]])}
      <label class="f">الرمز الوطني</label><input class="i ltr" data-f="code" placeholder="مثال: 04-G00-027">
      <label class="f">اسم المادة بالقائمة</label><input class="i ltr" data-f="name" value="${esc(r.name)}">
      <div class="row"><div class="grow"><label class="f">الشكل الصيدلاني</label><input class="i ltr" data-f="unit" value="${esc(r.form || '')}"></div>
      <div style="width:130px"><label class="f">النوع</label><select class="i" data-f="cat"><option value="drug">دواء</option><option value="supply">مستلزمات</option></select></div></div>
      <div class="row" style="margin-top:12px"><button class="btn grow" data-add="${r.id}">إضافة للقائمة</button><button class="btn ghostred" data-rej="${r.id}">رفض</button></div></div>`;
  const dc = r => `<div class="centre-row" style="cursor:default"><div class="grow"><b class="ltr">${esc(r.name)}</b><div class="small muted">م ص ${esc(cName(r.centre_id))} · ${fmtDate(r.created_at)}</div></div>${r.status === 'added' ? '<span class="badge b-ok">أضيفت</span>' : '<span class="badge b-no">مرفوض</span>'}</div>`;
  $('#aBody').innerHTML = (pend.length ? pend.map(pc).join('') : `<div class="card muted center">لا توجد طلبات جديدة.</div>`)
    + (done.length ? `<h3 style="margin:16px 2px 8px" class="muted">الطلبات السابقة</h3><div class="card" style="padding:4px 12px">${done.map(dc).join('')}</div>` : '');
  $('#aBody').querySelectorAll('[data-add]').forEach(b => b.onclick = async () => {
    const card = b.closest('[data-rq]'); const v = f => card.querySelector(`[data-f="${f}"]`).value.trim();
    if (!v('name')) return toast('اكتب اسم المادة');
    b.disabled = true;
    try {
      const it = await q(db.from('items').insert({ code: v('code') || null, name: v('name'), unit: v('unit') || null, category: v('cat') }).select().single());
      await q(db.from('item_requests').update({ status: 'added', item_id: it.id, handled_at: new Date().toISOString() }).eq('id', b.dataset.add));
      S.items.push(it); S.itemById[it.id] = it; toast('أُضيفت المادة إلى القائمة'); adminHome();
    } catch (e) { b.disabled = false; toast(errMsg(e)); }
  });
  $('#aBody').querySelectorAll('[data-rej]').forEach(b => b.onclick = async () => {
    if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'تأكيد الرفض؟'; return; }
    try { await q(db.from('item_requests').update({ status: 'rejected', handled_at: new Date().toISOString() }).eq('id', b.dataset.rej)); toast('رُفض الطلب'); adminHome(); } catch (e) { toast(errMsg(e)); }
  });
}

function adminPeriods() {
  const now = new Date();
  $('#aBody').innerHTML = `
    <div class="card"><h3>فتح شهر جديد</h3>
      <div class="row"><div class="grow"><label class="f">الشهر</label><select class="i" id="npM">${MONTHS.map((m, i) => `<option value="${i + 1}" ${i === now.getMonth() ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
      <div style="width:110px"><label class="f">السنة</label><input class="i" id="npY" type="text" inputmode="numeric" value="${now.getFullYear()}"></div></div>
      <label class="f">آخر موعد للتسليم</label><input class="i" id="npD" type="date">
      <div id="npE"></div><div style="height:12px"></div><button class="btn block" id="npB">فتح الشهر للمراكز</button></div>
    <h3 style="margin:16px 2px 8px">الأشهر</h3>
    ${S.periods.map(p => `<div class="card"><div class="row"><div class="grow"><b>الموقف الشهري - ${esc(periodName(p))}</b><div class="small muted">${p.deadline ? 'آخر موعد: ' + fmtDate(p.deadline) : 'بدون موعد'}</div></div>${p.is_open ? '<span class="badge b-ok">مفتوح</span>' : '<span class="badge b-no">مغلق</span>'}</div>
      <div class="row" style="margin-top:10px"><input class="i grow" type="date" data-dl="${p.id}" value="${p.deadline || ''}"><button class="btn sm light" data-sdl="${p.id}">حفظ الموعد</button><button class="btn sm ${p.is_open ? 'red' : ''}" data-tg="${p.id}">${p.is_open ? 'إغلاق الشهر' : 'إعادة فتح'}</button></div></div>`).join('') || '<div class="card muted center">لا توجد أشهر.</div>'}`;
  $('#npB').onclick = async () => {
    const row = { month: Number($('#npM').value), year: toNum($('#npY').value), deadline: $('#npD').value || null, is_open: true };
    try { const p = await q(db.from('periods').insert(row).select().single()); S.periods.unshift(p); S.periods.sort((a, b) => b.year - a.year || b.month - a.month); A.periodId = p.id; toast('فُتح الشهر للمراكز'); adminHome(); }
    catch (e) { $('#npE').innerHTML = `<div class="err">${/duplicate/.test(e.message) ? 'هذا الشهر مفتوح مسبقاً.' : esc(errMsg(e))}</div>`; }
  };
  $('#aBody').querySelectorAll('[data-sdl]').forEach(b => b.onclick = async () => { const id = Number(b.dataset.sdl); const v = $(`[data-dl="${id}"]`).value || null; await q(db.from('periods').update({ deadline: v }).eq('id', id)); S.periods.find(p => p.id === id).deadline = v; toast('حُفظ الموعد'); adminHome(); });
  $('#aBody').querySelectorAll('[data-tg]').forEach(b => b.onclick = async () => { const id = Number(b.dataset.tg); const p = S.periods.find(x => x.id === id);
    if (p.is_open && b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'تأكيد؟ لن تتمكن المراكز من التعديل'; return; }
    await q(db.from('periods').update({ is_open: !p.is_open }).eq('id', id)); p.is_open = !p.is_open; toast(p.is_open ? 'فُتح الشهر' : 'أُغلق الشهر'); adminHome(); });
}

function adminAccounts() {
  $('#aBody').innerHTML = `<div class="small muted" style="margin:0 2px 10px">يدخل كل مركز باختيار اسمه من القائمة وكتابة كلمة المرور. إذا نسي المركز كلمة المرور أو تغيّر الموظف، اكتب كلمة مرور جديدة (6 أرقام أو أكثر) واضغط تغيير.</div>
    <div class="card" style="padding:4px 12px">${S.centres.map(c => `<div class="centre-row" style="cursor:default"><b class="grow">${esc(c.name)}</b><input class="i" style="width:130px" inputmode="numeric" placeholder="كلمة مرور جديدة" data-pw="${c.id}"><button class="btn sm" data-spw="${c.id}">تغيير</button></div>`).join('')}</div>`;
  $('#aBody').querySelectorAll('[data-spw]').forEach(b => b.onclick = async () => { const id = Number(b.dataset.spw); const v = enDigits($(`[data-pw="${id}"]`).value.trim());
    if (v.length < 6) return toast('يجب أن تكون كلمة المرور 6 أرقام أو أكثر');
    try { await q(db.rpc('admin_set_password', { p_centre: id, p_password: v })); toast('تم تغيير كلمة المرور'); $(`[data-pw="${id}"]`).value = ''; } catch (e) { toast(errMsg(e)); } });
}

boot();
