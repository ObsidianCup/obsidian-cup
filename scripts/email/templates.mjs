// Emails sent from the queue, in English and Bangla (lang 'bn', chosen by the
// player under Profile > Preferences). Bangla follows docs/translation/BANGLA-VOICE.md:
// spoken Bangla, no pronouns, Bangla digits, names and codes in English letters.
const SITE = 'https://obsidiancup.vercel.app';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function frame(title, bodyHtml, lang = 'en') {
  const bn = lang === 'bn';
  return `<!doctype html><html lang="${bn ? 'bn' : 'en'}"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="color-scheme" content="light" /><meta name="supported-color-schemes" content="light" /><title>${esc(title)}</title></head><body style="margin:0;background:#f4f2ee;">
<div style="margin:0;padding:32px 16px;background:#f4f2ee;font-family:${bn ? "'Noto Sans Bengali','Hind Siliguri',Vrinda," : ''}Arial,Helvetica,sans-serif;color:#1a1a1a;">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:8px;overflow:hidden;border:1px solid #e4e0d8;">
    <div style="background:#0b1012;padding:28px 24px;text-align:center;">
      <img src="${SITE}/assets/email-logo.png" width="84" height="60" alt="Obsidian Cup" style="display:block;margin:0 auto 12px;" />
      <div style="color:#eeeae3;font-size:18px;font-weight:bold;letter-spacing:1px;">OBSIDIAN CUP</div>
    </div>
    <div style="padding:32px 28px;">
      <h1 style="margin:0 0 16px;font-size:22px;font-weight:bold;color:#0b1012;">${esc(title)}</h1>
      ${bodyHtml}
    </div>
    <div style="padding:18px 28px;border-top:1px solid #eee;font-size:12px;line-height:1.6;color:#666;">
      Obsidian Cup, ${bn ? 'বাংলাদেশ' : 'Bangladesh'}. <a href="https://www.instagram.com/obsidian.volleyball/" style="color:#666;">@obsidian.volleyball</a> · <a href="https://www.instagram.com/obsidian.futsal/" style="color:#666;">@obsidian.futsal</a><br />
      ${bn ? 'প্রশ্ন থাকলে এই ইমেইলের রিপ্লাই দিন, অথবা লিখুন obsidiancup.official@gmail.com ঠিকানায়।' : 'Questions? Reply to this email or write to obsidiancup.official@gmail.com'}
    </div>
  </div>
</div></body></html>`;
}
const p = (t) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#333;">${t}</p>`;
const code = (c) => `<p style="margin:8px 0 24px;text-align:center;"><span style="display:inline-block;font-family:'Courier New',monospace;font-size:28px;letter-spacing:4px;padding:12px 20px;border-radius:6px;background:#0b1012;color:#eeeae3;">${esc(c)}</span></p>`;
const button = (href, label) => `<p style="margin:0 0 24px;text-align:center;"><a href="${href}" style="display:inline-block;background:#0b1012;color:#eeeae3;text-decoration:none;padding:14px 28px;border-radius:6px;font-size:15px;font-weight:bold;">${esc(label)}</a></p>`;

// Bangla digits and month names, for dates the database writes in English ("1 December 2026").
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const BN_MONTHS = { January: 'জানুয়ারি', February: 'ফেব্রুয়ারি', March: 'মার্চ', April: 'এপ্রিল', May: 'মে', June: 'জুন',
  July: 'জুলাই', August: 'আগস্ট', September: 'সেপ্টেম্বর', October: 'অক্টোবর', November: 'নভেম্বর', December: 'ডিসেম্বর' };
const bnDate = (s) => String(s ?? '').replace(/[A-Z][a-z]+/g, (m) => BN_MONTHS[m] || m).replace(/[0-9]/g, (d) => BN_DIGITS[d]);
const firstName = (d) => String(d.name || '').split(/\s+/)[0] || '';

// ---------- Tournament details ----------
// Filled in from the Tournaments tab of the organiser page when the email goes out (database 032,
// email_tournaments). Nothing here changes from season to season. A detail that is not set yet is
// left out, and with no open tournament the whole block is left out.
const MAIL = 'obsidiancup.official@gmail.com';
const WORDS = {
  en: { one: 'The tournament', many: 'Coming up', sport: 'Sport', dates: 'Dates', date: 'Date', venue: 'Venue', contact: 'Contact', volleyball: 'Volleyball', football: 'Futsal', to: 'to' },
  bn: { one: 'টুর্নামেন্টের তথ্য', many: 'সামনের টুর্নামেন্ট', sport: 'খেলা', dates: 'তারিখ', date: 'তারিখ', venue: 'ভেন্যু', contact: 'যোগাযোগ', volleyball: 'ভলিবল', football: 'ফুটসাল', to: 'থেকে' },
};
const INSTAGRAM = { volleyball: 'obsidian.volleyball', football: 'obsidian.futsal' };
const MONTHS = Object.keys(BN_MONTHS);

export function dateRange(from, to, lang) {
  const read = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s ?? '')); return m && MONTHS[m[2] - 1] ? { y: m[1], m: MONTHS[m[2] - 1], d: String(Number(m[3])) } : null; };
  const a = read(from), b = read(to);
  if (!a) return '';
  const full = (x) => `${x.d} ${x.m} ${x.y}`;
  let s = full(a);
  if (b && full(b) !== full(a)) {
    const start = a.y !== b.y ? full(a) : a.m !== b.m ? `${a.d} ${a.m}` : a.d;
    s = `${start} ${WORDS[lang].to} ${full(b)}`;
  }
  return lang === 'bn' ? bnDate(s) : s;
}

// The email's own tournament (data.event) when it is still on; otherwise what is coming up, three at most.
function tournamentsFor(d) {
  const all = Array.isArray(d.tournaments) ? d.tournaments : [];
  const own = all.filter((e) => d.event && e.id === d.event);
  return own.length ? { own: true, list: own } : { own: false, list: all.slice(0, 3) };
}
function tournamentRows(e, lang) {
  const w = WORDS[lang], when = dateRange(e.starts_on, e.ends_on, lang);
  return [
    [w.sport, w[e.sport]],
    [e.ends_on && e.ends_on !== e.starts_on ? w.dates : w.date, when],
    [w.venue, String(e.venue || '').trim()],
    [w.contact, INSTAGRAM[e.sport] ? `Instagram @${INSTAGRAM[e.sport]}` : ''],
  ].filter((r) => r[1]);
}
// The venue opens in the phone's map app.
const mapLink = (venue) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue)}`;
const heading = (t, lang) => (t.own || t.list.length === 1 ? WORDS[lang].one : WORDS[lang].many);
function tournamentHtml(t, lang) {
  if (!t.list.length) return '';
  return `<div style="margin:0 0 20px;padding:18px 20px;background:#eef5f6;border-left:4px solid #0b1012;border-radius:6px;">
