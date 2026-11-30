import { parse } from './parser.js';
import { STR, LANGS, fmt } from './i18n.js';
import { SHOP, CUSTOMERS } from './data.js';

const KEY = 'hisaab-saathi-v2';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const isUrdu = s => /[؀-ۿ]/.test(s);

// ---------------- state ----------------
function freshState() {
  const params = new URLSearchParams(location.search);
  const fromHash = location.hash.replace('#', '');
  const lang = STR[fromHash] ? fromHash : STR[params.get('lang')] ? params.get('lang') : 'hi';
  return {
    v: 2, lang, done: [false, false, false, false, false, false], focus: null,
    scanned: false, scanning: false,
    customers: CUSTOMERS.map(c => ({ ...c })),
    entries: [], recovered: 0,
    owner: [{ id: uid(), who: 'bot', k: 'welcome', ts: Date.now() }],
    cust: {}, selected: 'c1', tab: 'shop', dots: {},
    tap: null, upi: null
  };
}
let S = load() || freshState();
{ const h = location.hash.replace('#', ''); if (STR[h]) S.lang = h; }
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 2 ? { ...s, scanning: false, typing: false, tap: null, upi: null } : null; } catch { return null; }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage may be blocked */ } }

const T = () => STR[S.lang];
const cust = id => S.customers.find(c => c.id === id);
const nameIn = (c, l) => l === 'ur' ? c.ur : l === 'en' ? c.en : c.dev;
const shortIn = (c, l) => (c.short && c.short[l]) || nameIn(c, l).split(' ')[0];
const nm = c => nameIn(c, S.lang);
const sh = c => shortIn(c, S.lang);
const tAttr = l => `lang="${l === 'bho' || l === 'awa' ? 'hi' : l}" dir="${LANGS[l].dir}"`;
const time = ts => new Date(ts).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
// Customer name in the customer's own language, with the right honorific for Urdu.
function greetName(c) {
  const l = c.lang, base = shortIn(c, l);
  if (l === 'ur') return `${base} ${c.g === 'f' ? 'صاحبہ' : 'صاحب'}`;
  return base;
}

// ---------------- derived numbers ----------------
function stats() {
  const live = S.customers.filter(c => c.bal > 0);
  const total = live.reduce((a, c) => a + c.bal, 0);
  const o60 = live.filter(c => c.days >= 60);
  const a60 = o60.reduce((a, c) => a + c.bal, 0);
  const b = [0, 0, 0];
  live.forEach(c => { b[c.days >= 60 ? 2 : c.days > 30 ? 1 : 0] += c.bal; });
  return { total, n: live.length, n60: o60.length, a60, pct: total ? Math.round(a60 * 100 / total) : 0, b };
}
function todayStats() {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const es = S.entries.filter(e => e.ts >= start.getTime() && !e.undone);
  const cr = es.filter(e => e.type === 'credit'), pa = es.filter(e => e.type === 'payment');
  return { credit: cr.reduce((a, e) => a + e.amt, 0), creditN: cr.length, rec: pa.reduce((a, e) => a + e.amt, 0), recN: pa.length };
}

// ---------------- messaging helpers ----------------
function bot(k, data = {}) { S.owner.push({ id: uid(), who: 'bot', k, ts: Date.now(), ...data }); }
function toCust(cid, k, data = {}) {
  (S.cust[cid] = S.cust[cid] || []).push({ id: uid(), k, ts: Date.now(), ...data });
  if (S.tab !== 'cust') S.dots.cust = true;
}
function markStep(i) { S.done[i] = true; S.focus = null; }

function commitEntry(cid, type, amt, src) {
  const c = cust(cid);
  const e = { id: uid(), cid, type, amt, ts: Date.now(), src };
  S.entries.push(e);
  if (type === 'credit') c.bal += amt;
  else { c.bal = Math.max(0, c.bal - amt); c.days = 0; S.recovered += amt; }
  if (c.optIn) {
    toCust(cid, type === 'credit' ? 'cCredit' : 'cPay', { amt, bal: c.bal, entryId: e.id });
  }
  markStep(type === 'credit' ? 1 : 2);
  return e;
}

// ---------------- owner input ----------------
let typingTimer = null;
function handleText(raw) {
  const text = raw.trim();
  if (!text) return;
  S.owner.push({ id: uid(), who: 'me', k: 'text', text, ts: Date.now() });
  $('ownerInput').value = '';
  S.typing = true; render();
  clearTimeout(typingTimer);
  typingTimer = setTimeout(() => { S.typing = false; respond(text); save(); render(); }, 550);
}

