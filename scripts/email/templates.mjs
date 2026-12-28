// Emails sent from the queue, in English and Bangla (lang 'bn', chosen by the
// player under Profile > Preferences). Bangla follows docs/translation/BANGLA-VOICE.md:
// spoken Bangla, no pronouns, Bangla digits, names and codes in English letters.
const SITE = 'https://obsidiancup.vercel.app';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function frame(title, bodyHtml, lang = 'en') {
  const bn = lang === 'bn';
  return `<!doctype html><html lang="${bn ? 'bn' : 'en'}"><body style="margin:0;background:#f4f2ee;">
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
    <div style="padding:18px 28px;border-top:1px solid #eee;font-size:12px;line-height:1.6;color:#777;">
      Obsidian Cup, ${bn ? 'বাংলাদেশ' : 'Bangladesh'}. <a href="https://www.instagram.com/obsidian.volleyball/" style="color:#777;">@obsidian.volleyball</a> · <a href="https://www.instagram.com/obsidian.futsal/" style="color:#777;">@obsidian.futsal</a><br />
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
const heading = (t, lang) => (t.own || t.list.length === 1 ? WORDS[lang].one : WORDS[lang].many);
function tournamentHtml(t, lang) {
  if (!t.list.length) return '';
  return `<div style="margin:0 0 20px;padding:18px 20px;background:#eef5f6;border-left:4px solid #0b1012;border-radius:6px;">
<p style="margin:0 0 4px;font-size:13px;color:#4a5a5e;">${esc(heading(t, lang))}</p>
${t.list.map((e, i) => `<p style="margin:${i ? '18px' : '0'} 0 8px;font-size:18px;line-height:1.4;font-weight:bold;color:#0b1012;">${esc(e.name)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${tournamentRows(e, lang).map(([k, v]) =>
    `<tr><td style="padding:3px 16px 3px 0;font-size:14px;line-height:1.5;color:#4a5a5e;vertical-align:top;white-space:nowrap;">${esc(k)}</td><td style="padding:3px 0;font-size:14px;line-height:1.5;color:#1a1a1a;vertical-align:top;">${esc(v)}</td></tr>`).join('')}</table>`).join('\n')}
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
          p('Obsidian Cup প্লেয়ার অ্যাকাউন্ট তৈরি হয়ে গেছে। নিচের কোডটাই প্লেয়ার কোড। প্রতিটা আসরে এটা একই থাকবে: টিম লিস্টে, চেক-ইনে, সার্টিফিকেটে।')
          + code(d.player_code)
          + p('লগ ইন করা যাবে এই কোড বা ইমেইল দিয়ে। এখনই প্রোফাইলটা শেষ করে রাখলে রেজিস্ট্রেশন খুললেই সব তৈরি থাকবে।')
          + tournamentHtml(tournamentsFor(d), 'bn')
          + button(`${SITE}/pages/account.html`, 'অ্যাকাউন্ট খুলুন'), 'bn'),
        text: `স্বাগতম${name ? ', ' + name : ''}।\n\nObsidian Cup প্লেয়ার কোড: ${d.player_code}। প্রতিটা আসরে এটা একই থাকবে।\nলগ ইন করা যাবে এই কোড বা ইমেইল দিয়ে: ${SITE}/pages/account.html\n`,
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
        + p(`আগের কোড ${esc(d.old_code)} দিয়ে আর লগ ইন করা যাবে না। এই পরিবর্তন নিজে না করে থাকলে এখনই ইমেইল করুন।`)
        + button(`${SITE}/pages/account.html`, 'অ্যাকাউন্ট খুলুন'), 'bn'),
      text: `নতুন প্লেয়ার কোড: ${d.player_code}। আগের কোড ${d.old_code} দিয়ে আর লগ ইন করা যাবে না। পরিবর্তনটা নিজে না করে থাকলে ইমেইল করুন: obsidiancup.official@gmail.com\n`,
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
      subject: 'Obsidian Cup অ্যাকাউন্ট ডিলিট হতে যাচ্ছে',
      html: frame('অ্যাকাউন্ট ডিলিটের অনুরোধ পাওয়া গেছে',
        p(`অনুরোধ অনুযায়ী Obsidian Cup অ্যাকাউন্টটা <strong>${esc(bnDate(d.delete_on))}</strong> তারিখে ডিলিট হবে।`)
        + p('মত বদলালে এর আগে একবার লগ ইন করলেই চলবে। অ্যাকাউন্ট আর সব তথ্য যেমন ছিল তেমনই থাকবে।')
        + button(`${SITE}/pages/account.html`, 'অ্যাকাউন্ট রেখে দিন')
        + p('অনুরোধটা নিজে না করে থাকলে এখনই লগ ইন করে পাসওয়ার্ড বদলে ফেলুন, তারপর ইমেইল করুন।'), 'bn'),
      text: `অনুরোধ অনুযায়ী Obsidian Cup অ্যাকাউন্টটা ${bnDate(d.delete_on)} তারিখে ডিলিট হবে।\nরেখে দিতে চাইলে এর আগে লগ ইন করুন: ${SITE}/pages/account.html\nঅনুরোধটা নিজে না করে থাকলে লগ ইন করে পাসওয়ার্ড বদলে ইমেইল করুন: obsidiancup.official@gmail.com\n`,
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
        subject: 'Obsidian Cup অ্যাকাউন্ট থাকছে',
        html: frame(name ? `ফিরে আসায় স্বাগতম, ${name}` : 'ফিরে আসায় স্বাগতম',
          p('লগ ইন করা হয়েছে, তাই অ্যাকাউন্ট ডিলিট হবে না। সবকিছু আগের মতোই আছে।')
          + p('লগ ইনটা নিজে না করে থাকলে এখনই পাসওয়ার্ড বদলে ইমেইল করুন।'), 'bn'),
        text: 'লগ ইন করা হয়েছে, তাই Obsidian Cup অ্যাকাউন্ট ডিলিট হবে না। লগ ইনটা নিজে না করে থাকলে পাসওয়ার্ড বদলে ইমেইল করুন: obsidiancup.official@gmail.com\n',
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
        subject: 'Obsidian Cup অ্যাকাউন্ট ডিলিট করা হয়েছে',
        html: frame(name ? `আবার দেখা হবে, ${name}` : 'আবার দেখা হবে',
          p('Obsidian Cup অ্যাকাউন্ট ডিলিট করা হয়েছে, সাথে প্রোফাইল, ছবি আর যোগাযোগের তথ্যও। প্লেয়ার কোডটা অবসরে গেছে, আর কাউকে দেওয়া হবে না।')
          + p('টুর্নামেন্টের ইতিহাস হিসেবে আগের রেজাল্ট আর টিম লিস্ট থেকে যাবে, সাথে সম্মতির রেকর্ডও, প্রাইভেসি নোটিশে যেমন বলা আছে।')
          + p('যেকোনো সময় ফিরে আসা যাবে: শুধু নতুন একটা অ্যাকাউন্ট খুললেই হবে।'), 'bn'),
        text: 'Obsidian Cup অ্যাকাউন্ট ডিলিট করা হয়েছে, সাথে প্রোফাইল, ছবি আর যোগাযোগের তথ্যও। আগের রেজাল্ট, টিম লিস্ট আর সম্মতির রেকর্ড থেকে যাবে, প্রাইভেসি নোটিশে যেমন বলা আছে। যেকোনো সময় নতুন অ্যাকাউন্ট খুলে ফিরে আসা যাবে।\n',
      };
    },
  },
  // To the parent of a player under 18 (032): both languages in one email, the player's language first.
  parent_notice: { en: (d) => parentNotice(d, false), bn: (d) => parentNotice(d, true) },
  // An organiser has already seen the ID: no photo of it to send (038).
  id_seen: { en: (d) => idSeen(d, 'en'), bn: (d) => idSeen(d, 'bn') },
  // To the captain and the vice captain (034).
  ...Object.fromEntries(['team_pay_reminder', 'team_place_offered', 'team_payment_not_found', 'team_released', 'team_confirmed', 'team_invoice']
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
  const words = {
    team_pay_reminder: {
      en: [`Pay the entry fee for ${team} by ${until}`, [
        `The payment deadline for ${team} (${cat}) is ${until} (Bangladesh time). The entry fee has not come in yet.`,
        late ? `From that point, every day of delay adds a late charge of ${taka} taka if the team wishes to play. Payments are accepted until ${last}. After that, no payment is taken and the place is gone.`
          : 'After that, the place is gone.',
        'The amount and the bKash number are in the Team tab. Pay only to the number shown there. The captain then enters the transaction ID.',
        'This email goes to the captain and the vice captain.']],
      bn: [`${team}: এন্ট্রি ফি দেওয়ার শেষ সময় ${until}`, [
        `${team} (${cat}) দলের পেমেন্টের শেষ সময় ${until}। এন্ট্রি ফি এখনো আসেনি।`,
        late ? `খেলতে চাইলে এরপর প্রতিদিন দেরির জন্য ${taka} টাকা করে লেট ফি যোগ হবে। পেমেন্ট নেওয়া হবে ${last} পর্যন্ত। তারপর আর পেমেন্ট নেওয়া হবে না, জায়গাটাও থাকবে না।`
          : 'এরপর জায়গাটা আর থাকবে না।',
        'টাকার পরিমাণ আর bKash নম্বর আছে "দল" ট্যাবে। পেমেন্ট শুধু সেখানে দেওয়া নম্বরেই করুন। এরপর অধিনায়ককে ট্রানজেকশন আইডি দিতে হবে।',
        'ইমেইলটা যাচ্ছে অধিনায়ক আর সহ-অধিনায়ক, দুজনের কাছেই।']],
    },
    team_place_offered: {
      en: [`A place is free for ${team}`, [
        `Good news: a place has opened in ${cat}, and ${team} is next on the waitlist.`,
        until ? `Pay the entry fee by ${until} (Bangladesh time) to take it. After that, the place goes to the next team.` : 'Pay the entry fee within 24 hours to take it. After that, the place goes to the next team.',
        'The amount and the bKash number are in the Team tab of your account. Pay only to the number shown there.']],
      bn: [`${team}: জায়গা খালি হয়েছে`, [
        `সুখবর: ${cat} বিভাগে একটা জায়গা খালি হয়েছে, আর অপেক্ষমাণ তালিকায় এবার ${team}-এর পালা।`,
        until ? `জায়গাটা নিতে এন্ট্রি ফি পেমেন্ট করতে হবে ${until}-এর মধ্যে। এরপর জায়গা চলে যাবে পরের দলের কাছে।` : 'জায়গাটা নিতে ২৪ ঘণ্টার মধ্যে এন্ট্রি ফি পেমেন্ট করতে হবে। এরপর জায়গা চলে যাবে পরের দলের কাছে।',
        'টাকার পরিমাণ আর bKash নম্বর আছে অ্যাকাউন্টের "দল" ট্যাবে। পেমেন্ট শুধু সেখানে দেওয়া নম্বরেই করুন।']],
    },
    team_payment_not_found: {
      en: [`We could not find the payment for ${team}`, [
        `We looked for the transaction ID sent for ${team} (${cat}) and could not find the payment.`,
        over ? 'The time to pay has also passed, so the ID can no longer be sent in the Team tab. Reply to this email with a screenshot of the bKash message.'
          : `Check the ID in the bKash message and send it again in the Team tab${last ? ` by ${last} (Bangladesh time)` : ''}. A wrong letter or number is the usual reason.`,
        over ? 'Do not pay a second time.' : 'Do not pay a second time. If the ID is right, reply to this email with a screenshot of the bKash message.']],
      bn: [`${team}: পেমেন্ট খুঁজে পাওয়া যায়নি`, [
        `${team} (${cat}) দলের জন্য পাঠানো ট্রানজেকশন আইডি দিয়ে পেমেন্টটা খুঁজে পাওয়া যায়নি।`,
        over ? 'পেমেন্টের সময়ও শেষ, তাই "দল" ট্যাবে আইডি আর পাঠানো যাবে না। bKash মেসেজের স্ক্রিনশটসহ এই ইমেইলের রিপ্লাই দিন।'
          : `bKash মেসেজের সঙ্গে আইডিটা মিলিয়ে "দল" ট্যাবে আবার পাঠান${last ? `, ${last}-এর মধ্যে` : ''}। সাধারণত একটা অক্ষর বা সংখ্যা ভুল হলেই এমন হয়।`,
        over ? 'দ্বিতীয়বার টাকা পাঠানোর দরকার নেই।' : 'দ্বিতীয়বার টাকা পাঠানোর দরকার নেই। আইডি ঠিক থাকলে bKash মেসেজের স্ক্রিনশটসহ এই ইমেইলের রিপ্লাই দিন।']],
    },
    team_released: {
      en: [`The place for ${team} was released`, [
        `The time to pay for ${team} (${cat}) ran out, so its place was released.`,
        'Already paid? Reply to this email with a screenshot of the bKash message.']],
      bn: [`${team}: জায়গা ছেড়ে দেওয়া হয়েছে`, [
        `পেমেন্টের সময় শেষ, তাই ${cat} বিভাগে ${team}-এর জায়গা ছেড়ে দেওয়া হয়েছে।`,
        'পেমেন্ট আগেই করা থাকলে bKash মেসেজের স্ক্রিনশটসহ এই ইমেইলের রিপ্লাই দিন।']],
    },
    team_invoice: {
      en: [`Invoice: entry fee received for ${team}`, [
        `We received the entry fee for ${team} (${cat}). Keep this email as the invoice.`,
        `Invoice number: OC-${d.invoice}. Amount: ${Number(d.amount || 0).toLocaleString('en-IN')} taka, paid with bKash. Transaction ID: ${d.txid}. Sent on ${deadline(d.paid_on, 'en')} (Bangladesh time).`,
        'Next, the team is confirmed as soon as every player is ready. That comes in a separate email.']],
      bn: [`ইনভয়েস: ${team}-এর এন্ট্রি ফি পাওয়া গেছে`, [
        `${team} (${cat}) দলের এন্ট্রি ফি পাওয়া গেছে। ইনভয়েস হিসেবে ইমেইলটা রেখে দিন।`,
        `ইনভয়েস নম্বর: OC-${d.invoice}। টাকার পরিমাণ: ${Number(d.amount || 0).toLocaleString('bn-BD')} টাকা, bKash-এ। ট্রানজেকশন আইডি: ${d.txid}। পাঠানোর সময়: ${deadline(d.paid_on, 'bn')}।`,
        'এরপর সব খেলোয়াড় তৈরি হলেই দল নিশ্চিত হবে। সেটা জানিয়ে আলাদা ইমেইল যাবে।']],
    },
    team_confirmed: {
      en: [`${team} is confirmed`, [
        `The payment is in and every player is ready: ${team} is confirmed for ${cat}.`,
        '[tournament]',
        'Players can still change in the Team tab until 5 days before the tournament. A new player needs a checked ID and photo first.']],
      bn: [`${team}: দল নিশ্চিত`, [
        `পেমেন্ট পাওয়া গেছে, সব খেলোয়াড়ও তৈরি। ${cat} বিভাগে ${team} এখন নিশ্চিত।`,
        '[tournament]',
        'টুর্নামেন্টের ৫ দিন আগে পর্যন্ত "দল" ট্যাবে খেলোয়াড় বদলানো যাবে। নতুন খেলোয়াড়ের আইডি আর ছবি আগে যাচাই হওয়া চাই।']],
    },
  };
  const [title, body] = words[kind][lang];
  return letter({
    langs: [lang], body: { [lang]: body }, tournaments: tournamentsFor(d), title,
    subject: cup ? `${title} | ${cup}` : title,
    link: [`${SITE}/pages/account.html#team`, lang === 'bn' ? 'দল দেখুন' : 'Open my team'],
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
    `${name ? `${name}, ` : ''}আইডিটা Obsidian Cup আগেই দেখেছে, তাই ছবি পাঠানোর দরকার নেই।`,
    'ম্যাচের দিন আইডিটা সঙ্গে রাখুন, লাগতে পারে।',
    d.parent ? 'একটা ধাপ বাকি: বয়স ১৮-র কম হওয়ায় "প্রোফাইল" ট্যাবে মা-বাবা বা অভিভাবকের সম্মতির ঘরে টিক দিয়ে তাঁর ইমেইলটা লিখুন। এরপরই যাচাই সম্পন্ন হবে।'
      : 'যাচাই এখন সম্পন্ন। নাম, জন্মতারিখ আর জেন্ডার আইডির মতোই লক করা হয়েছে। কোনোটা ভুল থাকলে এই ইমেইলের রিপ্লাই দিন।',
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
      `Obsidian Cup-এ অংশ নিচ্ছে ${name || 'পরিবারের একজন খেলোয়াড়'}। অভিভাবক এতে রাজি আছেন বলে জানিয়েছে।`,
      '[tournament]',
      'ঢাকায় ভলিবল ও ফুটসাল টুর্নামেন্ট আয়োজন করে Obsidian Cup। অংশ নেওয়া মানে, বয়স যাচাইয়ের জন্য আইডির ছবি পাঠানো যাবে আর টুর্নামেন্টে খেলা যাবে। ইভেন্টে ছবি ও ভিডিও তোলা হয়।',
      `রাজি থাকলে কিছুই করতে হবে না। রাজি না থাকলে, বা খেলোয়াড় অচেনা হলে, এই ইমেইলের রিপ্লাই দিন অথবা ${MAIL} ঠিকানায় লিখুন। তাহলে নাম বাদ দেওয়া হবে।`,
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