<p style="margin:0 0 4px;font-size:13px;color:#4a5a5e;">${esc(heading(t, lang))}</p>
${t.list.map((e, i) => `<p style="margin:${i ? '18px' : '0'} 0 8px;font-size:18px;line-height:1.4;font-weight:bold;color:#0b1012;">${esc(e.name)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${tournamentRows(e, lang).map(([k, v]) =>
    `<tr><td style="padding:3px 16px 3px 0;font-size:14px;line-height:1.5;color:#4a5a5e;vertical-align:top;white-space:nowrap;">${esc(k)}</td><td style="padding:3px 0;font-size:14px;line-height:1.5;color:#1a1a1a;vertical-align:top;">${k === WORDS[lang].venue ? `<a href="${esc(mapLink(v))}" style="color:#1a1a1a;">${esc(v)}</a>` : esc(v)}</td></tr>`).join('')}</table>`).join('\n')}
</div>`;
}
const tournamentText = (t, lang) => (t.list.length
  ? [heading(t, lang), ...t.list.map((e) => [e.name, ...tournamentRows(e, lang).map(([k, v]) => `${k}: ${v}`)].join('\n'))].join('\n') : '');

// ---------- One layout for new emails ----------
// body: the paragraphs per language; '[tournament]' marks where the details go. langs: one language, or
// two to put both in the same email. The HTML and the plain-text version are made from the same words.
function letter({ langs, subject, title, body, tournaments = { list: [] }, link }) {
  const line = '<hr style="border:0;border-top:1px solid #e4e0d8;margin:8px 0 24px;" />';
  const html = langs.map((l) => body[l].map((x) => (x === '[tournament]' ? tournamentHtml(tournaments, l) : p(esc(x)))).join('')).join(line);
  const text = langs.map((l) => body[l].map((x) => (x === '[tournament]' ? tournamentText(tournaments, l) : x)).filter(Boolean).join('\n\n')).join('\n\n---\n\n');
  return {
    subject,
    html: frame(title, html + (link ? button(link[0], link[1]) : ''), langs[0]),
    text: text + (link ? `\n\n${link[1]}: ${link[0]}` : '') + '\n',
  };
}

export const TEMPLATES = {
  welcome: {
    en: (d) => {
      const name = String(d.name || '').split(/\s+/)[0] || 'there';
      return {
        subject: `Your Obsidian Cup player code: ${d.player_code}`,
        html: frame(`Welcome, ${name}`,
          p('Your Obsidian Cup player account is ready. This is your player code. It stays with you for every season, on team lists, at check-in and on certificates.')
          + code(d.player_code)
          + p('You can log in with this code or your email. Next, finish your profile so you are ready when registration opens.')
          + tournamentHtml(tournamentsFor(d), 'en')
          + button(`${SITE}/pages/account.html`, 'Open my account')),
        text: `Welcome, ${name}.\n\nYour Obsidian Cup player code is ${d.player_code}. It stays with you for every season.\nYou can log in with this code or your email: ${SITE}/pages/account.html\n`,
      };
    },
    bn: (d) => {
      const name = firstName(d);
      return {
        subject: `Obsidian Cup প্লেয়ার কোড: ${d.player_code}`,
        html: frame(name ? `স্বাগতম, ${name}` : 'স্বাগতম',
          p('Obsidian Cup প্লেয়ার অ্যাকাউন্ট তৈরি হয়ে গেছে। নিচে প্লেয়ার কোড দেওয়া আছে। সব আসরে এই এক কোডই চলবে, দলের তালিকা, চেক-ইন আর সার্টিফিকেটেও।')
          + code(d.player_code)
          + p('লগ ইন করা যাবে এই কোড বা ইমেইল দিয়ে। প্রোফাইলের কাজ এখনই শেষ করে রাখুন, রেজিস্ট্রেশন শুরু হলে আর দেরি হবে না।')
          + tournamentHtml(tournamentsFor(d), 'bn')
          + button(`${SITE}/pages/account.html`, 'অ্যাকাউন্ট খুলুন'), 'bn'),
        text: `স্বাগতম${name ? ', ' + name : ''}।\n\nObsidian Cup প্লেয়ার কোড: ${d.player_code}। সব আসরে এই এক কোডই চলবে।\nলগ ইন করা যাবে এই কোড বা ইমেইল দিয়ে: ${SITE}/pages/account.html\n`,
      };
    },
  },
  code_changed: {
    en: (d) => ({
      subject: `Your new Obsidian Cup player code: ${d.player_code}`,
      html: frame('Your player code changed',
        p(`Your player code is now:`) + code(d.player_code)
        + p(`Your old code ${esc(d.old_code)} no longer works for logging in. If you did not make this change, write to us straight away.`)
        + button(`${SITE}/pages/account.html`, 'Open my account')),
      text: `Your Obsidian Cup player code is now ${d.player_code}. Your old code ${d.old_code} no longer works. If you did not do this, email obsidiancup.official@gmail.com.\n`,
    }),
    bn: (d) => ({
      subject: `নতুন প্লেয়ার কোড: ${d.player_code}`,
      html: frame('প্লেয়ার কোড বদলেছে',
        p('নতুন প্লেয়ার কোড:') + code(d.player_code)
        + p(`আগের কোড ${esc(d.old_code)} দিয়ে আর লগ ইন করা যাবে না। কোডটা নিজে না বদলে থাকলে এখনই ইমেইল করুন।`)
        + button(`${SITE}/pages/account.html`, 'অ্যাকাউন্ট খুলুন'), 'bn'),
      text: `নতুন প্লেয়ার কোড: ${d.player_code}। আগের কোড ${d.old_code} দিয়ে আর লগ ইন করা যাবে না। কোডটা নিজে না বদলে থাকলে ইমেইল করুন: obsidiancup.official@gmail.com\n`,
    }),
  },
  deletion_requested: {
    en: (d) => {
      const name = String(d.name || '').split(/\s+/)[0] || 'there';
      return {
        subject: 'Your Obsidian Cup account will be deleted',
        html: frame(`Hi ${name}`,
          p(`You asked us to delete your Obsidian Cup account. It will be deleted on <strong>${esc(d.delete_on)}</strong>.`)
          + p('Changed your mind? Log in before then and your account stays, with everything in it.')
          + button(`${SITE}/pages/account.html`, 'Keep my account')
          + p('If you did not ask for this, log in now and change your password, then write to us.')),
        text: `You asked us to delete your Obsidian Cup account. It will be deleted on ${d.delete_on}.\nTo keep it, log in before then: ${SITE}/pages/account.html\nIf you did not ask for this, log in, change your password and email obsidiancup.official@gmail.com.\n`,
      };
    },
    bn: (d) => ({
      subject: 'Obsidian Cup অ্যাকাউন্ট মুছে যাবে ১৪ দিন পর',
      html: frame('অ্যাকাউন্ট মোছার অনুরোধ এসেছে',
        p(`Obsidian Cup অ্যাকাউন্ট মোছার অনুরোধ এসেছে। অ্যাকাউন্টটা <strong>${esc(bnDate(d.delete_on))}</strong> তারিখে মুছে যাবে।`)
        + p('অ্যাকাউন্ট রেখে দিতে চাইলে তার আগে একবার লগ ইন করলেই চলবে। সব তথ্য আগের মতোই থাকবে।')
        + button(`${SITE}/pages/account.html`, 'অ্যাকাউন্ট রেখে দিন')
        + p('অনুরোধটা নিজে না করে থাকলে এখনই লগ ইন করে পাসওয়ার্ড বদলে ফেলুন, তারপর ইমেইল করুন।'), 'bn'),
      text: `Obsidian Cup অ্যাকাউন্ট মোছার অনুরোধ এসেছে। অ্যাকাউন্টটা ${bnDate(d.delete_on)} তারিখে মুছে যাবে।\nরেখে দিতে চাইলে এর আগে লগ ইন করুন: ${SITE}/pages/account.html\nঅনুরোধটা নিজে না করে থাকলে লগ ইন করে পাসওয়ার্ড বদলে ইমেইল করুন: obsidiancup.official@gmail.com\n`,
    }),
  },
  deletion_cancelled: {
    en: (d) => {
      const name = String(d.name || '').split(/\s+/)[0] || 'there';
      return {
        subject: 'Your Obsidian Cup account is staying',
        html: frame(`Welcome back, ${name}`,
          p('You logged in, so your account will not be deleted. Everything is just as you left it.')
          + p('If this was not you, change your password and write to us straight away.')),
        text: 'You logged in, so your Obsidian Cup account will not be deleted. If this was not you, change your password and email obsidiancup.official@gmail.com.\n',
      };
    },
    bn: (d) => {
      const name = firstName(d);
      return {
        subject: 'Obsidian Cup অ্যাকাউন্ট আর মোছা হবে না',
        html: frame(name ? `আবার স্বাগতম, ${name}` : 'আবার স্বাগতম',
          p('লগ ইন করায় অ্যাকাউন্ট আর মোছা হবে না। সবকিছু আগের মতোই আছে।')
          + p('লগ ইনটা নিজে না করে থাকলে এখনই পাসওয়ার্ড বদলে ইমেইল করুন।'), 'bn'),
        text: 'লগ ইন করায় Obsidian Cup অ্যাকাউন্ট আর মোছা হবে না। লগ ইনটা নিজে না করে থাকলে পাসওয়ার্ড বদলে ইমেইল করুন: obsidiancup.official@gmail.com\n',
      };
    },
  },
  account_deleted: {
    en: (d) => {
      const name = String(d.name || '').split(/\s+/)[0] || 'there';
      return {
        subject: 'Your Obsidian Cup account has been deleted',
        html: frame(`Goodbye for now, ${name}`,
          p('Your Obsidian Cup account has been deleted, with your profile, photo and contact details. Your player code is retired and will not be given to anyone else.')
          + p('We keep past results and team lists as tournament history, and the records of what you agreed to, as our Privacy Notice explains.')
          + p('You are welcome back any time: just create a new account.')),
        text: 'Your Obsidian Cup account has been deleted, with your profile, photo and contact details. Past results, team lists and consent records are kept as our Privacy Notice explains. You are welcome back any time.\n',
      };
    },
    bn: (d) => {
      const name = firstName(d);
      return {
        subject: 'Obsidian Cup অ্যাকাউন্ট মুছে ফেলা হয়েছে',
        html: frame(name ? `আবার দেখা হবে, ${name}` : 'আবার দেখা হবে',
          p('Obsidian Cup অ্যাকাউন্ট মুছে ফেলা হয়েছে। প্রোফাইল, ছবি আর যোগাযোগের তথ্যও আর নেই। প্লেয়ার কোডটা আর কাউকে দেওয়া হবে না।')
          + p('আগের ফলাফল আর দলের তালিকা টুর্নামেন্টের ইতিহাসের অংশ, তাই সেগুলো থেকে যাবে। সম্মতির রেকর্ডও থাকবে। বিস্তারিত আছে প্রাইভেসি নোটিশে।')
          + p('আবার খেলতে চাইলে যেকোনো সময় নতুন অ্যাকাউন্ট খোলা যাবে।'), 'bn'),
        text: 'Obsidian Cup অ্যাকাউন্ট মুছে ফেলা হয়েছে। প্রোফাইল, ছবি আর যোগাযোগের তথ্যও আর নেই। আগের ফলাফল, দলের তালিকা আর সম্মতির রেকর্ড থেকে যাবে, বিস্তারিত আছে প্রাইভেসি নোটিশে। আবার খেলতে চাইলে যেকোনো সময় নতুন অ্যাকাউন্ট খোলা যাবে।\n',
      };
    },
  },
  // To the parent of a player under 18 (032): both languages in one email, the player's language first.
  parent_notice: { en: (d) => parentNotice(d, false), bn: (d) => parentNotice(d, true) },
  // Three days before the deadline: what this player still has to do (045).
  player_finish: { en: (d) => playerFinish(d, 'en'), bn: (d) => playerFinish(d, 'bn') },
  // An organiser has already seen the ID: no photo of it to send (038).
  id_seen: { en: (d) => idSeen(d, 'en'), bn: (d) => idSeen(d, 'bn') },
  // Something has to be sent again, and what waits for the organisers (039).
  id_again: { en: (d) => sendAgain('id', d, 'en'), bn: (d) => sendAgain('id', d, 'bn') },
  photo_again: { en: (d) => sendAgain('photo', d, 'en'), bn: (d) => sendAgain('photo', d, 'bn') },
  organiser_waiting: { en: organiserWaiting },
  // To the captain and the vice captain (034, 039).
  ...Object.fromEntries(['team_pay_reminder', 'team_place_offered', 'team_waitlisted', 'team_payment_not_found', 'team_released', 'team_ids_off', 'team_lost_ids', 'team_no_place', 'team_new_captain', 'team_finish', 'team_confirmed', 'team_invoice',
    'team_requests', 'team_not_ready', 'team_details', 'team_match_day', 'team_thanks']
    .map((k) => [k, { en: (d) => teamLetter(k, d, 'en'), bn: (d) => teamLetter(k, d, 'bn') }])),
};

// "30 December 2026, 2:15 PM" in Bangladesh time; Bangla says the part of the day instead of AM or PM.
export function deadline(iso, lang) {
  const at = new Date(iso || NaN);
  if (isNaN(at)) return '';
  const v = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(at).map((x) => [x.type, x.value]));
  const h = Number(v.hour), clock = `${h % 12 || 12}:${v.minute}`, day = `${v.day} ${v.month} ${v.year}`;
  if (lang !== 'bn') return `${day}, ${clock} ${h < 12 ? 'AM' : 'PM'}`;
  const part = h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকেল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
  return bnDate(`${day}, ${part} ${clock}`);
}

function teamLetter(kind, d, lang) {
  const team = String(d.team || '').trim(), cat = String(d.category || '').trim(), cup = String(d.event_name || '').trim();
  const until = deadline(d.until, lang), last = deadline(d.last, lang);
  const fee = Number(d.late_fee) || 0, late = fee > 0 && last && new Date(d.last) > new Date(d.until);   // can still pay after the deadline
  const over = new Date(d.last || NaN) < new Date();
  const taka = lang === 'bn' ? fee.toLocaleString('bn-BD') : fee.toLocaleString('en-IN');
  const n = Number(d.n) || 0, lock = dateRange(d.lock, null, lang);
  const words = {
    team_pay_reminder: {
      en: [`Pay the entry fee for ${team} by ${until}`, [
        `The payment deadline for ${team} (${cat}) is ${until} (Bangladesh time). The entry fee has not come in yet.`,
        late ? `From that point, every day of delay adds a late charge of ${taka} taka if the team wishes to play. Payments are accepted until ${last}. After that, no payment is taken and the place is gone.`
          : 'After that, the place is gone.',
        'The captain can pay only when every player is ready, with a checked ID and an approved photo. The Team tab shows who is missing what.',
        'The amount and the bKash number are in the Team tab too. Pay only to the number shown there. The captain then enters the transaction ID.',
        'This email goes to the captain and the vice captain.']],
      bn: [`${team}: এন্ট্রি ফি দেওয়ার শেষ সময় ${until}`, [
        `${team} (${cat}) দলের পেমেন্টের শেষ সময় ${until}। এন্ট্রি ফি এখনো পাওয়া যায়নি।`,
        late ? `এরপর প্রতিদিনের দেরির জন্য ${taka} টাকা করে লেট ফি যোগ হবে। ${last} পর্যন্ত পেমেন্ট নেওয়া হবে। তারপর আর নেওয়া হবে না, জায়গাও থাকবে না।`
          : 'এর মধ্যে পেমেন্ট না হলে জায়গা থাকবে না।',
        'দলের সবার আইডি আর ছবি যাচাই শেষ হলে তবেই পেমেন্ট করা যাবে। কার কী বাকি, তা দেখা যাবে "দল" ট্যাবে।',
        'টাকার পরিমাণ আর bKash নম্বরও ওখানেই। টাকা পাঠান শুধু ওই নম্বরেই। তারপর অধিনায়ক ট্রানজেকশন আইডি লিখে দেবেন।',
        'অধিনায়ক আর সহ-অধিনায়ক, দুজনের কাছেই এই ইমেইল পাঠানো হয়েছে।']],
    },
    team_place_offered: {
      en: [`A place is free for ${team}`, [
        `Good news: a place has opened in ${cat}, and ${team} is next on the waitlist.`,
        until ? `Pay the entry fee by ${until} (Bangladesh time) to take it. After that, the place goes to the next team.` : 'Pay the entry fee within 24 hours to take it. After that, the place goes to the next team.',
        'The captain can pay only when every player is ready, with a checked ID and an approved photo. The Team tab shows who is missing what.',
        'The amount and the bKash number are in the Team tab of your account. Pay only to the number shown there.']],
      bn: [`${team}: জায়গা খালি হয়েছে`, [
        `সুখবর: ${cat} বিভাগে একটা জায়গা খালি হয়েছে, আর অপেক্ষমাণ তালিকায় এবার ${team}-এর পালা।`,
        until ? `খেলতে চাইলে ${until}-এর মধ্যে এন্ট্রি ফি দিতে হবে। না হলে সুযোগ পাবে পরের দল।` : 'খেলতে চাইলে ২৪ ঘণ্টার মধ্যে এন্ট্রি ফি দিতে হবে। না হলে সুযোগ পাবে পরের দল।',
        'দলের সবার আইডি আর ছবি যাচাই শেষ হলে তবেই পেমেন্ট করা যাবে। কার কী বাকি, তা দেখা যাবে "দল" ট্যাবে।',
        'টাকার পরিমাণ আর bKash নম্বর আছে অ্যাকাউন্টের "দল" ট্যাবে। টাকা পাঠান শুধু ওই নম্বরেই।']],
    },
    team_waitlisted: {
      en: [`${team} is on the waitlist`, [
        `All places in ${cat} are taken now. Places go to the first teams that finish everything and pay, and there is no payment from ${team} yet.`,
        'Do not send any money now. The team, its players and its name stay as they are.',
        'If a place opens, it goes to the first team on the waitlist with every player ready: ID checked and photo approved. So finish that now. We will email the captain, and the team then has 24 hours to pay.',
        'Already sent the money? Reply to this email with a screenshot of the bKash message, and all of it is sent back.']],
      bn: [`${team} এখন অপেক্ষমাণ তালিকায়`, [
        `${cat} বিভাগের সব জায়গা পূর্ণ। যে দল আগে সব শেষ করে পেমেন্ট করে, জায়গা পায় সেই দল। আর ${team}-এর পেমেন্ট এখনো আসেনি।`,
        'এখন টাকা পাঠাবেন না। দল, খেলোয়াড় আর দলের নাম আগের মতোই থাকছে।',
        'জায়গা খালি হলে সুযোগ পাবে তালিকার প্রথম সেই দল, যার সব খেলোয়াড়ের আইডি আর ছবি যাচাই হয়ে গেছে। তাই এই কাজ এখনই শেষ করে রাখা ভালো। অধিনায়কের কাছে ইমেইল যাবে, তারপর পেমেন্টের জন্য থাকবে ২৪ ঘণ্টা।',
        'টাকা আগেই পাঠানো হয়ে থাকলে bKash মেসেজের স্ক্রিনশটসহ এই ইমেইলের রিপ্লাই দিন। পুরো টাকা ফেরত দেওয়া হবে।']],
    },
    team_payment_not_found: {
      en: [`We could not find the payment for ${team}`, [
        `We looked for the transaction ID sent for ${team} (${cat}) and could not find the payment.`,
        over ? 'The time to pay has also passed, so the ID can no longer be sent in the Team tab. Reply to this email with a screenshot of the bKash message.'
          : `Check the ID in the bKash message and send it again in the Team tab${last ? ` by ${last} (Bangladesh time)` : ''}. A wrong letter or number is the usual reason.`,
        over ? 'Do not pay a second time.' : 'Do not pay a second time. If the ID is right, reply to this email with a screenshot of the bKash message.']],
      bn: [`${team}: পেমেন্ট খুঁজে পাওয়া যায়নি`, [
        `${team} (${cat}) দলের ট্রানজেকশন আইডি দিয়ে কোনো পেমেন্ট খুঁজে পাওয়া যায়নি।`,
        over ? 'পেমেন্টের সময়ও শেষ, তাই "দল" ট্যাবে আইডি আর পাঠানো যাবে না। bKash মেসেজের স্ক্রিনশটসহ এই ইমেইলের রিপ্লাই দিন।'
          : `bKash মেসেজের সঙ্গে আইডিটা মিলিয়ে "দল" ট্যাবে আবার পাঠান${last ? `, ${last}-এর মধ্যে` : ''}। সাধারণত একটা অক্ষর বা সংখ্যা ভুল হলেই এমন হয়।`,
        over ? 'টাকা আবার পাঠাবেন না।' : 'টাকা আবার পাঠাবেন না। আইডি ঠিক থাকলে bKash মেসেজের স্ক্রিনশটসহ এই ইমেইলের রিপ্লাই দিন।']],
    },
    team_released: {
      en: [`The place for ${team} was released`, [
        `The time to pay for ${team} (${cat}) ran out, so its place was released.`,
        'Already paid? Reply to this email with a screenshot of the bKash message.']],
      bn: [`${team}: জায়গা বাতিল হয়েছে`, [
        `সময়মতো পেমেন্ট না হওয়ায় ${cat} বিভাগে ${team} দলের জায়গা বাতিল হয়েছে।`,
        'টাকা আগেই পাঠানো হয়ে থাকলে bKash মেসেজের স্ক্রিনশটসহ এই ইমেইলের রিপ্লাই দিন।']],
    },
    // 044: the lists locked and an ID was still missing
    team_ids_off: {
      en: [`${team}: ${n === 1 ? '1 player' : `${n} players`} without an ID cannot play`, [
        `The team lists for ${cup || 'the tournament'} are locked. ${n === 1 ? '1 player' : `${n} players`} in ${team} (${cat}) had no ID with us, so ${n === 1 ? 'that player is' : 'they are'} off the list and cannot play.`,
        'The rest of the team keeps its place. The Team tab shows the list as it stands now.',
        'Is this a mistake? Reply to this email today.']],
      bn: [`${team}: আইডি না থাকায় ${bnDate(n)} জন খেলতে পারবেন না`, [
        `${cup || 'টুর্নামেন্ট'}-এর দলের তালিকা লক হয়েছে। ${team} (${cat}) দলের ${bnDate(n)} জনের আইডি জমা ছিল না, তাই তালিকা থেকে বাদ, খেলতে পারবেন না।`,
        'দলের বাকিরা খেলবেন, জায়গাও আগের মতোই আছে। এখনকার তালিকা দেখা যাবে "দল" ট্যাবে।',
        'কোথাও ভুল মনে হলে আজই এই ইমেইলের রিপ্লাই দিন।']],
    },
    team_lost_ids: {
      en: [`${team} lost its place: IDs were missing`, [
        `The team lists are locked, and ${team} (${cat}) has too few players with an ID, so the team cannot play. Its place goes to the next team.`,
        'Half of the entry fee is sent back by bKash to the number it was paid from. If a fake ID was used, nothing is refunded.',
        'Is this a mistake? Reply to this email today.']],
      bn: [`${team}: আইডি না থাকায় জায়গা বাতিল`, [
        `দলের তালিকা লক হয়েছে। ${team} (${cat}) দলে আইডিসহ খেলোয়াড় যথেষ্ট নেই, তাই দলটা খেলতে পারবে না। জায়গা পাবে পরের দল।`,
        'এন্ট্রি ফি-র অর্ধেক টাকা bKash-এ ফেরত যাবে, যে নম্বর থেকে এসেছিল সেখানেই। নকল আইডি দেওয়া হয়ে থাকলে কোনো টাকা ফেরত নেই।',
        'কোথাও ভুল মনে হলে আজই এই ইমেইলের রিপ্লাই দিন।']],
    },
    // 045
    team_no_place: {
      en: [`No place opened for ${team} this time`, [
        `${team} (${cat}) was on the waitlist for ${cup || 'the tournament'}. The team lists are locked now, and no place opened.`,
        'There is nothing to pay. Every player keeps the checked ID and photo, so the next season starts much faster.',
        'Already sent money? Reply to this email with a screenshot of the bKash message, and all of it is sent back.']],
      bn: [`${team}: এবার আর জায়গা খালি হয়নি`, [
        `${cup || 'টুর্নামেন্ট'}-এর অপেক্ষমাণ তালিকায় ছিল ${team} (${cat})। দলের তালিকা এখন লক, আর কোনো জায়গা খালি হয়নি।`,
        'টাকা দিতে হবে না। যাচাই হয়ে যাওয়া আইডি আর ছবি থেকে যাচ্ছে, তাই পরের আসরে কাজ অনেক কম।',
        'টাকা আগেই পাঠানো হয়ে থাকলে bKash মেসেজের স্ক্রিনশটসহ এই ইমেইলের রিপ্লাই দিন। পুরো টাকা ফেরত দেওয়া হবে।']],
    },
    team_new_captain: {
      en: [`${d.captain || 'Another player'} now leads ${team}`, [
        `The captain of ${team} (${cat}) had no ID with us when the team lists locked, so the captain cannot play. ${d.captain || 'Another player'} is the captain now.`,
        'The team keeps its place. The Team tab shows the list, the coach and everything else for match day. Please tell the whole team.',
        'Is this a mistake? Reply to this email today.']],
      bn: [`${team}: নতুন অধিনায়ক ${d.captain || ''}`.trim(), [
        `দলের তালিকা লক হওয়ার সময় ${team} (${cat}) দলের অধিনায়কের আইডি জমা ছিল না, তাই আগের অধিনায়ক খেলতে পারবেন না। ${d.captain ? `এখন অধিনায়ক ${d.captain}।` : 'দলে এখন নতুন অধিনায়ক।'}`,
        'দলের জায়গা আগের মতোই আছে। তালিকা, কোচ আর ম্যাচের দিনের সব তথ্য আছে "দল" ট্যাবে। দলের সবাইকে জানিয়ে দিন।',
        'কোথাও ভুল মনে হলে আজই এই ইমেইলের রিপ্লাই দিন।']],
    },
    team_finish: {
      en: [`3 days left: finish ${team}`, [
        `${team} (${cat}) cannot pay yet, and the deadline is ${until} (Bangladesh time).`,
        n ? `${n === 1 ? '1 player still has' : `${n} players still have`} something to do. Each of them got an email today that says what.` : `The team needs at least ${d.min} accepted players.`,
        'The Team tab shows who is missing what. We check every ID by hand, which takes time, so everything should be sent today.',
        'The place goes to the first teams that finish everything and pay.']],
      bn: [`আর ৩ দিন: ${team}-এর কাজ বাকি`, [
        `${team} (${cat}) দলের পেমেন্ট এখনো করা যাচ্ছে না। শেষ সময় ${until}।`,
        n ? `${bnDate(n)} জন খেলোয়াড়ের কিছু কাজ বাকি। কী বাকি, তা জানিয়ে আজ তাঁদের কাছেও ইমেইল গেছে।` : `দলে অন্তত ${bnDate(d.min)} জন অনুমোদন পাওয়া খেলোয়াড় লাগবে।`,
        'কার কী বাকি, তা আছে "দল" ট্যাবে। প্রতিটা আইডি আয়োজকেরা নিজেরা দেখেন, তাতে সময় লাগে। তাই সব আজই পাঠানো দরকার।',
        'যে দল আগে সব শেষ করে পেমেন্ট করে, জায়গা পায় সেই দল।']],
    },
    team_invoice: {
      en: [`Invoice: entry fee received for ${team}`, [
        `We received the entry fee for ${team} (${cat}). Keep this email as the invoice.`,
        `Invoice number: OC-${d.invoice}. Amount: ${Number(d.amount || 0).toLocaleString('en-IN')} taka, paid with bKash. Transaction ID: ${d.txid}. Sent on ${deadline(d.paid_on, 'en')} (Bangladesh time).`,
        'Next, the team is confirmed as soon as every player is ready. That comes in a separate email.']],
      bn: [`ইনভয়েস: ${team}-এর এন্ট্রি ফি পাওয়া গেছে`, [
        `${team} (${cat}) দলের এন্ট্রি ফি পাওয়া গেছে। এই ইমেইলটাই ইনভয়েস, রেখে দিন।`,
        `ইনভয়েস নম্বর: OC-${d.invoice}। টাকার পরিমাণ: ${Number(d.amount || 0).toLocaleString('bn-BD')} টাকা, bKash-এ। ট্রানজেকশন আইডি: ${d.txid}। পাঠানোর সময়: ${deadline(d.paid_on, 'bn')}।`,
        'এরপর সব খেলোয়াড় তৈরি হলেই দলের জায়গা নিশ্চিত হবে। তখন আরেকটা ইমেইল যাবে।']],
    },
    team_confirmed: {
      en: [`${team} is confirmed`, [
        `The payment is in and every player is ready: ${team} is confirmed for ${cat}.`,
        '[tournament]',
        'Players can still change in the Team tab until 5 days before the tournament. A new player needs a checked ID and photo first.']],
      bn: [`${team}: দলের জায়গা নিশ্চিত`, [
        `পেমেন্ট পাওয়া গেছে, সব খেলোয়াড়ও তৈরি। ${cat} বিভাগে ${team} দলের জায়গা নিশ্চিত।`,
        '[tournament]',
        'টুর্নামেন্টের ৫ দিন আগে পর্যন্ত "দল" ট্যাবে খেলোয়াড় বদলানো যাবে। নতুন কাউকে নিতে হলে আগে আইডি আর ছবি যাচাই হতে হবে।']],
    },
    team_requests: {
      en: [`${n === 1 ? '1 player is' : `${n} players are`} waiting to join ${team}`, [
        `${n === 1 ? '1 player has' : `${n} players have`} asked to join ${team} (${cat}) and ${n === 1 ? 'is' : 'are'} waiting for an answer.`,
        'The captain accepts or declines each player in the Team tab. Only accepted players count in the squad.']],
      bn: [`${team}: ${bnDate(n)} জন দলে যোগ দিতে চান`, [
        `${team} (${cat}) দলে যোগ দিতে চেয়েছেন ${bnDate(n)} জন। এখনো উত্তর পাননি।`,
        'কাকে দলে নেবেন আর কাকে ফিরিয়ে দেবেন, অধিনায়ক তা "দল" ট্যাবে ঠিক করবেন। স্কোয়াডে ধরা হবে শুধু অনুমোদন পাওয়া খেলোয়াড়দের।']],
    },
    team_not_ready: {
      en: [`${team} is paid but not complete yet`, [
        `The entry fee for ${team} (${cat}) is in, but the team cannot be confirmed yet.`,
        n ? `${n === 1 ? '1 player still has' : `${n} players still have`} something missing, such as a checked ID or an approved photo.` : `The squad needs at least ${d.min} accepted players.`,
        `Team lists lock on ${lock}. Finish it before that day: a player without an ID then cannot play. The Team tab shows what each player is missing.`]],
      bn: [`${team}: পেমেন্ট হয়েছে, দলের কিছু কাজ বাকি`, [
        `${team} (${cat}) দলের এন্ট্রি ফি পাওয়া গেছে, তবে দলের জায়গা এখনো নিশ্চিত হয়নি।`,
        n ? `${bnDate(n)} জন খেলোয়াড় এখনো তৈরি নন। আইডি যাচাই বা ছবির অনুমোদনের মতো কাজ বাকি।` : `স্কোয়াডে অন্তত ${bnDate(d.min)} জন খেলোয়াড় থাকতে হবে, অধিনায়কের অনুমোদনসহ।`,
        `দলের তালিকা লক হবে ${lock}। তার আগেই সব শেষ করুন, আইডি না থাকলে সেই খেলোয়াড় খেলতে পারবেন না। কার কী বাকি, তা আছে "দল" ট্যাবে।`]],
    },
    team_details: {
      en: [`New dates or venue for ${cup || 'the tournament'}`, [
        `The dates or the venue changed. These are the details that count now for ${team} (${cat}):`,
        '[tournament]',
        'Please tell the whole team. The payment deadline and the day the team lists lock can move with the dates: the Team tab shows them.']],
      bn: [`${cup || 'টুর্নামেন্ট'}: নতুন তারিখ বা ভেন্যু`, [
        `তারিখ বা ভেন্যু বদলেছে। ${team} (${cat}) দলের নতুন তারিখ ও ভেন্যু:`,
        '[tournament]',
        'দলের সবাইকে জানিয়ে দিন। তারিখ বদলালে পেমেন্টের শেষ সময় আর দলের তালিকা লক হওয়ার দিনও বদলাতে পারে। "দল" ট্যাবে দেখে নিন।']],
    },
    team_match_day: {
      en: [`${team}: ready for match day`, [
        `The tournament is almost here for ${team} (${cat}).`,
        '[tournament]',
        "Be at the venue at least 30 minutes before the match. Organisers compare each player's face with their checked profile.",
        'The rules, and all teams with their players, are in the Team tab. Please pass this on to the whole team.']],
      bn: [`${team}: সামনে ম্যাচের দিন`, [
        `${team} (${cat}) দলের ম্যাচের দিন চলে এল।`,
        '[tournament]',
        'ম্যাচের অন্তত ৩০ মিনিট আগে ভেন্যুতে পৌঁছাতে হবে। যাচাই হওয়া প্রোফাইলের ছবির সঙ্গে আয়োজকেরা খেলোয়াড়ের চেহারা মিলিয়ে দেখবেন।',
        'নিয়ম আর সব দলের খেলোয়াড় তালিকা আছে "দল" ট্যাবে। দলের সবাইকে জানিয়ে দিন।']],
    },
    team_thanks: {
      en: [`Thank you, ${team}`, [
        `${cup || 'The tournament'} is over. Thank you to every player of ${team} for playing.`,
        `Players can share how it was on the Player stories page: ${SITE}/pages/experiences.html`,
        'Something to tell us, good or bad? Just reply to this email.']],
      bn: [`ধন্যবাদ, ${team}`, [
        `${cup || 'টুর্নামেন্ট'} শেষ। অংশ নেওয়ার জন্য ${team} দলের সব খেলোয়াড়কে ধন্যবাদ।`,
        `টুর্নামেন্টটা কেমন লাগল, লিখে পাঠান "খেলোয়াড়দের গল্প" পেজে: ${SITE}/pages/experiences.html`,
        'ভালো-মন্দ কিছু জানানোর থাকলে এই ইমেইলের রিপ্লাই দিন।']],
    },
  };
  const [title, body] = words[kind][lang];
  return letter({
    langs: [lang], body: { [lang]: body }, tournaments: tournamentsFor(d), title,
    subject: cup && !title.includes(cup) ? `${title} | ${cup}` : title,
    link: [`${SITE}/pages/account.html#team`, lang === 'bn' ? 'দল দেখুন' : 'Open my team'],
  });
}