function respond(text) {
  const p = parse(text, S.customers);
  switch (p.intent) {
    case 'summary': return doSummary();
    case 'help': return bot('help');
    case 'overdue': {
      const ids = S.customers.filter(c => c.bal > 0 && c.days >= p.days).sort((a, b) => b.days - a.days).map(c => c.id);
      return bot('overdue', { days: p.days, ids });
    }
    case 'balance': return bot('balance', { cid: p.customerId });
    case 'entry': {
      if (!p.customerId) {
        if (p.nameGuess) return bot('unknownName', { name: p.nameGuess, amt: p.amount, type: p.type === 'payment' ? 'payment' : 'credit', open: true });
        return bot('noName', { amt: p.amount });
      }
      if (p.type === 'ambiguous') return bot('ambiguous', { cid: p.customerId, amt: p.amount, open: true });
      return bot('confirm', { cid: p.customerId, amt: p.amount, type: p.type, open: true });
    }
    default: return bot('notUnderstood');
  }
}

function doSummary() {
  const st = stats(), td = todayStats();
  const remind = S.customers.filter(c => c.bal > 0 && c.days >= 30).sort((a, b) => b.days - a.days).slice(0, 3).map(c => c.id);
  bot('summary', { snap: { ...td, total: st.total, n60: st.n60, a60: st.a60, remind, recovered: S.recovered } });
  markStep(5);
}

// ---------------- rendering: owner chat ----------------
function ownerMsgHTML(m) {
  const t = T(), L = S.lang, a = tAttr(L);
  const wrap = (inner, cls = 'bot') => `<div class="msg ${cls}" ${a}>${inner}<span class="time">${time(m.ts)}</span></div>`;
  const c = m.cid ? cust(m.cid) : null;
  const card = (cc, amt, type) => `<div class="entry-card"><b>${esc(nm(cc))}</b><span class="amt ${type}">${type === 'credit' ? '+' : '−'}${fmt(amt)}</span></div>`;
  switch (m.k) {
    case 'text': {
      const l = isUrdu(m.text) ? 'ur' : S.lang;
      return `<div class="msg me" ${tAttr(l)}>${esc(m.text)}<span class="time">${time(m.ts)} ✓✓</span></div>`;
    }
    case 'welcome': return wrap(esc(t.welcome(SHOP.owner[L])) + (S.scanned ? '' : `<div class="actions"><button class="btn primary" data-act="scan">${t.scanBtn}</button></div>`));
    case 'scanDone': return wrap(esc(t.scanDone(m.n, m.total, m.n60, m.a60, m.pct)));
    case 'confirm': return wrap(`${esc(t.confirmEntry(nm(c), m.amt, m.type))}${card(c, m.amt, m.type)}` + (m.open ? `<div class="actions">
        <button class="btn primary" data-act="confirm" data-id="${m.id}">${t.confirm}</button>
        <button class="btn" data-act="edit" data-id="${m.id}">${t.edit}</button>
        <button class="btn" data-act="dismiss" data-id="${m.id}">${t.cancel}</button></div>` : ''));
    case 'saved': return wrap(esc(t.saved(nm(c), m.bal)));
    case 'notified': return wrap(esc(t.custNotified(sh(c))));
    case 'ambiguous': return wrap(esc(t.ambiguous(nm(c), m.amt)) + (m.open ? `<div class="actions">
        <button class="btn" data-act="pickType" data-type="credit" data-id="${m.id}">${t.credit}</button>
        <button class="btn" data-act="pickType" data-type="payment" data-id="${m.id}">${t.payment}</button></div>` : ''));
    case 'unknownName': return wrap(esc(t.unknownName(m.name, m.amt)) + (m.open ? `<div class="actions">
        <button class="btn primary" data-act="addCust" data-id="${m.id}">${t.add}</button>
        <button class="btn" data-act="dismiss" data-id="${m.id}">${t.cancel}</button></div>` : ''));
    case 'noName': return wrap(esc(t.noName(m.amt)) + `<div class="actions"><button class="btn" data-act="openTap" data-amt="${m.amt}">${t.tapMode}</button></div>`);
    case 'notUnderstood': return wrap(esc(t.notUnderstood) + `<div class="actions"><button class="btn" data-act="openTap">${t.tapMode}</button></div>`);
    case 'help': return wrap(esc(t.help));
    case 'newAdded': return wrap(esc(t.newAdded(nm(c))));
    case 'balance': return wrap(esc(t.balance(nm(c), c.bal, c.days)) + (c.bal > 0 ? `<div class="actions"><button class="btn" data-act="draft" data-cid="${c.id}">${t.sendStatement}</button></div>` : ''));
    case 'overdue': {
      if (!m.ids.length) return wrap(esc(t.noOverdue(m.days)));
      const rows = m.ids.map(id => { const cc = cust(id); return `<li><span class="who"><b>${esc(nm(cc))}</b><small>${fmt(cc.bal)}, ${esc(cc.days ? t.daysAgo(cc.days) : t.today)}</small></span>
        <button class="btn" data-act="draft" data-cid="${id}">${t.sendStatement}</button></li>`; }).join('');
      return wrap(`${esc(t.overdueHead(m.days))}<ul class="olist">${rows}</ul>`);
    }
    case 'tone': {
      const CS = STR[c.lang];
      const preview = CS.stmt[m.tone](greetName(c), SHOP.name[c.lang], c.bal, c.days);
      const tones = t.tones.map((lbl, i) => `<button type="button" data-act="tone" data-id="${m.id}" data-tone="${i}" aria-pressed="${m.tone === i}" ${m.sent ? 'disabled' : ''}>${lbl}</button>`).join('');
      return wrap(`${esc(t.draftReady(sh(c), LANGS[c.lang].native))}
        <div class="tones" role="group" aria-label="${esc(t.toneTitle)}">${tones}</div>
        <div class="preview-label">${esc(t.previewFor(sh(c)))}</div>
        <div class="preview" ${tAttr(c.lang)}>${esc(preview)}</div>
        <div class="actions">${m.sent ? `<button class="btn used" disabled>✓ ${t.sendOwn}</button>` : `<button class="btn primary" data-act="sendOwn" data-id="${m.id}">${t.sendOwn}</button>`}</div>`);
    }
    case 'sentOwn': return wrap(esc(t.sentOwn(sh(c))) + `<div class="actions"><button class="btn" data-act="seeCust" data-cid="${c.id}">${t.seeCustomer}</button></div>`);
    case 'upi': return wrap(esc(t.upiAlert(nm(c), m.amt)) + (m.open ? `<div class="actions"><button class="btn primary" data-act="received" data-id="${m.id}">${t.markReceived}</button></div>` : ''));
    case 'received': return wrap(esc(t.received(sh(c), m.amt, m.bal)));
    case 'dispute': return wrap(esc(t.dispute(nm(c))) + (m.open ? `<div class="actions">
        <button class="btn warn" data-act="undo" data-id="${m.id}">${t.undo}</button>
        <button class="btn" data-act="keep" data-id="${m.id}">${t.keep}</button></div>` : ''));
    case 'undone': return wrap(esc(t.undone));
    case 'summary': {
      const s = m.snap;
      const remind = s.remind.map(id => nm(cust(id))).join(', ') || '—';
      return wrap(`<div class="sum-title">${esc(t.sumTitle)}</div>
        <table class="sum"><tbody>
          <tr><td>${esc(t.sumCredit)} (${s.creditN})</td><td>${fmt(s.credit)}</td></tr>
          <tr><td>${esc(t.sumRec)}</td><td>${fmt(s.rec)}</td></tr>
          <tr><td>${esc(t.sumTotal)}</td><td>${fmt(s.total)}</td></tr>
          <tr><td>${esc(t.sum60)} (${s.n60})</td><td>${fmt(s.a60)}</td></tr>
        </tbody></table>
        <div>${esc(t.sumRemind)}: ${esc(remind)}</div>
        <div class="fee-line">${esc(t.fee(s.recovered))}</div>
        <div class="actions"><button class="btn" data-act="speak" data-id="${m.id}">🔊 ${t.listen}</button></div>`);
    }
    default: return '';
  }
}

