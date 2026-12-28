// Page script for pages/legal.html (no inline scripts: the site's security policy blocks them).
// Shows one legal document: legal.html?doc=terms (privacy, media, payment).
// Documents that matter for having an account, and the payment policy: a captain must be able to
// read the refund rules before paying. Other tournament documents (participation, guardian, captain_code, captain_declaration)
// are shown inside team registration when that is built, to the people they apply to.
(function () {
  const DOCS = ['terms', 'privacy', 'media', 'payment'];
  const MORE = ['participation', 'captain_declaration'];   // opened from the tick box in the Team tab, not listed as tabs
  const VERSIONS = OC_LEGAL;
  // Bangla documents that exist, by version (legal/bn/). English is the one players agree to.
  const BN = { privacy: '1.5' };
  const AVAILABLE = { en: DOCS, bn: DOCS.filter(d => BN[d] === VERSIONS[d]) };
  // Short names for the document switcher (the full title comes from the document itself).
  const SHORT = {
    terms: ['Terms of use', 'ব্যবহারের শর্তাবলি'], privacy: ['Privacy', 'গোপনীয়তা'], media: ['Media consent', 'ছবি ও ভিডিওতে সম্মতি'],
    payment: ['Payment and refunds', 'পেমেন্ট ও টাকা ফেরত'],
  };
  // Full titles shown before the document arrives, so the heading does not grow and push the page.
  // The document's own first line still wins (shape below), so keep these in step with legal/en/.
  const TITLES = { terms: 'Obsidian Cup Account Terms of Use', privacy: 'Obsidian Cup Privacy Notice', media: 'Obsidian Cup Media Consent',
    payment: 'Obsidian Cup Payment, Refund and Event Change Policy',
    participation: 'Obsidian Cup Event Participation Agreement', captain_declaration: 'Captain Declaration' };
  const $ = id => document.getElementById(id);
  const slug = (s, i) => 'sec-' + (i + 1) + '-' + s.toLowerCase().replace(/[^a-z0-9ঀ-৿]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

  async function render() {
    ocApplyText();
    const asked = new URLSearchParams(location.search).get('doc');
    const doc = DOCS.concat(MORE).includes(asked) ? asked : 'terms';
    const body = $('legalBody');
    const bn = ocLang() === 'bn';
    $('legalDocs').innerHTML = DOCS.map(d =>
      `<a href="legal.html?doc=${d}"${d === doc ? ' aria-current="page"' : ''}>${ocEscape(SHORT[d][bn ? 1 : 0])}</a>`).join('');
    const want = ocLang();
    const lang = AVAILABLE[want].includes(doc) ? want : 'en';
    $('legalNote').innerHTML = want !== lang ? `<p class="acct-msg acct-msg-info">${ocEscape(t('legalNoTranslation'))}</p>` : '';
    body.lang = $('legalTitle').lang = lang;   // screen readers use the right voice when only English exists
    $('legalVersion').textContent = t('legalVersion', { version: VERSIONS[doc] });
    if (!$('legalTitle').textContent) $('legalTitle').textContent = TITLES[doc];
    try {
      const res = await fetch(`/legal/${lang}/${doc}-${VERSIONS[doc]}.md`, { cache: 'no-cache' });
      if (!res.ok) throw Object.assign(new Error('missing'), { status: res.status });
      const md = await res.text();
      if (window.marked) body.replaceChildren(clean(marked.parse(md)));
      else { const pre = document.createElement('pre'); pre.style.whiteSpace = 'pre-wrap'; pre.textContent = md; body.replaceChildren(pre); }
      shape(body);
    } catch (e) {
      // no internet or the site is not answering: say that, the document is still there
      body.innerHTML = ocIsDown(e) ? `<p class="acct-msg acct-msg-error">${ocEscape(ocErrorMessage(e))}</p>` : '';
      if (!ocIsDown(e)) $('legalTitle').textContent = t('legalNotFound');
      $('legalTocWrap').hidden = true;
    }
  }

  // The documents are our own files, but nothing they contain may ever run:
  // keep plain text formatting only, drop everything else (scripts, frames,
  // forms, event handlers, links that are not ordinary web or email links).
  const KEEP = new Set(['P', 'BR', 'HR', 'STRONG', 'EM', 'B', 'I', 'DEL', 'CODE', 'PRE', 'BLOCKQUOTE', 'UL', 'OL', 'LI',
    'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'A']);
  const DROP_WHOLE = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT', 'FORM', 'SVG', 'MATH', 'LINK', 'META', 'BASE']);
  function clean(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');   // parsed, never run
    const out = document.createDocumentFragment();
    const copy = (from, to) => {
      from.childNodes.forEach(n => {
        if (n.nodeType === 3) { to.appendChild(document.createTextNode(n.nodeValue)); return; }
        if (n.nodeType !== 1) return;
        const tag = n.tagName.toUpperCase();
        if (DROP_WHOLE.has(tag)) return;
        if (tag === 'INPUT') {                                   // "- [ ]" lines: a tick box that only shows, never sends
          if ((n.getAttribute('type') || '').toLowerCase() !== 'checkbox') return;
          const box = document.createElement('input');
          box.type = 'checkbox'; box.disabled = true; box.checked = n.hasAttribute('checked');
          to.appendChild(box); return;
        }
        if (!KEEP.has(tag)) { copy(n, to); return; }            // unknown tag: keep its words only
        const el = document.createElement(tag);
        if (tag === 'A') {
          const href = (n.getAttribute('href') || '').trim();
          if (/^(https:\/\/|mailto:|#|\/(?!\/)|[a-z0-9._-]+\.html)/i.test(href)) el.setAttribute('href', href);
          if (/^https:\/\//i.test(href)) el.setAttribute('rel', 'noopener noreferrer');
        }
        if ((tag === 'TH' || tag === 'TD') && /^(left|right|center)$/.test(n.getAttribute('align') || '')) el.style.textAlign = n.getAttribute('align');
        copy(n, el);
        to.appendChild(el);
      });
    };
    copy(doc.body, out);
    return out;
  }

  // Turn the plain document into a readable page: title on top, bold-only
  // paragraphs into real headings with a contents list, and tables that can
  // be read as stacked cards on a phone.
  function shape(body) {
    const first = body.firstElementChild;
    const strong = first && first.matches('p') && first.children.length === 1 && first.firstElementChild.matches('strong') ? first.firstElementChild : null;
    if (strong) {
      const name = strong.textContent.replace(/\s*—\s*version.*$/i, '');
      $('legalTitle').textContent = name;
      document.title = name.replace(/^Obsidian Cup /, '') + ' | Obsidian Cup';
      first.remove();
    }
    const heads = [];
    body.querySelectorAll('p').forEach(p => {
      const only = p.children.length === 1 && p.firstElementChild.matches('strong') && p.textContent.trim() === p.firstElementChild.textContent.trim();
      if (!only) return;
      const h = document.createElement('h2');
      h.textContent = p.textContent.trim().replace(/:$/, '');
      p.replaceWith(h);
      heads.push(h);
    });
    heads.forEach((h, i) => { h.id = slug(h.textContent, i); });
    // Documents written as one numbered list have no headings: use each item's bold lead-in.
    const items = heads.length >= 3 ? heads.map(h => ({ el: h, label: h.textContent })) :
      Array.from(body.querySelectorAll(':scope > ol > li')).map(li => ({ el: li, lead: li.firstElementChild }))
        .filter(x => x.lead && x.lead.matches('strong'))
        .map(x => ({ el: x.el, label: x.lead.textContent.trim().replace(/[.:]$/, '') }));
    items.forEach((x, i) => { if (!x.el.id) x.el.id = slug(x.label, i); });
    $('legalToc').innerHTML = items.map(x => `<li><a href="#${x.el.id}">${ocEscape(x.label)}</a></li>`).join('');
    $('legalTocWrap').hidden = items.length < 3;
    $('legalLayout').classList.toggle('legal-layout-toc', items.length >= 3);
    // Starts closed (its place is kept while the document loads); open beside the text on wide screens.
    if (!window.matchMedia('(max-width: 960px)').matches) $('legalTocBox').open = true;

    // A tick box inside a document is only a picture of the real choice in the profile.
    body.querySelectorAll('input[type="checkbox"]').forEach(box => {
      box.setAttribute('aria-label', box.parentElement.textContent.trim());
    });

    body.querySelectorAll('table').forEach(tbl => {
      const labels = Array.from(tbl.querySelectorAll('thead th')).map(th => th.textContent.trim());
      tbl.querySelectorAll('tbody tr').forEach(tr => Array.from(tr.children).forEach((td, i) => td.setAttribute('data-label', labels[i] || '')));
      tbl.classList.add('legal-table');
      const wrap = document.createElement('div');
      wrap.className = 'legal-table-wrap';
      tbl.replaceWith(wrap);
      wrap.appendChild(tbl);
    });
  }

  // Start at once (this script is the last one on the page): title, links and notes are in place
  // before the first paint, so nothing jumps when they arrive.
  if (document.readyState === 'loading') render(); else document.addEventListener('DOMContentLoaded', render);
  document.addEventListener('DOMContentLoaded', () => ocStickyFit(document.querySelector('.legal-toc'), 96));
  document.addEventListener('oc:language', render);
})();