// why an ID was turned down (040); the same words as idWhy_* in the account
const ID_WHY = {
  "blurry": {
    "en": "The photo is blurry or too dark to read.",
    "bn": "ছবি ঝাপসা বা অন্ধকার, লেখা পড়া যাচ্ছে না।"
  },
  "cut_off": {
    "en": "Part of the ID is cut off. All four corners must show.",
    "bn": "আইডির কিছু অংশ কাটা পড়েছে। চার কোনাই দেখা যেতে হবে।"
  },
  "differs": {
    "en": "The name, date of birth or gender in the profile is not the same as on the ID.",
    "bn": "প্রোফাইলের নাম, জন্মতারিখ বা জেন্ডার আইডির সঙ্গে মেলে না।"
  },
  "no_dob": {
    "en": "The ID does not show a date of birth. Send another ID that does.",
    "bn": "এই আইডিতে জন্মতারিখ নেই। জন্মতারিখ আছে এমন আইডি পাঠান।"
  },
  "wrong_type": {
    "en": "This kind of document is not accepted. Send a national ID card, passport, student ID card or birth certificate.",
    "bn": "এ ধরনের কাগজ নেওয়া হয় না। জাতীয় পরিচয়পত্র, পাসপোর্ট, স্টুডেন্ট আইডি কার্ড বা জন্ম নিবন্ধন সনদ পাঠান।"
  }
};
function sendAgain(what, d, lang) {
  const name = firstName(d), id = what === 'id';
  const en = [
    `${name ? `Hi ${name}. ` : ''}${id ? 'The photo of your ID could not be accepted, so your ID is not checked yet.' : 'Your profile photo could not be accepted, so it was removed.'}`,
    id && ID_WHY[d.why] ? `Reason: ${ID_WHY[d.why].en} Then send it again in the Profile tab.`
      : id ? 'Usually the photo is blurry or cut off, or the name or date of birth does not match the profile. Check both, then send a clear photo in the Profile tab.'
      : 'Please add a new one in the Profile tab: only you, the face clear and from the front, no sunglasses.',
    id ? 'The photo you sent before is not kept.' : 'A player needs an approved photo before the team can be confirmed.',
  ];
  const bn = [
    `${name ? `${name}, ` : ''}${id ? 'আইডির ছবিটা নেওয়া যায়নি, তাই আইডি যাচাই এখনো বাকি।' : 'প্রোফাইল ছবিটা অনুমোদন পায়নি, তাই সরিয়ে দেওয়া হয়েছে।'}`,
    id && ID_WHY[d.why] ? `কারণ: ${ID_WHY[d.why].bn} ঠিক করে "প্রোফাইল" ট্যাব থেকে আবার পাঠান।`
      : id ? 'ছবি ঝাপসা হলে বা কোনো অংশ কাটা পড়লে সাধারণত এমন হয়। নাম বা জন্মতারিখ প্রোফাইলের সঙ্গে না মিললেও হয়। দুটোই দেখে নিয়ে "প্রোফাইল" ট্যাবে পরিষ্কার একটা ছবি পাঠান।'
      : '"প্রোফাইল" ট্যাবে নতুন একটা ছবি দিন। ছবিতে আর কেউ থাকবে না, সামনে থেকে মুখ পরিষ্কার দেখা যাবে, চোখে সানগ্লাস থাকবে না।',
    id ? 'আগের ছবিটা রেখে দেওয়া হয়নি।' : 'সব খেলোয়াড়ের ছবি অনুমোদন পেলে তবেই দলের জায়গা নিশ্চিত হয়।',
  ];
  const title = lang === 'bn' ? (id ? 'আইডির ছবি আবার পাঠাতে হবে' : 'নতুন প্রোফাইল ছবি লাগবে') : (id ? 'Please send your ID photo again' : 'Please add a new profile photo');
  return letter({
    langs: [lang], body: { [lang]: lang === 'bn' ? bn : en }, title, subject: `${title} | Obsidian Cup`,
    link: [`${SITE}/pages/account.html#profile`, lang === 'bn' ? 'প্রোফাইল খুলুন' : 'Open my profile'],
  });
}