function summarySpeech(m) {
  const t = T(), s = m.snap;
  return [t.sumTitle, `${t.sumCredit} ${fmt(s.credit)}`, `${t.sumRec} ${fmt(s.rec)}`, `${t.sumTotal} ${fmt(s.total)}`,
    `${t.sumRemind}: ${s.remind.map(id => nm(cust(id))).join(', ')}`].join('। ').replace(/₹/g, '');
}

// ---------------- rendering: ledger ----------------
const ICON_MAIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>';
const ICON_PHONE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>';
const NOTEBOOK = [
  ['रमेश', '2450'], ['सुनीता', '1200'], ['इरफ़ान', '3800'], ['पप्पू', '<s>900</s> 650'], ['शांति', '4200'],
  ['राजेश', '2900'], ['सलीम', '5600'], ['दिनेश', '6400'], ['रुख़साना', '3900']
];
function ledgerHTML() {
  const t = T(), L = S.lang, a = tAttr(L);
  const head = `<div class="l-head" ${a}><h2>${esc(SHOP.name[L])}</h2><span>${esc(SHOP.place[L])}</span></div>`;
  if (!S.scanned) {
    return `${head}<div class="notebook-wrap ${S.scanning ? 'scanning' : ''}">
      <div class="notebook" aria-label="${esc(t.notebook)}">
        <p class="nb-title"><span>${esc(t.notebook)}</span><span>₹</span></p>
        ${NOTEBOOK.map(([n, v]) => `<p><span>${n}</span><span>${v}</span></p>`).join('')}
        <div class="scanline"></div>
      </div>
      <div class="scan-cta" ${a}>
        <button class="primary scan-btn" data-act="scan" ${S.scanning ? 'disabled' : ''}>${S.scanning ? t.scanning : t.scanBtn}</button>
        <p>${esc(t.scanHint)}</p>
      </div></div>`;
  }
  const st = stats();
  const w = st.b.map(v => st.total ? (v * 100 / st.total).toFixed(1) : 0);
  const feePct = Math.min(100, S.recovered * 100 / 990);
  const rows = [...S.customers].filter(c => c.bal > 0 || c.days === 0).sort((x, y) => y.days - x.days || y.bal - x.bal).map(c => {
    const dc = c.days >= 60 ? 'd2' : c.days > 30 ? 'd1' : '';
    return `<li><span class="consent ${c.optIn ? 'on' : ''}" title="${esc(c.optIn ? t.direct : t.viaOwner)}" aria-label="${esc(c.optIn ? t.direct : t.viaOwner)}">${c.optIn ? ICON_MAIL : ICON_PHONE}</span>
      <button class="row" data-act="selectCust" data-cid="${c.id}" aria-current="${S.selected === c.id}">
        <span class="nm" ${tAttr(L)}>${esc(nm(c))}</span>
        <span class="days ${dc}" ${a}>${esc(c.days ? t.daysAgo(c.days) : t.today)}</span>
        <span class="bal">${fmt(c.bal)}</span></button></li>`;
  }).join('');
  const lastId = S.lastEntryId; S.lastEntryId = null; // animate the newest entry once, not on every re-render
  const feed = S.entries.filter(e => !e.undone).slice(-8).reverse().map(e => {
    const c = cust(e.cid);
    return `<li class="${e.id === lastId ? 'ink-new' : ''}"><span class="nm" ${tAttr(L)}>${esc(nm(c))} <span class="kind">${e.type === 'credit' ? t.credit : t.payment}</span></span>
      <span class="amt ${e.type}">${e.type === 'credit' ? '+' : '−'}${fmt(e.amt)}</span></li>`;
  }).join('') || `<li><span class="empty" ${a}>${esc(t.noEntries)}</span></li>`;
  const [l1, l2] = t.legend.split(' · ');
  return `${head}
    <div class="l-total" ${a}>
      <div><div class="label">${esc(t.totalDue)}</div><div class="big">${fmt(st.total)}</div></div>
      <div class="side">${st.n} ${esc(t.people)}<br>${esc(t.over60)}: <b>${fmt(st.a60)}</b> (${st.n60})</div>
    </div>
    <div class="aging" role="img" aria-label="${esc(`${t.b0} ${fmt(st.b[0])}, ${t.b1} ${fmt(st.b[1])}, ${t.b2} ${fmt(st.b[2])}`)}">
      <span class="a0" style="width:${w[0]}%"></span><span class="a1" style="width:${w[1]}%"></span><span class="a2" style="width:${w[2]}%"></span></div>
    <div class="aging-key" ${a}><span><i style="background:#F7C79A"></i>${esc(t.b0)} ${fmt(st.b[0])}</span><span><i style="background:var(--saffron)"></i>${esc(t.b1)} ${fmt(st.b[1])}</span><span><i style="background:var(--red)"></i>${esc(t.b2)} ${fmt(st.b[2])}</span></div>
    <div class="fee" ${a}>
      <div class="fee-top"><span>${esc(t.recovered)}</span><b>${fmt(S.recovered)}</b></div>
      <div class="meter"><span style="width:${feePct}%"></span><em></em></div>
      <small>${esc(t.feeTitle)}</small>
    </div>
    <div class="section-title" ${a}>${esc(t.todayEntries)}</div>
    <ul class="ruled feed">${feed}</ul>
    <div class="section-title" ${a}>${esc(t.allCustomers)} <small>${S.customers.filter(c => c.bal > 0).length} ${esc(t.people)}</small></div>
    <ul class="ruled">${rows}</ul>
    <p class="legend" ${a}>${ICON_MAIL}${esc(l1.replace(/^✉\s*/, ''))}<br>${ICON_PHONE}${esc((l2 || '').replace(/^☏\s*/, ''))}</p>`;
}

