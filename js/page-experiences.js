// Page script for pages/experiences.html (no inline scripts: the site's security policy blocks them).
document.addEventListener('DOMContentLoaded', () => {
  // The three player quotes stay hidden until the organiser confirms they are real.
  const quotes = document.getElementById('playerQuotes');
  if (quotes && SITE_CONFIG.showPlayerQuotes) quotes.hidden = false;

  const form = document.getElementById('expForm');
  if (!form) return;
  const $ = id => document.getElementById(id);
  const textarea = $('expMessage');
  const count = $('charCount');
  const setErr = (id, text) => { const el = $(id + 'Err'); if (el) el.textContent = text || ''; $(id).setAttribute('aria-invalid', text ? 'true' : 'false'); };

  const bn = () => document.documentElement.lang === 'bn';
  const MSG = {
    email: ['Check the email address, for example name@gmail.com.', 'ইমেইল ঠিকানাটা দেখে নিন, যেমন name@gmail.com।'],
    tourney: ['Choose the tournament you were at.', 'কোন টুর্নামেন্টের গল্প, সেটা বেছে নিন।'],
    message: ['Write at least 20 characters so we know what it was like.', 'অন্তত ২০টি অক্ষর লিখুন, যাতে অভিজ্ঞতাটা বোঝা যায়।'],
    done: ['Thanks. Your story reached the organisers.', 'ধন্যবাদ, গল্পটা আয়োজকদের কাছে পৌঁছে গেছে।'],
    mail: to => [`Could not send it from here, so your email app should open with the message ready. If it does not, email it to ${to}.`, `এখান থেকে পাঠানো গেল না, তাই ইমেইল অ্যাপে মেসেজটা তৈরি অবস্থায় খোলার কথা। না খুললে ${to} ঠিকানায় ইমেইল করুন।`],
  };
  const say = m => m[bn() ? 1 : 0];
  const bnDigits = n => String(n).replace(/[0-9]/g, d => '০১২৩৪৫৬৭৮৯'[d]);
  const showCount = () => {
    const len = textarea.value.trim().length;
    count.textContent = document.documentElement.lang === 'bn'
      ? (len < 20 ? `অন্তত ২০টি অক্ষর${len ? `, আর বাকি ${bnDigits(20 - len)}টি` : ''}` : '')
      : (len < 20 ? `At least 20 characters${len ? `, ${20 - len} to go` : ''}` : '');
    return len;
  };
  textarea.addEventListener('input', () => { if (showCount() >= 20) setErr('expMessage', ''); });
  document.addEventListener('oc:site-language', showCount);
  showCount();
  $('expEmail').addEventListener('blur', () => {
    const v = $('expEmail').value.trim();
    setErr('expEmail', v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? say(MSG.email) : '');
  });
  $('expTourney').addEventListener('change', () => setErr('expTourney', ''));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('expName').value.trim();
    const email = $('expEmail').value.trim();
    const tourney = $('expTourney').value;
    const message = textarea.value.trim();
    let ok = true;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setErr('expEmail', say(MSG.email)); ok = false; }
    if (!tourney) { setErr('expTourney', say(MSG.tourney)); ok = false; }
    if (message.length < 20) { setErr('expMessage', say(MSG.message)); ok = false; }
    if (!ok) { form.querySelector('[aria-invalid="true"]').focus(); return; }   // go to the first box to fix
    const btn = form.querySelector('button[type="submit"]');
    const note = (text) => {
      $('expDone').innerHTML = '';
      const p = document.createElement('p');
      p.className = 'g-note';
      p.textContent = text;
      $('expDone').appendChild(p);
    };
    const byEmail = () => {
      const to = SITE_CONFIG.contactEmail;
      const subject = `Player story: ${tourney}`;
      const body = `${message}\n\nName: ${name || 'Not given'}\nEmail: ${email || 'Not given'}\nTournament: ${tourney}`;
      window.location.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      note(say(MSG.mail(to)));
    };
    // Save the story to the database (organisers read it on their page, see
    // supabase/migrations/028_player_stories.sql). If that fails, fall back to email.
    const url = SITE_CONFIG.supabaseUrl, key = SITE_CONFIG.supabasePublishableKey;
    if (!url || !key || !window.fetch) { byEmail(); return; }
    btn.disabled = true;
    const stop = window.AbortController ? new AbortController() : null;   // no answer in 20 seconds: use email
    const slow = setTimeout(() => { if (stop) stop.abort(); }, 20000);
    fetch(`${url}/rest/v1/player_stories`, {
      method: 'POST',
      signal: stop ? stop.signal : undefined,
      headers: { apikey: key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ name: name.slice(0, 120) || null, email: email || null, tournament: tourney, message: message.slice(0, 4000) }),
    }).then(r => {
      if (!r.ok) throw new Error(String(r.status));
      form.reset();
      showCount();
      note(say(MSG.done));
    }).catch(byEmail).finally(() => { clearTimeout(slow); btn.disabled = false; });
  });
});