// To the organisers: how many, never who.
function organiserWaiting(d) {
  const row = (n, one, many) => (Number(n) > 0 ? `${n} ${Number(n) === 1 ? one : many}` : '');
  const list = [
    row(d.payments, 'payment to look up in bKash', 'payments to look up in bKash'),
    row(d.ids, 'ID to check', 'IDs to check'),
    row(d.photos, 'new photo to approve', 'new photos to approve'),
    row(d.claims, 'past season or award to confirm', 'past seasons or awards to confirm'),
    row(d.finish, 'tournament that is over: set it to Finished in Tournaments', 'tournaments that are over: set them to Finished in Tournaments'),
  ].filter(Boolean);
  const title = Number(d.payments) > 0 ? `Waiting for you: ${list[0]}` : 'Waiting for you on the organiser page';
  return letter({ langs: ['en'], title, subject: title, body: { en: [...list, 'This email comes only when something is waiting.'] }, link: [`${SITE}/pages/admin.html`, 'Open the organiser page'] });
}

// To one player: the one thing that keeps the team from paying (045).
const FINISH = {
  guardian_required: ['Tick that your parent or guardian agrees, and add their email. You are under 18, so the ID can only be sent after that.', 'মা-বাবা বা অভিভাবকের সম্মতি নিয়ে টিক দিন, অভিভাবকের ইমেইলও লিখুন। বয়স ১৮-র কম, তাই এর পরেই আইডি পাঠানো যাবে।'],
  level_missing: ['Choose your playing level.', 'খেলার লেভেল বেছে নিন।'],
  id_not_checked: ['Send a clear photo of your ID.', 'আইডির পরিষ্কার একটা ছবি পাঠান।'],
  photo_not_approved: ['Add a profile photo: only you, the face clear and from the front, no sunglasses.', 'প্রোফাইল ছবি দিন। ছবিতে আর কেউ থাকবে না, সামনে থেকে মুখ পরিষ্কার দেখা যাবে, চোখে সানগ্লাস থাকবে না।'],
};
function playerFinish(d, lang) {
  const name = firstName(d), team = String(d.team || '').trim(), until = deadline(d.until, lang), todo = FINISH[d.why] || ['Finish your profile.', 'প্রোফাইলের কাজ শেষ করুন।'];
  const en = [
    `${name ? `Hi ${name}. ` : ''}${team} is waiting for you. The team can pay for its place only when every player is ready, and the deadline is ${until} (Bangladesh time).`,
    `Next step, in the Profile tab: ${todo[0].charAt(0).toLowerCase()}${todo[0].slice(1)}`,
    'It takes a few minutes. Please do it today: we check every ID by hand, and that takes time.',
  ];
  const bn = [
    `${name ? `${name}, ` : ''}${team} দলের একটা কাজ আটকে আছে। সব খেলোয়াড় তৈরি হলে তবেই দলের পেমেন্ট করা যাবে, আর শেষ সময় ${until}।`,
    `এখন যা করতে হবে, "প্রোফাইল" ট্যাবে: ${todo[1]}`,
    'কয়েক মিনিটের কাজ। আজই শেষ করুন, কারণ প্রতিটা আইডি আয়োজকেরা নিজেরা দেখেন, তাতে সময় লাগে।',
  ];
  const title = lang === 'bn' ? `${team} দলের জন্য একটা কাজ বাকি` : `${team} is waiting for you`;
  return letter({
    langs: [lang], body: { [lang]: lang === 'bn' ? bn : en }, title, subject: d.event_name ? `${title} | ${d.event_name}` : title,
    link: [`${SITE}/pages/account.html#profile`, lang === 'bn' ? 'প্রোফাইল খুলুন' : 'Open my profile'],
  });
}