// ---------------- rendering: customer phone ----------------
function custMsgHTML(c, m) {
  const L = c.lang, CS = STR[L], a = tAttr(L), shop = SHOP.name[L];
  const payBtn = c.bal > 0 ? `<button class="btn pay" data-act="openUpi" data-cid="${c.id}">${CS.pay(c.bal)}</button>` : '';
  switch (m.k) {
    case 'cCredit': return `<div class="msg in" ${a}><span class="via">${CS.fromSaathi}</span>${esc(CS.cCredit(shop, m.amt, m.bal))}
      <div class="actions">${m.flagged ? `<button class="btn used" disabled>${CS.wrongSent}</button>` : `<button class="btn warn" data-act="wrong" data-cid="${c.id}" data-id="${m.id}">${CS.wrongBtn}</button>`}${payBtn}</div><span class="time">${time(m.ts)}</span></div>`;
    case 'cPay': return `<div class="msg in" ${a}><span class="via">${CS.fromSaathi}</span>${esc(CS.cPay(shop, m.amt, m.bal))}<span class="time">${time(m.ts)}</span></div>`;
    case 'stmt': return `<div class="msg in" ${a}><span class="via owner">${CS.fromShop}</span>${esc(CS.stmt[m.tone](greetName(c), shop, m.bal, m.days))}
      <div class="actions">${payBtn}</div><span class="time">${time(m.ts)}</span></div>`;
    case 'paid': return `<div class="msg me" ${a}>${esc(CS.paidMsg(m.amt))}<br><small>UPI → ${SHOP.upi}</small><span class="time">${time(m.ts)} ✓✓</span></div>`;
    case 'wrong': return `<div class="msg me" ${a}>${esc(CS.wrongBtn)}<span class="time">${time(m.ts)} ✓✓</span></div>`;
    default: return '';
  }
}

