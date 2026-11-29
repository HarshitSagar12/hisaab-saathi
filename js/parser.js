// Hisaab Saathi — multilingual entry parser (Hindi, Bhojpuri, Awadhi, Urdu, English / Hinglish).
// Pure functions, no DOM. Rule-based so the demo works offline without any AI key.

const DIGIT_MAP = {
  '०':'0','१':'1','२':'2','३':'3','४':'4','५':'5','६':'6','७':'7','८':'8','९':'9',
  '۰':'0','۱':'1','۲':'2','۳':'3','۴':'4','۵':'5','۶':'6','۷':'7','۸':'8','۹':'9',
  '٠':'0','١':'1','٢':'2','٣':'3','٤':'4','٥':'5','٦':'6','٧':'7','٨':'8','٩':'9'
};

export function normalize(text) {
  let s = (text || '').normalize('NFC').toLowerCase();
  s = s.replace(/[०-९۰-۹٠-٩]/g, d => DIGIT_MAP[d]);
  s = s.replace(/़/g, '');            // nukta
  s = s.replace(/ँ/g, 'ं');      // chandrabindu -> anusvara
  s = s.replace(/[षश]/g, 'स');             // sh/s merge (Awadhi "रमेस" = "रमेश")
  s = s.replace(/ी/g, 'ि').replace(/ू/g, 'ु'); // long/short vowel merge
  s = s.replace(/[ً-ْٰ]/g, ''); // Urdu harakat
  s = s.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ۀ/g, 'ہ').replace(/ه/g, 'ہ');
  s = s.replace(/(\d),(?=\d)/g, '$1');      // 1,200 -> 1200
  s = s.replace(/[₹]/g, ' ');
  s = s.replace(/[।.,!?؟،:;"'()\-–—]/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}

const N = w => normalize(w);
const list = arr => arr.map(N);

// ---------- keyword banks (normalised once) ----------
const CREDIT = list([
  'उधार','उधारी','udhaar','udhar','udhari','udhaari','ادھار','ادہار','credit',
  'खाते में','खाता में','khate me','khate mein','khata me','likh do','likh lo','लिख दो','लिख लो','लिख द','लिखि देव','لکھ دو',
  'le gaya','le gaye','le gayi','le gail','le gailan','lai gaye','ले गया','ले गए','ले गई','ले गइलें','ले गइल','ले गइली','ले गइलन','लै गए','लै गवा','लै गईं',
  'لے گیا','لے گئے','لے گئی'
]);
const PAY_STRONG = list([
  'जमा','jama','jamaa','جمع','वापस','wapas','waapas','واپس','मिला','मिलल','मिलि गवा','mila','milal','ملا',
  'paid','pay kiya','chuka','chukaya','चुका','चुकाए','چکا','received','bhar diya','भर दिया','भरले',
  'दे गया','दे गए','दे गई','दे गइलें','दे गइल','दे गइली','दै गए','दै गईं','de gaya','de gaye','de gayi','de gail','دے گیا','دے گئے','دے گئی',
  'दिहलें','दिहलस','दिहलन','दिहिन','dihlas','dihlan','dihin'
]);
const GIVE = list(['दिया','दिए','दिये','दिहनी','दिहलीं','दिहा','दिहेन','diya','diye','dihni','dihli','diha','دیا','دیے']);
const NE = list(['ने','ne','نے']);
const TO = list(['को','ko','کو','के','ke','का','ka']);
const SUMMARY_A = list(['आज','aaj','آج','today']);
const SUMMARY_B = list(['हिसाब','hisaab','hisab','حساب','summary','account']);
const SUMMARY_ALONE = list(['शाम का हिसाब','साँझ के हिसाब','साँझ कै हिसाब','sham ka hisab','shaam ka hisaab','شام کا حساب','evening summary','summary','रिपोर्ट','report']);
const OVERDUE = list([
  'कौन','किसका','किसके','किस पर','केकरा','केकर','केहके','केहका','kaun','kiska','kiske','kekra','kehke','کون','کس','who','overdue',
  'पुराना','पुरान','purana','पुराने','list','सूची','لسٹ'
]);
const BALANCE = list(['कितना','केतना','कितना बाकी','kitna','ketna','کتنا','how much','balance','बैलेंस']);
const HELP = list(['help','मदद','madad','مدد','सहायता']);
const DAY_WORDS = list(['दिन','din','دن','day','days']);

// ---------- number words ----------
const UNITS = new Map(Object.entries({
  'एक':1,'ek':1,'ایک':1,'दो':2,'दू':2,'do':2,'du':2,'دو':2,'तीन':3,'teen':3,'tin':3,'تین':3,'चार':4,'char':4,'chaar':4,'چار':4,
  'पांच':5,'पाँच':5,'paanch':5,'panch':5,'پانچ':5,'छह':6,'छः':6,'छव':6,'chhe':6,'chhah':6,'چھ':6,'सात':7,'saat':7,'سات':7,
  'आठ':8,'aath':8,'آٹھ':8,'नौ':9,'nau':9,'نو':9,'दस':10,'das':10,'دس':10,'ग्यारह':11,'gyarah':11,'बारह':12,'barah':12,
  'पंद्रह':15,'pandrah':15,'बीस':20,'bees':20,'بیس':20,'पच्चीस':25,'pachchis':25,'तीस':30,'tees':30,'تیس':30,
  'चालीस':40,'chalis':40,'چالیس':40,'पचास':50,'pachas':50,'pachaas':50,'پچاس':50,'साठ':60,'साठि':60,'ساٹھ':60,
  'सत्तर':70,'sattar':70,'ستر':70,'अस्सी':80,'assi':80,'اسی':80,'नब्बे':90,'nabbe':90,'نوے':90
}).map(([k,v]) => [N(k), v]));
const FRAC = new Map([['डेढ़',1.5],['डेढ',1.5],['dedh',1.5],['ڈیڑھ',1.5],['ढाई',2.5],['dhai',2.5],['ڈھائی',2.5]].map(([k,v]) => [N(k), v]));
const SADHE = new Set(list(['साढ़े','साढे','sadhe','ساڑھے']));
const HUNDRED = new Set(list(['सौ','sau','سو','hundred']));
const THOUSAND = new Set(list(['हजार','हज़ार','hazaar','hazar','hajar','ہزار','thousand']));

function wordsToNumber(tokens) {
  let total = 0, current = 0, found = false, sadhe = false;
  for (const t of tokens) {
    if (UNITS.has(t)) { current += UNITS.get(t) + (sadhe ? 0.5 : 0); sadhe = false; found = true; }
    else if (FRAC.has(t)) { current += FRAC.get(t); found = true; }
    else if (SADHE.has(t)) { sadhe = true; }
    else if (HUNDRED.has(t)) { current = (current || 1) * 100; found = true; }
    else if (THOUSAND.has(t)) { total += (current || 1) * 1000; current = 0; found = true; }
  }
  return found ? Math.round(total + current) : null;
}

function has(text, bank) {
  const padded = ` ${text} `;
  return bank.some(k => padded.includes(` ${k} `) || (k.length > 3 && /[^\x00-\x7F]/.test(k) && text.includes(k)));
}
function hasToken(tokens, bank) { return tokens.some(t => bank.includes(t)); }

function extractAmount(norm) {
  const tokens = norm.split(' ');
  for (let i = 0; i < tokens.length; i++) {
    if (/^\d+(\.\d+)?$/.test(tokens[i])) {
      const next = tokens[i + 1] || '';
      if (DAY_WORDS.includes(next)) continue;          // "60 दिन" is a duration, not an amount
      return { amount: Math.round(parseFloat(tokens[i])), index: i };
    }
  }
  const w = wordsToNumber(tokens);
  return w ? { amount: w, index: -1 } : null;
}

function extractDays(norm) {
  const m = norm.match(/(\d+)\s*(दिन|din|دن|days?)/);
  return m ? parseInt(m[1], 10) : 60;
}

function lev(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i-1][j] + 1, dp[i][j-1] + 1, dp[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
  return dp[a.length][b.length];
}

function findCustomer(norm, customers) {
  let best = null;
  const padded = ` ${norm} `;
  for (const c of customers) {
    for (const v of c.match) {
      const nv = N(v);
      if (padded.includes(` ${nv} `) || padded.includes(` ${nv}`)) {
        if (!best || nv.length > best.len) best = { id: c.id, len: nv.length };
      }
    }
  }
  if (best) return best.id;
  // fuzzy on first-name tokens (handles ASR spelling drift)
  const tokens = norm.split(' ').filter(t => t.length >= 4 && !/^\d/.test(t));
  for (const c of customers) {
    for (const v of c.match) {
      const nv = N(v);
      if (nv.includes(' ')) continue;
      if (tokens.some(t => lev(t, nv) <= 1)) return c.id;
    }
  }
  return null;
}

const STOP = new Set([...CREDIT, ...PAY_STRONG, ...GIVE, ...NE, ...TO, ...SUMMARY_A, ...SUMMARY_B, ...OVERDUE, ...BALANCE,
  ...list(['रुपये','रुपया','रुपिया','rupaye','rupees','rs','روپے','का','की','में','मे','पर','से','ji','जी','جی','kiye','kiya','किए','किया','कइली','कइलें','किहिन','kaili','kihin','kiye','کیے','کیا','added','add','लिखो','हैं','है','बा','अहै'])]);

function guessName(norm) {
  const tokens = norm.split(' ');
  const cand = tokens.filter(t => !STOP.has(t) && !/^\d/.test(t) && !UNITS.has(t) && !HUNDRED.has(t) && !THOUSAND.has(t) && !FRAC.has(t) && !SADHE.has(t) && t.length > 1);
  return cand.length ? cand[0] : null;
}

/**
 * parse(text, customers) -> intent object
 * intents: summary | overdue | balance | help | entry | name_only | unknown
 * entry.type: credit | payment | ambiguous ; entry.customerId or entry.nameGuess
 */
export function parse(text, customers) {
  const norm = normalize(text);
  if (!norm) return { intent: 'unknown' };
  const tokens = norm.split(' ');
  const customerId = findCustomer(norm, customers);

  if (has(norm, SUMMARY_ALONE) || (has(norm, SUMMARY_A) && has(norm, SUMMARY_B) && !customerId)) return { intent: 'summary' };
  if (has(norm, OVERDUE) && !customerId) return { intent: 'overdue', days: extractDays(norm) };
  if (has(norm, HELP)) return { intent: 'help' };

  const amt = extractAmount(norm);
  if (customerId && has(norm, BALANCE) && !amt) return { intent: 'balance', customerId };

  if (amt) {
    let type = 'ambiguous';
    if (has(norm, CREDIT)) type = 'credit';
    else if (has(norm, PAY_STRONG)) type = 'payment';
    else if (hasToken(tokens, GIVE) && hasToken(tokens, NE)) type = 'payment';
    else if (hasToken(tokens, GIVE) && hasToken(tokens, TO)) type = 'credit';
    else if (hasToken(tokens, GIVE)) type = 'credit';
    const out = { intent: 'entry', amount: amt.amount, type };
    if (customerId) out.customerId = customerId; else out.nameGuess = guessName(norm);
    return out;
  }
  if (customerId) return { intent: 'balance', customerId };
  return { intent: 'unknown' };
}