function idSeen(d, lang) {
  const name = firstName(d);
  const en = [
    `${name ? `Hi ${name}. ` : ''}Obsidian Cup has already seen your ID, so there is no need to send a photo of it.`,
    'Please carry the ID with you on match day, just in case.',
    d.parent ? 'One step is left: because you are under 18, open the Profile tab, tick that your parent or guardian agrees, and add their email. After that you are verified.'
      : 'You are now verified. Your name, date of birth and gender are locked, as on the ID. If one of them is wrong, reply to this email.',
    d.photo ? 'Please also add a profile photo in the Profile tab. Every player in a team needs one.' : '',
  ];
  const bn = [
    `${name ? `${name}, ` : ''}আয়োজকেরা আইডি আগেই দেখেছেন, তাই আইডির ছবি পাঠাতে হবে না।`,
    'তবু ম্যাচের দিন আইডিটা সঙ্গে রাখুন, লাগতে পারে।',
    d.parent ? 'বয়স ১৮-র কম, তাই আর একটা কাজ বাকি। মা-বাবা বা অভিভাবকের সম্মতি নিয়ে "প্রোফাইল" ট্যাবে টিক দিন, অভিভাবকের ইমেইলও লিখুন। তাহলেই যাচাই শেষ।'
      : 'যাচাই শেষ। নাম, জন্মতারিখ আর জেন্ডার এখন লক করা, আইডিতে যেমন আছে তেমনই। কোথাও ভুল থাকলে এই ইমেইলের রিপ্লাই দিন।',
    d.photo ? '"প্রোফাইল" ট্যাবে একটা প্রোফাইল ছবিও দিন। দলের প্রত্যেক খেলোয়াড়ের ছবি লাগে।' : '',
  ];
  const title = lang === 'bn' ? 'আইডির ছবি পাঠাতে হবে না' : 'No need to send your ID';
  return letter({
    langs: [lang], body: { [lang]: (lang === 'bn' ? bn : en).filter(Boolean) }, title, subject: `${title} | Obsidian Cup`,
    link: [`${SITE}/pages/account.html#profile`, lang === 'bn' ? 'অ্যাকাউন্ট খুলুন' : 'Open my account'],
  });
}