// ---------------- sheets ----------------
function tapSheetHTML() {
  const t = T(), p = S.tap, a = tAttr(S.lang);
  const pills = [...S.customers].sort((x, y) => y.bal - x.bal).map(c => `<button type="button" class="pill" data-act="tapCust" data-cid="${c.id}" aria-pressed="${p.cid === c.id}" ${tAttr(S.lang)}>${esc(sh(c))}</button>`).join('');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', '⌫'].map(k => `<button type="button" data-act="key" data-key="${k}">${k}</button>`).join('');
  return `<h3 ${a}>${esc(t.tapMode)}</h3>
    <div class="sheet-row" role="group" aria-label="${esc(t.chooseCustomer)}">${pills}</div>
    <div class="seg" ${a}><button type="button" class="c" data-act="tapType" data-type="credit" aria-pressed="${p.type === 'credit'}">${t.credit}</button>
      <button type="button" class="p" data-act="tapType" data-type="payment" aria-pressed="${p.type === 'payment'}">${t.payment}</button></div>
    <div class="amount-view">${p.amt ? fmt(+p.amt) : '₹'}</div>
    <div class="keypad">${keys}</div>
    <div class="sheet-foot" ${a}><button type="button" class="btn" data-act="closeTap">${t.cancel}</button>
      <button type="button" class="btn primary" data-act="tapSave" ${p.cid && +p.amt > 0 ? '' : 'disabled'}>${t.save}</button></div>`;
}
function upiSheetHTML() {
  const u = S.upi, c = cust(u.cid), CS = STR[c.lang], a = tAttr(c.lang);
  const opts = [...new Set([c.bal, Math.round(c.bal / 200) * 100, 1000, 500].filter(v => v > 0 && v <= c.bal))];
  return `<div class="upi-head" ${a}><h3>${esc(CS.upiTitle)}</h3><button class="btn" data-act="closeUpi">✕</button></div>
    <div ${a}>${esc(CS.upiTo)}: <b>${esc(SHOP.name[c.lang])}</b> (${SHOP.upi})</div>
    <div class="upi-amt">${fmt(u.amt)}</div>
    <div class="sheet-row" style="justify-content:center">${opts.map(v => `<button type="button" class="pill" data-act="upiAmt" data-amt="${v}" aria-pressed="${u.amt === v}">${fmt(v)}</button>`).join('')}</div>
    <p class="upi-note" ${a}>${esc(CS.upiNote)}</p>
    <div class="sheet-foot"><span></span><button class="btn pay" data-act="upiPay" ${a}>${CS.upiPay}</button></div>`;
}

// ---------------- chrome ----------------
const STEP_ACTIONS = ['scan', 'credit', 'pay', 'overdue', 'custpay', 'summary'];
function currentStep() { const i = S.done.indexOf(false); return i === -1 ? 5 : i; }

function renderChrome() {
  const t = T(), L = S.lang;
  document.documentElement.lang = L === 'bho' || L === 'awa' ? 'hi' : L;
  $('tagline').textContent = t.tagline;
  $('aboutBtn').innerHTML = `<span class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg></span><span class="tx">${esc(t.about)}</span>`;
  $('aboutBtn').setAttribute('aria-label', t.about);
  $('resetBtn').innerHTML = `<span class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1M3.5 4v4.5H8"/></svg></span><span class="tx">${esc(t.reset)}</span>`;
  $('resetBtn').setAttribute('aria-label', t.reset);
  $('aboutClose').textContent = t.close;
  $('langSwitch').innerHTML = Object.entries(LANGS).map(([k, v]) =>
    `<button type="button" role="radio" data-act="lang" data-lang="${k}" aria-checked="${k === L}" ${tAttr(k)}>${v.native}</button>`).join('');
  const cur = currentStep(), focus = S.focus ?? cur;
  $('tour').innerHTML = t.steps.map((s, i) => `<button type="button" class="step ${S.done[i] ? 'done' : ''} ${i === focus ? 'current' : ''}" data-act="focusStep" data-step="${i}" ${tAttr(L)}>
      <span class="n">${S.done[i] ? '✓' : i + 1}</span><span><strong>${esc(s)}</strong><small>${esc(t.stepHints[i])}</small></span></button>`).join('');
  const sugg = { 0: [], 1: t.sugCredit, 2: t.sugPay, 3: t.sugOverdue, 4: [], 5: t.sugSummary }[focus];
  let chips = sugg.map(s => `<button type="button" class="chip" data-act="say" data-text="${esc(s)}" ${tAttr(L)}>${esc(s)}</button>`).join('');
  if (focus === 0) chips = `<button type="button" class="chip" data-act="scan" ${tAttr(L)}>${t.scanBtn}</button>`;
  if (focus === 4) chips = `<button type="button" class="chip" data-act="seeCust" data-cid="${S.lastStatement || 'c11'}" ${tAttr(L)}>${t.seeCustomer}</button>`;
  if (focus === 5) chips += `<button type="button" class="chip" data-act="summary" ${tAttr(L)}>${t.summaryBtn}</button>`;
  $('tryRow').innerHTML = `<span class="try-label" ${tAttr(L)}>${t.tryThis}:</span>${chips}`;
  ['shop', 'khata', 'cust'].forEach(p => {
    const b = $('tab-' + p);
    b.innerHTML = esc(t[{ shop: 'tabShop', khata: 'tabKhata', cust: 'tabCust' }[p]]) + (S.dots[p] ? '<span class="dot"></span>' : '');
    b.setAttribute('aria-selected', S.tab === p);
    b.setAttribute('lang', document.documentElement.lang);
  });
  document.querySelectorAll('.pane').forEach(p => p.classList.toggle('active', p.dataset.pane === S.tab));
  $('botName').textContent = t.botName;
  $('botOnline').textContent = t.online;
  $('summaryBtn').textContent = t.summaryBtn;
  const inp = $('ownerInput');
  inp.placeholder = t.inputPh; inp.setAttribute('lang', document.documentElement.lang); inp.dir = LANGS[L].dir;
  $('micBtn').setAttribute('aria-label', t.mic); $('sendBtn').setAttribute('aria-label', t.send); $('tapBtn').setAttribute('aria-label', t.tapMode);
  $('pickLabel').textContent = t.chooseCustomer;
  $('custSelect').innerHTML = S.customers.map(c => `<option value="${c.id}" ${c.id === S.selected ? 'selected' : ''}>${esc(nm(c))}</option>`).join('');
}

function render() {
  renderChrome();
  const oc = $('ownerChat');
  oc.innerHTML = S.owner.map(ownerMsgHTML).join('') + (S.typing ? '<div class="typing" aria-hidden="true"><i></i><i></i><i></i></div>' : '');
  oc.scrollTop = oc.scrollHeight;
  $('ledger').innerHTML = ledgerHTML();
  const c = cust(S.selected);
  $('custShopName').textContent = SHOP.name[c.lang];
  $('custShopName').setAttribute('lang', c.lang === 'ur' ? 'ur' : 'hi');
  $('custViewing').textContent = `${T().custPhone}: ${nm(c)} (${LANGS[c.lang].native})`;
  const msgs = S.cust[c.id] || [];
  const cc = $('custChat');
  cc.innerHTML = msgs.length ? msgs.map(m => custMsgHTML(c, m)).join('') : `<div class="msg system" ${tAttr(S.lang)}>${esc(T().custEmpty)}</div>`;
  cc.scrollTop = cc.scrollHeight;
  const ts = $('tapSheet'); ts.hidden = !S.tap; if (S.tap) ts.innerHTML = tapSheetHTML();
  const us = $('upiSheet'); us.hidden = !S.upi; if (S.upi) us.innerHTML = upiSheetHTML();
}

// ---------------- toasts & focus helpers ----------------
let toastTimer;
function toast(msg, actLabel, act, cid) {
  const el = $('toast');
  el.innerHTML = `<span ${tAttr(S.lang)}>${esc(msg)}</span>` + (actLabel ? `<button data-act="${act}" data-cid="${cid || ''}">${esc(actLabel)}</button>` : '');
  el.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 4200);
}
function showPane(p) {
  S.tab = p; S.dots[p] = false;
  if (window.matchMedia('(min-width: 1100px)').matches) {
    const pane = document.querySelector(`.pane[data-pane="${p}"]`);
    pane.classList.remove('pulse'); void pane.offsetWidth; pane.classList.add('pulse');
  }
}
const isWide = () => window.matchMedia('(min-width: 1100px)').matches;

// ---------------- actions ----------------
function findMsg(id) { return S.owner.find(m => m.id === id); }

function doScan() {
  if (S.scanned || S.scanning) return;
  S.scanning = true; if (!isWide()) S.tab = 'khata'; render();
  setTimeout(() => {
    S.scanning = false; S.scanned = true;
    const st = stats();
    bot('scanDone', { n: st.n, total: st.total, n60: st.n60, a60: st.a60, pct: st.pct });
    markStep(0); if (!isWide()) S.dots.shop = true;
    save(); render();
  }, 1700);
}