function parentNotice(d, bnFirst) {
  const name = String(d.name || '').trim();
  const body = {
    en: [
      `${name || 'Your child'} is taking part in Obsidian Cup and told us that you, their parent or guardian, agree.`,
      '[tournament]',
      'Obsidian Cup organises volleyball and futsal tournaments in Dhaka. Taking part means they can send a photo of their ID, so we can check their age, and play in our tournaments. We take photos and videos at our events.',
      `If you agree, there is nothing to do. If you do not agree, or this is not your child, reply to this email or write to ${MAIL} and we will take them off.`,
    ],
    bn: [
      `${name || 'পরিবারের একজন খেলোয়াড়'} Obsidian Cup-এ অংশ নিতে চায়। খেলোয়াড় জানিয়েছে, এতে অভিভাবকের সম্মতি আছে।`,
      '[tournament]',
      'Obsidian Cup ঢাকায় ভলিবল ও ফুটসাল টুর্নামেন্ট আয়োজন করে। অংশ নিতে হলে বয়স যাচাইয়ের জন্য আইডির ছবি পাঠাতে হয়, এরপর টুর্নামেন্টে খেলা যায়। টুর্নামেন্টে ছবি ও ভিডিও তোলা হয়।',
      `সম্মতি থাকলে কিছু করতে হবে না। সম্মতি না থাকলে, কিংবা খেলোয়াড়কে না চিনলে, এই ইমেইলের রিপ্লাই দিন, নয়তো ${MAIL} ঠিকানায় লিখুন। তখন খেলোয়াড়ের নাম বাদ দেওয়া হবে।`,
    ],
  };
  return letter({
    langs: bnFirst ? ['bn', 'en'] : ['en', 'bn'], body, tournaments: tournamentsFor(d),
    subject: bnFirst ? `Obsidian Cup-এ খেলছে ${name || 'পরিবারের একজন'}` : `${name || 'Your child'} is taking part in Obsidian Cup`,
    title: bnFirst ? 'অভিভাবকের জন্য' : 'For a parent or guardian',
    link: [`${SITE}/pages/legal.html?doc=privacy`, bnFirst ? 'প্রাইভেসি নোটিশ দেখুন' : 'Read our Privacy Notice'],
  });
}

export function render(template, lang, data) {
  const t = TEMPLATES[template];
  if (!t) throw new Error(`unknown_template:${template}`);
  return (t[lang] || t.en)(data || {});
}