const ACTIONS = {
  lang: el => { S.lang = el.dataset.lang; },
  scan: () => doScan(),
  focusStep: el => { S.focus = +el.dataset.step; },
  say: el => { if (!isWide()) S.tab = 'shop'; handleText(el.dataset.text); return 'nosave'; },
  summary: () => { if (!isWide()) S.tab = 'shop'; doSummary(); },
  confirm: el => {
    const m = findMsg(el.dataset.id); if (!m || !m.open) return;
    m.open = false; const e = commitEntry(m.cid, m.type, m.amt, 'voice'); S.lastEntryId = e.id;
    const c = cust(m.cid); bot('saved', { cid: c.id, bal: c.bal });
    if (c.optIn) bot('notified', { cid: c.id });
  },
  edit: el => { const m = findMsg(el.dataset.id); if (!m) return; m.open = false; S.tap = { cid: m.cid, amt: String(m.amt), type: m.type }; },
  dismiss: el => { const m = findMsg(el.dataset.id); if (m) m.open = false; },
  pickType: el => { const m = findMsg(el.dataset.id); if (!m || !m.open) return; m.open = false; bot('confirm', { cid: m.cid, amt: m.amt, type: el.dataset.type, open: true }); },
  addCust: el => {
    const m = findMsg(el.dataset.id); if (!m || !m.open) return; m.open = false;
    const n = m.name, id = 'n' + uid();
    const lang = S.lang === 'en' ? 'hi' : S.lang;
    S.customers.push({ id, dev: n, ur: n, en: n, g: 'm', lang, bal: 0, days: 0, optIn: false, match: [n] });
    bot('newAdded', { cid: id }); bot('confirm', { cid: id, amt: m.amt, type: m.type, open: true });
  },
  openTap: el => { S.tap = { cid: null, amt: el.dataset.amt || '', type: 'credit' }; },
  tapCust: el => { S.tap.cid = el.dataset.cid; },
  tapType: el => { S.tap.type = el.dataset.type; },
  key: el => { const k = el.dataset.key, p = S.tap; p.amt = k === '⌫' ? p.amt.slice(0, -1) : (p.amt + k).replace(/^0+/, '').slice(0, 6); },
  closeTap: () => { S.tap = null; },
  tapSave: () => {
    const p = S.tap; if (!p.cid || !(+p.amt > 0)) return;
    const e = commitEntry(p.cid, p.type, +p.amt, 'tap'); S.lastEntryId = e.id; S.tap = null;
    const c = cust(p.cid); bot('saved', { cid: c.id, bal: c.bal }); if (c.optIn) bot('notified', { cid: c.id });
  },
  draft: el => { const c = cust(el.dataset.cid); bot('tone', { cid: c.id, tone: c.days >= 90 ? 1 : 0, sent: false }); },
  tone: el => { const m = findMsg(el.dataset.id); if (m && !m.sent) m.tone = +el.dataset.tone; },
  sendOwn: el => {
    const m = findMsg(el.dataset.id); if (!m || m.sent) return;
    const c = cust(m.cid); m.sent = true;
    toCust(c.id, 'stmt', { tone: m.tone, bal: c.bal, days: c.days });
    bot('sentOwn', { cid: c.id }); markStep(3); S.selected = c.id; S.lastStatement = c.id;
    if (isWide()) showPane('cust'); else toast(T().sentOwn(sh(c)), T().seeCustomer, 'seeCust', c.id);
  },
  seeCust: el => { if (el.dataset.cid) S.selected = el.dataset.cid; showPane('cust'); $('toast').hidden = true; },
  selectCust: el => { S.selected = el.dataset.cid; if (!isWide()) showPane('cust'); else showPane('cust'); },
  openUpi: el => { const c = cust(el.dataset.cid); if (c.bal > 0) S.upi = { cid: c.id, amt: c.bal >= 4000 ? Math.round(c.bal / 200) * 100 : c.bal }; },
  upiAmt: el => { S.upi.amt = +el.dataset.amt; },
  closeUpi: () => { S.upi = null; },
  upiPay: () => {
    const u = S.upi; S.upi = null;
    toCust(u.cid, 'paid', { amt: u.amt });
    bot('upi', { cid: u.cid, amt: u.amt, open: true });
    if (S.tab !== 'shop') S.dots.shop = true;
    if (isWide()) showPane('shop'); else toast(T().upiAlert(nm(cust(u.cid)), u.amt).split('।')[0], T().tabShop, 'goShop');
  },
  goShop: () => { showPane('shop'); $('toast').hidden = true; },
  received: el => {
    const m = findMsg(el.dataset.id); if (!m || !m.open) return; m.open = false;
    const e = commitEntry(m.cid, 'payment', m.amt, 'upi'); S.lastEntryId = e.id; markStep(4);
    bot('received', { cid: m.cid, amt: m.amt, bal: cust(m.cid).bal });
  },
  wrong: el => {
    const msgs = S.cust[el.dataset.cid] || []; const m = msgs.find(x => x.id === el.dataset.id); if (!m || m.flagged) return;
    m.flagged = true; toCust(el.dataset.cid, 'wrong');
    bot('dispute', { cid: el.dataset.cid, entryId: m.entryId, open: true });
    if (isWide()) showPane('shop'); else S.dots.shop = true;
  },
  undo: el => {
    const m = findMsg(el.dataset.id); if (!m || !m.open) return; m.open = false;
    const e = S.entries.find(x => x.id === m.entryId);
    if (e && !e.undone) { e.undone = true; const c = cust(e.cid); if (e.type === 'credit') c.bal = Math.max(0, c.bal - e.amt); else { c.bal += e.amt; S.recovered -= e.amt; } }
    bot('undone');
  },
  keep: el => { const m = findMsg(el.dataset.id); if (m) m.open = false; },
  speak: el => { const m = findMsg(el.dataset.id); if (m) speak(summarySpeech(m)); return 'nosave'; }
};

document.addEventListener('click', ev => {
  const el = ev.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const fn = ACTIONS[el.dataset.act]; if (!fn) return;
  ev.preventDefault();
  const r = fn(el);
  if (r !== 'nosave') { save(); render(); }
});
document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => { showPane(b.dataset.pane); save(); render(); }));
$('custSelect').addEventListener('change', e => { S.selected = e.target.value; save(); render(); });
$('sendBtn').addEventListener('click', () => handleText($('ownerInput').value));
$('ownerInput').addEventListener('keydown', e => { if (e.key === 'Enter') handleText(e.target.value); });
$('tapBtn').addEventListener('click', () => { S.tap = S.tap ? null : { cid: null, amt: '', type: 'credit' }; render(); });
$('summaryBtn').addEventListener('click', () => { doSummary(); save(); render(); });
$('resetBtn').addEventListener('click', () => { const lang = S.lang; S = freshState(); S.lang = lang; save(); render(); });
$('aboutBtn').addEventListener('click', () => $('aboutDlg').showModal());

// ---------------- voice ----------------
// Two engines: Claude's dictation capability when this page runs as a Claude artifact
// (the sandbox blocks the browser microphone there), else the browser's Web Speech API.
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, fallbackHi = false, dict = null, dictLangOk = true, dictText = '';
const DICT_LANG = { hi: 'hi', bho: 'hi', awa: 'hi', ur: 'ur', en: 'en' };
const micBtn = $('micBtn'), inp = $('ownerInput');
function micLive(on) { micBtn.classList.toggle('live', on); inp.placeholder = on ? T().listening : T().inputPh; }

if (window.claude && typeof window.claude.use === 'function') {
  window.claude.use('dictation').then(d => {
    if (!d) return;
    dict = d;
    d.onPartial(({ text }) => { inp.value = (dictText + ' ' + text).trim(); });
    d.onFinal(({ text }) => { dictText = (dictText + text).trim(); inp.value = dictText; });
    d.onState(({ state, reason }) => {
      if (state !== 'idle') { micLive(true); return; }
      micLive(false);
      if (reason === 'not_granted') toast(T().micDenied);
      if (reason === 'unavailable' && dictLangOk) dictLangOk = false;
      const txt = dictText.trim(); dictText = '';
      if (txt) handleText(txt);
    });
  }).catch(() => {});
}

micBtn.addEventListener('click', () => {
  if (dict) {
    if (dict.active()) { dict.stop().catch(() => {}); return; }
    dictText = ''; inp.value = '';
    const opts = dictLangOk ? { language: DICT_LANG[S.lang] } : undefined;
    dict.start(opts).catch(e => {
      if (e && e.code === 'not_granted') toast(T().micDenied);
      else if (e && e.code === 'unavailable' && dictLangOk) { dictLangOk = false; toast(T().micUnsupported); }
      else if (e && e.code !== 'stopped' && e.code !== 'dismissed') toast(T().micUnsupported);
    });
    return;
  }
  if (!SR) return toast(T().micUnsupported);
  if (rec) { rec.stop(); return; }
  rec = new SR();
  rec.lang = fallbackHi && S.lang === 'ur' ? 'hi-IN' : LANGS[S.lang].asr;
  rec.interimResults = true; rec.maxAlternatives = 1;
  let finalText = '';
  micLive(true);
  rec.onresult = e => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) finalText += e.results[i][0].transcript; else interim += e.results[i][0].transcript;
    }
    inp.value = finalText || interim;
  };
  rec.onerror = e => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast(T().micDenied);
    else if (e.error === 'language-not-supported') { fallbackHi = true; toast(T().micUnsupported); }
  };
  rec.onend = () => {
    micLive(false); rec = null;
    const txt = (finalText || inp.value).trim(); if (txt) handleText(txt);
  };
  try { rec.start(); } catch { rec = null; micLive(false); }
});

function speak(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const want = LANGS[S.lang].tts;
  const voices = speechSynthesis.getVoices();
  const v = voices.find(x => x.lang === want) || voices.find(x => x.lang.startsWith(want.slice(0, 2))) || voices.find(x => x.lang.startsWith('hi'));
  if (v) u.voice = v; u.lang = v ? v.lang : want; u.rate = 0.95;
  speechSynthesis.speak(u);
}

render();
