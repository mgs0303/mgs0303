(function () {
  const STATUS_COLORS = {
    'Pas lancé': '#8a8f9a',
    'En attente de sortie': '#d2b252',
    'Accès Anticipé': '#47b5ad',
    'Demo': '#4a8fb3',
    'Priorité backlog': '#8fa8ea',
    'Relancé': '#e07fa8',
    'Pause': '#e3a05a',
    'Partie en cours': '#5f9bd8',
    'Endless': '#a58bdc',
    'Dropped': '#d96e6e',
    'Complété': '#5db97f'
  };
  const GROUP_ORDER = ['Pas lancé', 'En attente de sortie', 'Accès Anticipé', 'Demo', 'Relancé', 'Endless', 'Pause', 'Dropped', 'Complété'];
  const COMPLETION_ICONS = { 'Main Story': '🎯', 'Main + Sides': '🧭', '100%': '🎖️', 'Endless': '⏳', 'N/A': '❌' };

  // Mets ton pseudo Twitter / X ici, sans le @ (laisse vide pour cacher le lien)
  const TWITTER = 'raidenpilled';

  const app = document.getElementById('app');
  const searchInput = document.getElementById('search');
  const modal = document.getElementById('modal');
  let games = [];
  let profile = {};
  let avisStatus = 'Tous';
  let avisSize = 'm';
  let avisSort = 'recent';
  let homeStatus = 'Tous';
  let homeSort = 'recent';
  let avisGenre = 'Tous';
  let avisReview = false; // filtre « Avec avis »
  let avisYear = 'Tous';
  let avisExpanded = false;
  let avisMin = 0;
  let avisMax = 10;
  let gotyData = [];
  let objData = [];

  /* ---------- utilitaires ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const BASE = location.pathname.replace(/[^/]*$/, '').replace(/\/$/, '');
  const encPath = (p) => p.split('/').map((seg) => { try { return encodeURIComponent(decodeURIComponent(seg)); } catch (e) { return encodeURIComponent(seg); } }).join('/');
  // Réactions emoji sous les avis écrits. Adresse du service (voir _tools/REACTIONS-GUIDE.md) : vide = désactivé, rien ne s'affiche.
  const REACTIONS_URL = 'https://lll-reactions.lalilulelog.workers.dev';
  const REACTION_EMOJIS = ['👍', '👎', '❤️', '🔥', '😂', '😮', '😢'];
  // Compteur de visites GoatCounter (sans cookies, sans données personnelles). Ton code de compte, par exemple 'lalilulelog' : vide = désactivé.
  // Chaque page vue envoie une petite image de 1 pixel à GoatCounter (aucun script externe).
  const GOATCOUNTER = 'lalilulelog';
  let gcFirst = true;
  function track() {
    if (!GOATCOUNTER) return;
    try {
      const pagePath = (location.hash || '#/').replace(/^#/, '') || '/';
      const first = gcFirst;
      gcFirst = false;
      setTimeout(() => {
        try {
          const enc = encodeURIComponent;
          const ref = first && document.referrer && document.referrer.indexOf(location.origin) !== 0 ? document.referrer : '';
          const q = 'p=' + enc(pagePath) + '&t=' + enc(document.title) + (ref ? '&r=' + enc(ref) : '')
            + '&s=' + [window.screen.width, window.screen.height, window.devicePixelRatio || 1].join(',')
            + '&rnd=' + Math.random().toString(36).slice(2, 7);
          new Image().src = 'https://' + GOATCOUNTER + '.goatcounter.com/count?' + q;
        } catch (e) {}
      }, 500);
    } catch (e) {}
  }
  const path = (s) => {
    if (!s) return '';
    if (/^(https?:)?\/\//.test(s) || /^data:/.test(s)) return s;
    return s.charAt(0) === '/' ? BASE + encPath(s) : encPath(s);
  };
  const color = (status) => STATUS_COLORS[status] || '#8a8f9a';
  const hasNote = (g) => typeof g.note === 'number' && !isNaN(g.note);
  const noteText = (g) => (hasNote(g) ? String(g.note).replace('.', ',') : 'N/A');
  const pct = (g) => {
    if (g.status === 'Complété') return 100;
    const n = Number(g.progress);
    return isNaN(n) ? 0 : Math.max(0, Math.min(100, n));
  };
  const cmpDate = (dir) => (a, b) => {
    const x = a.status === 'Endless' ? '' : a.end_date || '', y = b.status === 'Endless' ? '' : b.end_date || ''; // les Endless n'ont pas de date de fin : toujours à la fin
    if (!x && !y) return a.title.localeCompare(b.title);
    if (!x) return 1;
    if (!y) return -1;
    return dir * x.localeCompare(y) || a.title.localeCompare(b.title);
  };
  const cmpNote = (dir) => (a, b) => {
    if (!hasNote(a) && !hasNote(b)) return a.title.localeCompare(b.title);
    if (!hasNote(a)) return 1;
    if (!hasNote(b)) return -1;
    return dir * (a.note - b.note) || a.title.localeCompare(b.title);
  };
  const SORTS = {
    recent: { label: 'Plus récent', fn: cmpDate(-1) },
    ancien: { label: 'Plus ancien', fn: cmpDate(1) },
    note_desc: { label: 'Meilleure note', fn: cmpNote(-1) },
    note_asc: { label: 'Moins bonne note', fn: cmpNote(1) },
    az: { label: 'A → Z', fn: (a, b) => a.title.localeCompare(b.title) }
  };
  const dd = (kind, which, options, current, cls) => {
    const cur = options.find((o) => o.v === current) || options[0];
    return `<div class="dd${cls ? ' ' + cls : ''}"><button class="fold-toggle" data-fold aria-expanded="false" aria-haspopup="true">${esc(cur.s || cur.l)} <span class="chev" aria-hidden="true"></span></button><div class="fold-list" role="menu">${options.map((o) => `<button class="chip opt${o.v === cur.v ? ' on' : ''}" data-dd="${kind}" data-which="${which}" data-value="${esc(o.v)}">${esc(o.l)}</button>`).join('')}</div></div>`;
  };
  const SIZE_OPTS = [{ v: 's', l: 'Petit', s: 'Taille : Petit' }, { v: 'm', l: 'Moyen', s: 'Taille : Moyen' }, { v: 'l', l: 'Grand', s: 'Taille : Grand' }];
  const sizeSelect = (current) => dd('size', 'avis', SIZE_OPTS, current, 'right sizesel');
  const sortSelect = (which, current) => dd('sort', which, Object.keys(SORTS).map((k) => ({ v: k, l: SORTS[k].label })), current, 'right');
  const backBtn = (href, label, hist) => `<a class="backbtn" href="${href}"${hist ? ' data-back' : ''}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${esc(label)}</span></a>`;
  const keepScroll = (fn) => { const y = window.scrollY; fn(); window.scrollTo({ top: y, left: 0, behavior: 'instant' }); };
  const chip = (filter, value, on) => `<button class="chip${on ? ' on' : ''}" data-filter="${filter}" data-value="${esc(value)}">${esc(value)}</button>`;
  const fold = (label, chipsHtml) => `<div class="fold"><button class="fold-toggle" data-fold aria-expanded="false" aria-haspopup="true">${esc(label)} <span class="chev" aria-hidden="true"></span></button><div class="fold-list" role="menu">${chipsHtml}</div></div>`;
  const byEndDesc = (a, b) => (b.end_date || '').localeCompare(a.end_date || '') || a.title.localeCompare(b.title);
  const byStartDesc = (a, b) => (b.start_date || '').localeCompare(a.start_date || '') || a.title.localeCompare(b.title);
  const fmtDate = (d) => {
    if (!d) return '';
    const dt = new Date(d + 'T00:00:00');
    return isNaN(dt) ? d : dt.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  };
  // tuiles de date : longues sur PC (14 septembre 2026), courtes JJ/MM/AA sur téléphone ; suit la largeur de l'écran
  const dtSpan = (d) => `<span class="dt" data-iso="${esc(d)}">${esc(fmtDate(d))}</span>`;
  const syncDates = (root) => root.querySelectorAll('.dt[data-iso]').forEach((e) => {
    const iso = e.dataset.iso; const dt = new Date(iso + 'T00:00:00');
    e.textContent = window.innerWidth <= 720 && !isNaN(dt) ? dt.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : fmtDate(iso);
  });
  // miniatures dans les listes ; l'image complète reste utilisée sur les fiches
  const img = (src, cls, alt) => {
    if (!src) return '';
    const mini = false;
    const url = mini ? src.replace('assets/images/', 'assets/thumbs/') + '.webp' : src;
    return `<img class="${cls}" src="${esc(path(url))}"${mini ? ` data-full="${esc(path(src))}"` : ''} alt="${esc(alt || '')}" loading="lazy">`;
  };
  // miniature absente : on reprend l'image complète
  document.addEventListener('error', (e) => {
    const im = e.target;
    if (im && im.dataset && im.dataset.full) { const full = im.dataset.full; delete im.dataset.full; im.src = full; }
  }, true);
  const badge = (status) => `<span class="badge" style="--c:${color(status)}">${esc(status || 'Sans statut')}</span>`;
  const progressBar = (g) => `<div class="progress" style="--c:${color(g.status)}"><span class="pct">${pct(g)} %</span><div class="bar"><i style="width:${pct(g)}%"></i></div></div>`;

  /* ---------- cartes ---------- */
  function card(g, withBar) { return pcard(g, withBar ? (g.status === 'Complété' ? 'note' : 'bar') : 'none'); }
  function pcard(g, mode) {
    if (mode === undefined || mode === false) mode = 'bar'; else if (mode === true) mode = 'none';
    const ban = g.banner, cov = g.cover;
    const tags = [...toList(g.genre)].slice(0, 2);
    const pc = pct(g);
    const imgs = ban && cov && ban !== cov ? img(ban, 'pc-img pc-ban', g.title) + img(cov, 'pc-img pc-cov', g.title) : img(ban || cov, 'pc-img', g.title);
    return `<button class="pcard${imgs ? '' : ' noart'}" data-open="${esc(g.slug)}">
      ${imgs}
      <div class="pc-body"><div class="pc-name">${esc(g.title)}</div>
        ${mode === 'note' ? `<div class="pc-row">${tags.length ? `<div class="pc-tags">${tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : '<span></span>'}${hasNote(g) ? `<span class="pc-note">${esc(noteText(g))} / 10</span>` : ''}</div>` : `${tags.length ? `<div class="pc-tags">${tags.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
        ${mode === 'bar' ? `<div class="pc-prog"><span class="pc-n">${pc} %</span><div class="pc-bar"><i style="width:${pc}%"></i></div></div>` : ''}`}</div>
    </button>`;
  }
  // téléphone : jaquette portrait + titre sur UNE ligne dessous (+ progression) — « Jeux du moment » (grille de 2) et « Mes envies » (mur de 3)
  function gcard(g, withBar) {
    const pc = pct(g);
    return `<button class="gcard${(g.cover || g.banner) ? '' : ' noart'}" data-open="${esc(g.slug)}">
      <span class="gc-img">${img(g.cover || g.banner, '', g.title)}</span>
      <span class="gc-title">${esc(g.title)}</span>${withBar ? `<span class="gc-prog"><span class="gc-n">${pc} %</span><span class="gc-bar"><i style="width:${pc}%"></i></span></span>` : ''}</button>`;
  }
  // téléphone : ligne « petite jaquette à gauche + titre + 2 lignes d'infos » (accueil : Derniers complétés, Par statut)
  function prow(g, kind, extra) {
    const genres = toList(g.genre).slice(0, 2), plat = toList(g.platform).slice(0, 2).join(', ');
    // « Derniers complétés » : pas de tags de genre (plateforme seule)
    // Par statut : genres seulement (ni plateforme ni date de sortie)
    const l2 = `${kind === 'done' ? '' : genres.map((t) => `<span class="pr-tag">${esc(t)}</span>`).join('')}${plat && kind !== 'st' ? `<span class="pr-plat">${esc(plat)}</span>` : ''}`;
    let l3 = '', l2x = l2;
    if (kind === 'done') {
      // Derniers complétés : « Plateforme · date de fin » sur une ligne, la note dessous
      const sd = g.end_date ? new Date(g.end_date + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
      l2x = `${plat ? `<span class="pr-plat">${esc(plat)}</span>` : ''}${plat && sd ? '<span class="pr-sep">·</span>' : ''}${sd ? `<span class="pr-date">${esc(sd)}</span>` : ''}`;
      l3 = hasNote(g) ? `<span class="pr-note">${esc(noteText(g))} / 10</span>` : '';
    }
    if (kind === 'done') { /* déjà fait */ } else if (pct(g) > 0) l3 = `<span class="pr-n">${pct(g)} %</span><span class="pr-bar"><i style="width:${pct(g)}%"></i></span>`;
    else l3 = kind === 'st' ? '' : `<span class="pr-date">${g.release_year ? `Sortie ${esc(g.release_year)}` : ''}</span>`;
    return `<button class="prow prow-${kind}${extra ? ' prow-extra' : ''}${(g.cover || g.banner) ? '' : ' noart'}" data-open="${esc(g.slug)}">
      <span class="pr-img">${img(g.cover || g.banner, '', g.title)}</span>
      <span class="pr-txt"><span class="pr-title">${esc(g.title)}</span><span class="pr-l2">${l2x}</span>${l3 ? `<span class="pr-l3">${l3}</span>` : ''}</span></button>`;
  }
  // liste de lignes : 4 visibles, le reste derrière un bouton « Voir plus » (en bas à droite)
  const plistHtml = (list, kind) => `<div class="plist collapsed">${list.map((g, i) => prow(g, kind, i >= 4)).join('')}</div>${list.length > 4 ? '<div class="more-row"><button type="button" class="more-btn" data-more>Voir plus</button></div>' : ''}`;
  // jeux dont le dégradé doit être forcé en bleu (couleur de l'image mal détectée) : ajouter le nom du fichier du jeu (slug)
  // jeux sans aucun dégradé sur leur carte (ex. bannière logo sur fond noir)
  const GRAD_NONE = ['undertale'];
  const GRAD_BLEU = ['baldur-s-gate-3', 'metal-gear-solid-2-sons-of-the-liberty'];
  // Cartes : image + voile sombre peints ensemble sur la carte (une seule passe) pour éviter le liseré clair au bord arrondi
  function bakeCard(card) {
    if (!card.classList || !card.classList.contains('pcard') || card.classList.contains('noart')) return;
    if (!card.closest('#avis-grid, section.wish, .car-wrap') || card.closest('.spanel, .podium')) return;
    const all = Array.from(card.querySelectorAll(':scope > .pc-img'));
    card.classList.remove('baked');
    const vis = all.filter((im) => getComputedStyle(im).display !== 'none');
    if (vis.length !== 1) return;
    const src = vis[0].currentSrc || vis[0].src;
    if (!src) return;
    // Metal Gear : une jaquette portrait dans une carte large est calée en haut pour que le titre passe ; une bannière large reste normale
    const sl = card.dataset.open || ((card.getAttribute('href') || '').match(/#\/jeu\/([^/?]+)/) || [])[1] || '';
    card.classList.toggle('nograd', GRAD_NONE.includes(decodeURIComponent(sl)));
    card.classList.toggle('hig', /^higurashi/.test(decodeURIComponent(sl)));
    card.classList.toggle('fit', /^metal-gear/.test(decodeURIComponent(sl)) && vis[0].naturalHeight > vis[0].naturalWidth);
    card.style.setProperty('--art', 'url("' + src.replace(/"/g, '%22') + '")');
    card.classList.add('baked');
  }
  // filet de sécurité : toute image de carte qui finit de charger déclenche la cuisson de sa carte
  document.addEventListener('load', (e) => {
    const im = e.target;
    if (!im || !im.classList || !im.classList.contains('pc-img')) return;
    const c = im.closest('.pcard');
    if (c) setTimeout(() => { if (!c.classList.contains('baked')) bakeCard(c); }, 350);
  }, true);
  let bakeRz;
  window.addEventListener('resize', () => { clearTimeout(bakeRz); bakeRz = setTimeout(() => document.querySelectorAll('.pcard[data-t]').forEach(bakeCard), 150); });
  function tintCards() {
    document.querySelectorAll('.pcard:not([data-t]) .pc-img, .pod:not([data-t]) .pod-art img, .toprow:not([data-t]) .tr-art img').forEach((im) => {
      const go = () => {
        const c = im.closest('.pcard, .pod, .toprow'); if (!c || c.dataset.t) return;
        c.dataset.t = '1';
        try {
          const cv = document.createElement('canvas'); cv.width = cv.height = 24;
          const x = cv.getContext('2d'); x.drawImage(im, 0, 0, 24, 24);
          const d = x.getImageData(0, 12, 24, 12).data; let r = 0, g = 0, b = 0, n = 0;
          for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
          r /= n * 255; g /= n * 255; b /= n * 255;
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b), dl = mx - mn;
          let h = 0;
          if (dl) { h = mx === r ? ((g - b) / dl) % 6 : mx === g ? (b - r) / dl + 2 : (r - g) / dl + 4; h = Math.round(h * 60); if (h < 0) h += 360; }
          const l = (mx + mn) / 2, sat = dl ? dl / (1 - Math.abs(2 * l - 1)) : 0;
          c.style.setProperty('--h', h); c.style.setProperty('--s', Math.round(Math.min(0.85, Math.max(0.25, sat * 1.15)) * 100) + '%');
          // dégradé : couleur de la moitié basse ; gris si l'image est peu colorée ; aucun dégradé si le bas est déjà noir
          let gh = h, gs = Math.min(0.85, sat * 1.8) * (l < 0.25 ? 0.8 : 1), gl = Math.min(0.26, Math.max(0.1, l * 1.05)), ga = (l < 0.1 || (l < 0.2 && sat < 0.12)) ? 0 : 1;
          const slug = c.dataset.open || ((c.getAttribute('href') || '').match(/#\/jeu\/([^/?]+)/) || [])[1] || '';
          if (GRAD_BLEU.includes(decodeURIComponent(slug))) { gh = 214; gs = 0.8; gl = 0.2; ga = 1; }
          if (GRAD_NONE.includes(decodeURIComponent(slug))) ga = 0;
          if (/^baldur-s-gate-3/.test(decodeURIComponent(slug))) { gh = 218; gs = 0.38; gl = 0.12; ga = 1; }
          c.style.setProperty('--gh', gh); c.style.setProperty('--gs', Math.round(gs * 100) + '%');
          c.style.setProperty('--gl', Math.round(gl * 100) + '%'); c.style.setProperty('--ga', ga);
        } catch (e) { /* couleurs par défaut */ }
        bakeCard(c);
      };
      if (im.complete && im.naturalWidth) go(); else im.addEventListener('load', go, { once: true });
    });
  }
  function setW(c) { const k = +c.dataset.n; return c.children[k].offsetLeft - c.children[0].offsetLeft; }
  // téléphone : une carte est centrée, les voisines dépassent des deux côtés
  function centerCars() {
    document.querySelectorAll('.car-wrap .carousel, .grid.carousel').forEach((c) => {
      if (c.dataset.loop) return;
      const f = c.firstElementChild;
      if (window.innerWidth > 720 || !f || !c.clientWidth) { c.style.removeProperty('--padc'); return; }
      c.style.setProperty('--padc', Math.max(0, (c.clientWidth - f.getBoundingClientRect().width) / 2) + 'px');
    });
  }
  function initLoop() {
    centerCars();
    document.querySelectorAll('.car-wrap .carousel:not([data-loop])').forEach((c) => {
      const items = [...c.children], n = items.length;
      if (n < 4 || !c.clientWidth) return;
      c.dataset.loop = '1'; c.dataset.n = n;
      const mk = (el) => { const x = el.cloneNode(true); x.setAttribute('aria-hidden', 'true'); x.tabIndex = -1; x.dataset.clone = '1'; return x; };
      items.slice().reverse().forEach((el) => c.insertBefore(mk(el), c.firstChild));
      items.forEach((el) => c.appendChild(mk(el)));
      c.style.scrollSnapType = 'none'; c.style.scrollBehavior = 'auto';
      c._skipUntil = performance.now() + 120;
      c.scrollLeft = setW(c) - (parseFloat(getComputedStyle(c).scrollPaddingLeft) || 0);
      requestAnimationFrame(() => { c.style.scrollSnapType = ''; c.style.scrollBehavior = ''; });
      const w = c.closest('.car-wrap'); if (w) { w.dataset.start = '0'; w.dataset.end = '0'; }
    });
  }
  function fixLoop(c) {
    const W = setW(c); if (!W) return;
    let x = c.scrollLeft;
    if (x < W * 0.5) x += W; else if (x > W * 1.5) x -= W; else return;
    c.style.scrollSnapType = 'none'; c.style.scrollBehavior = 'auto';
    c._skipUntil = performance.now() + 120;
    c.scrollLeft = x;
    requestAnimationFrame(() => { c.style.scrollSnapType = ''; c.style.scrollBehavior = ''; });
  }
  function syncCar() {
    document.querySelectorAll('.car-wrap').forEach((w) => {
      const c = w.querySelector('.carousel'); if (!c || c.dataset.loop) return;
      w.dataset.start = c.scrollLeft < 4 ? '1' : '0';
      w.dataset.end = c.scrollLeft + c.clientWidth >= c.scrollWidth - 4 ? '1' : '0';
    });
  }
  // tuiles de la fiche jeu : si un texte déborde de sa tuile, on réduit un peu la taille (seulement dans ce cas)
  function fitFacts() {
    document.querySelectorAll('.game .facts .f dd').forEach((dd) => {
      dd.style.fontSize = '';
      const tile = dd.closest('.f');
      if (tile && tile.classList.contains('short') && dd.scrollWidth > dd.clientWidth + 1) tile.classList.remove('short'); // le texte ne tient pas : on allonge la tuile
      let fs = parseFloat(getComputedStyle(dd).fontSize);
      while (dd.scrollWidth > dd.clientWidth + 1 && fs > 11) { fs -= 0.5; dd.style.fontSize = fs + 'px'; }
    });
  }
  window.addEventListener('resize', () => requestAnimationFrame(fitFacts));
  // téléphone : le titre d'un avis (bloc « titre ») est réduit juste assez pour tenir sur UNE seule ligne
  function fitReviewTitles() {
    if (window.innerWidth > 720) return;
    document.querySelectorAll('.content h2').forEach((h) => {
      h.style.fontSize = '';
      let fs = parseFloat(getComputedStyle(h).fontSize);
      const one = () => h.scrollHeight <= parseFloat(getComputedStyle(h).lineHeight || fs * 1.2) * 1.4;
      let n = 0;
      while (!one() && fs > 15 && n++ < 40) { fs -= 1; h.style.fontSize = fs + 'px'; }
    });
  }
  new MutationObserver(() => { initLoop(); tintCards(); requestAnimationFrame(syncCar); requestAnimationFrame(fitFacts); requestAnimationFrame(fitReviewTitles); }).observe(app, { childList: true, subtree: true });
  window.addEventListener('resize', syncCar);
  const hasAvis = (g) => Array.isArray(g.blocks) && g.blocks.some((b) => (b.type || b._block) === 'texte' && String(b.text || '').trim());
  const AVIS_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h6"/></svg>';
  function poster(g, i, mark) {
    const art = g.cover || g.banner;
    const meta = g.status !== 'Complété' ? g.status : g.end_date ? fmtDate(g.end_date) : 'Complété';
    const tags = toList(g.genre).slice(0, 2);
    const gold = hasNote(g) && Number(g.note) >= 9.5;
    return `<a class="pcard portrait${art ? '' : ' noart'}" href="#/jeu/${encodeURIComponent(g.slug)}" style="--i:${Number.isInteger(i) ? i : 0}">
      ${art ? img(art, 'pc-img', g.title) : ''}${mark && hasAvis(g) ? `<span class="has-avis" title="Avis écrit" aria-label="Avis écrit">${AVIS_ICON}</span>` : ''}<span class="pc-pct${gold ? ' gold' : ''}">${esc(noteText(g))}${hasNote(g) ? '/10' : ''}</span>
      <div class="pc-body"><div class="pc-name">${esc(g.title)}</div><div class="pc-meta">${esc(meta)}</div>
        <div class="pc-hover">${tags.length ? `<span class="ph-tags">${tags.map((t) => `<span>${esc(t)}</span>`).join('')}</span>` : ''}<span class="ph-go" aria-label="Lire l’avis">›</span></div></div>
    </a>`;
  }
  // vignette de série : image seule (ni titre ni note), un clic ouvre la fenêtre de détails comme sur l'accueil
  function miniPoster(g) {
    const art = g.cover || g.banner;
    return `<button class="pcard portrait mini${art ? '' : ' noart'}" data-open="${esc(g.slug)}" title="${esc(g.title)}">${art ? img(art, 'pc-img', g.title) : `<span class="mini-t">${esc(g.title)}</span>`}</button>`;
  }
  function lastReview() {
    const txt = (g) => (Array.isArray(g.blocks) ? g.blocks.filter((b) => (b.type || b._block) === 'texte' && b.text).map((b) => b.text).join(' ') : '');
    const list = games.filter((g) => (g.status === 'Complété' || g.status === 'Dropped') && txt(g).trim()).sort(byEndDesc).slice(0, 3);
    if (!list.length) return '';
    // PC : les 3 derniers jeux finis ; téléphone : seulement le premier (les autres sont masqués en CSS)
    const card = (g, i) => {
      let ex = txt(g).replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`>#~]/g, '').replace(/\s+/g, ' ').trim();
      if (ex.length > 260) ex = ex.slice(0, 260).replace(/\s+\S*$/, '') + '…';
      const art = g.cover || g.banner;
      const tags = toList(g.genre).slice(0, 2);
      return `<a class="lr-card${i ? ' lr-extra' : ''}" href="#/jeu/${encodeURIComponent(g.slug)}">
        <div class="lr-art">${art ? img(art, '', g.title) : `<div class="ph">${esc(g.title)}</div>`}</div>
        <div class="lr-body">
          <div class="lr-top"><span class="lr-title">${esc(g.title)}</span><span class="lr-score${hasNote(g) ? '' : ' na'}">${esc(noteText(g))}<small>/10</small></span></div>
          <div class="lr-meta">${[g.status !== 'Complété' ? g.status : '', g.end_date ? fmtDate(g.end_date) : '', ...tags].filter(Boolean).map((t) => `<span>${esc(t)}</span>`).join('')}</div>
          <p class="lr-ex">${esc(ex)}</p>
          <span class="lr-more">Lire l’avis ›</span>
        </div></a>`;
    };
    const title = list.length > 1 ? '<span class="lr-t-pc">Derniers avis</span><span class="lr-t-tel">Dernier avis</span>' : 'Dernier avis';
    return `<section class="lastrev"><div class="sec-head"><h2>${title}</h2></div><div class="lr-list">${list.map(card).join('')}</div>${list.length > 1 ? `<div class="lr-dots">${list.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}</section>`;
  }
  function section(title, list, withBar, small, carousel, wish) {
    if (!list.length) return '';
    if (wish) return `<section class="wish"><div class="sec-head"><h2>${esc(title)}</h2><span class="count">${list.length}</span></div><div class="pgrid">${list.map((g) => pcard(g, 'none')).join('')}</div></section>`;
    return `<section><div class="sec-head"><h2>${esc(title)}</h2><span class="count">${list.length}</span></div>
      ${carousel && list.length > 1 ? '<div class="car-wrap" data-start="1">' : ''}<div class="grid${small ? ' small' : ''}${carousel ? ' carousel' : ''}">${list.map((g) => (carousel ? pcard(g) : card(g, withBar))).join('')}</div>${carousel && list.length > 1 ? '<button type="button" class="car-btn prev" data-car="-1" aria-label="Précédent">‹</button><button type="button" class="car-btn next" data-car="1" aria-label="Suivant">›</button></div>' : ''}${carousel && list.length > 1 ? `<div class="dots" aria-hidden="true">${list.map((_, i) => `<i${i === 0 ? ' class="on"' : ''}></i>`).join('')}</div>` : ''}</section>`;
  }

  function applyTint(src) {
    if (!src) return;
    const im = new Image();
    im.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 16;
        const x = c.getContext('2d'); x.drawImage(im, 0, 0, 16, 16);
        const d = x.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
        r /= n; g /= n; b /= n;
        const k = 0.42, m = Math.max(r, g, b) || 1, boost = Math.min(1.5, 150 / m);
        const dark = [r, g, b].map((v) => Math.round(v * boost * k)).join(',');
        const mix = (t) => [r, g, b].map((v) => Math.round(v + (255 - v) * t)).join(',');
        const light = mix(0.5);
        const st = document.documentElement.style;
        st.setProperty('--tint', dark); st.setProperty('--tintl', light);
      } catch (e) { /* on garde les couleurs par défaut */ }
    };
    im.src = path(src);
  }
  // bannière du profil : préchargée et décodée dès le départ pour s'afficher immédiatement
  const bannerPre = new Image();
  function preloadBanner() { const b = profile && profile.banner; if (b && !bannerPre.src) { bannerPre.src = path(b); if (bannerPre.decode) bannerPre.decode().catch(() => {}); } }
  function heroHtml() {
    const p = profile || {}; preloadBanner();
    const done = games.filter((g) => g.status === 'Complété');
    const hrs = Math.round(games.reduce((a, g) => a + (parseFloat(g.playtime) || 0), 0));
    const notes = games.map((g) => parseFloat(g.note)).filter((n) => !isNaN(n));
    const avg = notes.length ? (notes.reduce((a, b) => a + b, 0) / notes.length).toFixed(1).replace('.', ',') : '–';
    const name = p.display_name || 'La-Li-Lu-Le-Log';
    const h = (p.twitter || TWITTER || '').trim().replace(/^@/, '');
    return `<section class="hero3"><div class="hbg${p.banner ? '' : ' def'}"${p.banner ? ` style="background-image:url('${esc(path(p.banner))}')"` : ''}></div></section>
      <div class="pf">${p.avatar ? `<img class="pf-av" src="${esc(path(p.avatar))}" alt="">` : '<div class="pf-av"></div>'}
        <div class="pf-tx"><h1>${esc(name)}</h1>${h ? `<span class="h">@${esc(h)}</span>` : ''}
          <div class="pf-pills"><span><b>${games.length}</b> jeux</span><span><b>${done.length}</b> terminés</span><span><b>${hrs.toLocaleString('fr-FR')}</b> h</span><span><b>${avg}</b> moyenne</span></div></div>
</div>
      ${p.bio ? `<p class="bio">${esc(p.bio)}</p>` : '<div style="height:24px"></div>'}`;
  }

  /* ---------- pages ---------- */
  function renderHome() {
    if (!games.length) { app.innerHTML = '<p class="empty">Aucun jeu pour l\'instant. Ajoute le premier depuis l\'admin.</p>'; return; }
    const of = (s) => games.filter((g) => g.status === s);
    let html = heroHtml();
    const nowList = of('Partie en cours').sort(byStartDesc);
    html += (window.innerWidth <= 720 && nowList.length)
      ? `<section class="wish"><div class="sec-head"><h2>Jeux du moment</h2><span class="count">${nowList.length}</span></div><div class="pduo">${nowList.map((g) => gcard(g, true)).join('')}</div></section>`
      : section('Jeux du moment', nowList, true, false, true);
    html += lastReview();
    const doneAll = of('Complété').sort(byEndDesc);
    const envies = of('Priorité backlog').sort((a, b) => a.title.localeCompare(b.title));
    // téléphone : « Jeux du moment » = grille de 2, « Mes envies » = mur de 3 jaquettes ; PC : inchangé
    const phoneHome = window.innerWidth <= 720;
    if (doneAll.length) {
      html += phoneHome
        ? `<section class="wish"><div class="sec-head"><h2>Derniers complétés</h2><span class="count">${doneAll.length}</span><a class="see-all" href="#/avis" data-allavis>Voir tout ›</a></div>${plistHtml(doneAll.slice(0, 4), 'done')}</section>`
        : `<section class="wish"><div class="sec-head"><h2>Derniers complétés</h2><span class="count">${doneAll.length}</span><a class="see-all" href="#/avis" data-allavis>Voir tout ›</a></div><div class="pgrid">${doneAll.slice(0, 6).map((g) => pcard(g, 'note')).join('')}</div></section>`;
    }
    if (envies.length) html += phoneHome ? `<section class="wish"><div class="sec-head"><h2>Mes envies</h2><span class="count">${envies.length}</span></div><div class="pwall">${envies.map((g) => gcard(g, false)).join('')}</div></section>` : section('Mes envies', envies, false, false, false, true);

    const tabs = ['En attente de sortie', 'Accès Anticipé', 'Demo', 'Relancé', 'Pause'];
    if (of('Pas lancé').length) tabs.unshift('Pas lancé');
    if (homeStatus !== 'Tous' && !tabs.includes(homeStatus)) homeStatus = 'Tous';
    const shown = (homeStatus === 'Tous' ? tabs : [homeStatus]).filter((st) => of(st).length);
    const groups = shown.map((st) => {
      const list = of(st).sort((a, b) => a.title.localeCompare(b.title));
      return `<div class="group"><div class="sec-head">${badge(st)}<span class="count">${list.length}</span></div>
        ${phoneHome ? plistHtml(list, 'st') : `<div class="grid small">${list.map((g) => card(g, false)).join('')}</div>`}</div>`;
    }).join('');
    const empty = groups ? '' : `<p class="empty">${homeStatus === 'Tous' ? 'Aucun jeu dans ces statuts pour l\'instant.' : 'Aucun jeu avec ce statut pour l\'instant.'}</p>`;
    const chips = ['Tous', ...tabs].map((st) => {
      const n = st === 'Tous' ? 0 : of(st).length;
      return `<button class="chip${st === homeStatus ? ' on' : ''}" style="--sc:${st === 'Tous' ? '#7bbac9' : color(st)}" data-filter="home-status" data-value="${esc(st)}">${esc(st)}${n ? ` <span class="chip-n">${n}</span>` : ''}</button>`;
    }).join('');
    html += `<section class="statut"><div class="sec-head"><h2>Par statut</h2>${fold(homeStatus, chips)}</div><div class="filters desk-only">${chips}</div>${groups}${empty}</section>`;

    app.innerHTML = html;
  }

  const filterSelect = (name, allLabel, values, current, short) => dd('fsel', name, [{ v: 'Tous', l: allLabel, s: short }, ...values.map((v) => ({ v, l: v }))], current, '');
  const fmtN = (n) => String(n).replace('.', ',');
  // filtre de note : menu déroulant à la place du curseur
  const NOTE_OPTS = [
    { v: 'all', l: 'Toutes les notes', min: 0, max: 10 },
    { v: '10', l: '10', s: 'Note : 10', min: 10, max: 10 },
    { v: '9', l: '9 >', s: 'Note : 9 >', min: 9, max: 10 },
    { v: '8', l: '8 >', s: 'Note : 8 >', min: 8, max: 10 },
    { v: '7', l: '7 >', s: 'Note : 7 >', min: 7, max: 10 },
    { v: '6', l: '6 >', s: 'Note : 6 >', min: 6, max: 10 },
    { v: '5', l: '5 >', s: 'Note : 5 >', min: 5, max: 10 }
  ];
  const noteCur = () => (NOTE_OPTS.find((o) => o.min === avisMin && o.max === avisMax) || NOTE_OPTS[0]).v;
  const rangeLabel = () => (avisMin <= 0 && avisMax >= 10 ? 'toutes' : avisMin === avisMax ? fmtN(avisMin) : `${fmtN(avisMin)} à ${fmtN(avisMax)}`);
  const rangeFill = () => `left:${avisMin * 10}%;width:${(avisMax - avisMin) * 10}%`;

  function avisFiltered() {
    return games.filter((g) => g.status === 'Complété' || g.status === 'Dropped' || g.status === 'Endless')
      .filter((g) => avisStatus === 'Tous' || g.status === avisStatus)
      .filter((g) => avisGenre === 'Tous' || toList(g.genre).includes(avisGenre))
      .filter((g) => avisYear === 'Tous' || (g.status !== 'Endless' && (g.end_date || '').slice(0, 4) === avisYear))
      .filter((g) => !avisReview || hasAvis(g))
      .filter((g) => (avisMin <= 0 && avisMax >= 10) || (hasNote(g) && g.note >= avisMin && g.note <= avisMax))
      .sort(SORTS[avisSort].fn);
  }
  function updateAvisResults() {
    const list = avisFiltered();
    const box = document.getElementById('avis-results');
    if (!box) return;
    document.getElementById('avis-count').textContent = list.length;
    if (!list.length) { box.innerHTML = '<p class="empty">Aucun jeu ne correspond à ces filtres.</p>'; return; }
    const shown = list;
    let n = 0;
    const grid = (gs) => `<div class="grid posters size-${avisSize}">${gs.map((g) => poster(g, n++, true)).join('')}</div>`;
    if (avisSort === 'recent' || avisSort === 'ancien') {
      const monthName = (k) => (/^\d{4}/.test(k) || k === 'Endless' ? k : 'Sans date');
      const groups = []; const idx = {};
      shown.forEach((g) => { const k = g.status === 'Endless' ? 'Endless' : (g.end_date || '').slice(0, 4) || 'x'; if (!(k in idx)) { idx[k] = groups.length; groups.push({ k, gs: [] }); } groups[idx[k]].gs.push(g); });
      box.innerHTML = `<div id="avis-grid" class="mgroups">${groups.map((gr) => `<section class="mgroup"><h3 class="mhead">${esc(monthName(gr.k))}<span>${gr.gs.length} jeu${gr.gs.length > 1 ? 'x' : ''}</span></h3>${grid(gr.gs)}</section>`).join('')}</div>`;
    } else {
      box.innerHTML = `<div id="avis-grid">${grid(shown)}</div>`;
    }
  }

  function renderAvis() {
    const base = games.filter((g) => g.status === 'Complété' || g.status === 'Dropped' || g.status === 'Endless');
    const genres = [...new Set(base.flatMap((g) => toList(g.genre)))].sort((a, b) => a.localeCompare(b));
    const years = [...new Set(base.filter((g) => g.end_date && g.status !== 'Endless').map((g) => g.end_date.slice(0, 4)))].sort().reverse();
    if (avisGenre !== 'Tous' && !genres.includes(avisGenre)) avisGenre = 'Tous';
    if (avisYear !== 'Tous' && !years.includes(avisYear)) avisYear = 'Tous';
    const sts = ['Complété', 'Dropped', 'Endless'];
    const chips = ['Tous', ...sts].map((f) => `<button class="chip${f === avisStatus ? ' on' : ''}" style="--sc:${f === 'Tous' ? '#7bbac9' : color(f)}" data-filter="avis-status" data-value="${esc(f)}">${esc(f)}</button>`).join('');
    app.innerHTML = `<section class="avis-panel"><div class="avis-bar"><div class="sec-head"><h2>Jeux</h2><span class="count" id="avis-count">0</span>${fold(avisStatus, chips)}${sortSelect('avis', avisSort)}${sizeSelect(avisSize)}</div>
      <div class="avis-years">${['Tous', ...years].map((y) => `<button class="chip${y === avisYear ? ' on' : ''}" data-filter="avis-year" data-value="${esc(y)}">${y === 'Tous' ? 'Récents' : esc(y)}</button>`).join('')}</div>
      <div class="filters avis-row"><span class="desk-only chips-inline">${chips}</span>${dd('fsel', 'year', [{ v: 'Tous', l: 'Récents', s: 'Année : Récents' }, ...years.map((y) => ({ v: y, l: y, s: 'Année : ' + y }))], avisYear, 'yearsel')}${filterSelect('genre', 'Tous les genres', genres, avisGenre)}
        <label class="notein dd note">Note : <input type="number" inputmode="decimal" min="0" max="10" step="0.5" placeholder="tout" value="${avisMin === avisMax ? avisMin : ''}" data-notemin aria-label="Note"></label><button type="button" class="chip avis-only${avisReview ? ' on' : ''}" data-filter="avis-review" aria-pressed="${avisReview}">${AVIS_ICON}<span>Avec avis</span></button></div></div>
      <div id="avis-results"></div></section>`;
    updateAvisResults();
  }

  const toList = (v) => (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean);
  const norm = (t) => String(t == null ? '' : t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const initials = (t) => norm(t).split(/[^a-z0-9]+/).filter(Boolean).map((w) => w[0]).join('');
  function searchGames(q) {
    const terms = norm(q).split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    const hay = (g) => norm([g.title, initials(g.title), seriesOf(g), g.developer, g.publisher, ...toList(g.genre), ...toList(g.platform), g.release_year].join(' '));
    const rank = (g) => { const t = norm(g.title); return t.startsWith(terms[0]) ? 0 : t.includes(terms[0]) ? 1 : 2; };
    return games.filter((g) => { const h = hay(g); return terms.every((t) => h.includes(t)); })
      .sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title));
  }
  function renderSearch(q) {
    const list = searchGames(q);
    app.innerHTML = `<div class="sec-head"><h2>Recherche</h2><span class="count">${list.length} résultat${list.length > 1 ? 's' : ''}</span></div>
      ${list.length ? `<div class="grid small">${list.map((g) => card(g, false)).join('')}</div>` : `<p class="empty">Aucun jeu trouvé pour « ${esc(q)} ».</p>`}`;
  }

  function markTrunc(root) {
    root.querySelectorAll('.facts .f').forEach((f) => { const d = f.querySelector('dd'), m = f.querySelector('.mq'); const o = d && m ? Math.ceil(m.offsetWidth - d.clientWidth) : 0; f.classList.toggle('trunc', o > 1); f.style.setProperty('--o', Math.max(o, 0)); if (o > 1 && m && !m.querySelector('.mq2')) { f.style.setProperty('--w', m.offsetWidth + 36); m.insertAdjacentHTML('beforeend', '<span class="mq2" aria-hidden="true">' + m.innerHTML + '</span>'); } });
  }
  function facts(g, full) {
    const rows = [], L = [], R = [];
    const mk = (k, v, cls) => { const plain = String(v).replace(/<[^>]*>/g, '').trim(); const rj = cls === 'rj' && String(g.replay_reason || '').trim(); return `<div class="f${cls ? ' ' + cls : ''}"${rj ? ` data-replay="${esc(String(g.replay_reason).trim())}" role="button" tabindex="0" title="Voir la raison du rejeu"` : ''}><dt>${k}</dt><dd><span class="mq">${v}</span></dd></div>`; };
    const add = (k, v, cls, side) => { if (v !== null && v !== undefined && v !== '') (full && side === 'R' ? R : full ? L : rows).push(mk(k, v, cls)); };
    const finished = g.status === 'Complété' || g.status === 'Dropped';
    const genreTxt = esc([...toList(g.genre), ...toList(g.subgenre)].join(' / '));
    const nl = [], nr = [];
    if (full) { add('Genre', genreTxt, 'genre'); add('Série', esc(seriesOf(g)), 'genre serie');
      const pub = String(g.publisher || '').trim(), dev = String(g.developer || '').trim();
      if (pub && dev && pub.toLowerCase() === dev.toLowerCase()) add('Éditeur / Dév.', esc(pub));
      else if (dev.length >= 14 && dev.length > pub.length) { add('Développeur', esc(g.developer)); add('Éditeur', esc(g.publisher)); } // le nom le plus long prend la grande tuile
      else { add('Éditeur', esc(g.publisher)); add('Développeur', esc(g.developer)); }
      add('Année', esc(g.release_year)); }
    else {
      const pub = String(g.publisher || '').trim(), dev = String(g.developer || '').trim();
      // ordre de la fenêtre d'un jeu : Genre, Série, Année, Dév / Éditeur, Note, Completion, Plateforme, Mode, Début, Fin, puis Temps de jeu
      nl.push(['Genre', genreTxt], ['Série', esc(seriesOf(g))], ['Année', esc(g.release_year)]);
      if (pub && dev && pub.toLowerCase() === dev.toLowerCase()) nl.push(['Éditeur / Dév.', esc(pub)]); else nl.push(['Développeur', esc(g.developer)], ['Éditeur', esc(g.publisher)]);
    }
    if (full) { add('Mode', esc(g.mode)); add('Plateforme', esc(toList(g.platform).join(', '))); }

    const notStarted = ['Pas lancé', 'En attente de sortie', 'Priorité backlog'].includes(g.status);
    const hours = Number(g.playtime);
    let dStart = '', dEnd = '';
    if (g.status === 'Priorité backlog' || g.status === 'Endless') dStart = ''; // Endless : pas de date de début
    else if (g.start_date) dStart = dtSpan(g.start_date);
    else if (g.no_start_date && !notStarted) dStart = 'N/A';
    if (finished) {
      if (g.end_date) dEnd = dtSpan(g.end_date);
      else if (g.no_end_date) dEnd = 'N/A';
    }
    const c = g.completion;
    const noteV = hasNote(g) ? `${esc(noteText(g))} / 10` : 'N/A';
    let hrs = '';
    if (g.playtime !== null && g.playtime !== undefined && g.playtime !== '' && !isNaN(hours)) hrs = `${esc(String(hours).replace('.', ','))} h`;
    else if (g.status === 'Complété') hrs = 'N/A';
    if (full) {
      add('Début', dStart, '', 'R'); add('Fin', dEnd, '', 'R');
      const cTxt = c ? `${COMPLETION_ICONS[c] || ''} ${esc(c)}` : '';
      add('Completion', cTxt, 'wide2' + (!dEnd ? ' short' : ''), 'R'); // pas de date de fin : la tuile a la largeur de « Début »
      add('Temps de jeu', hrs, 'wide2' + (!dEnd ? ' short' : ''), 'R'); // sans date de fin : même largeur que Début / Completion (rallongée automatiquement si le texte ne tient pas)
    } else {
      nl.push(['Note', noteV], ['Completion', c ? `${COMPLETION_ICONS[c] || ''} ${esc(c)}` : ''], ['Plateforme', esc(toList(g.platform).join(', '))], ['Mode', esc(g.mode)], ['Début', dStart], ['Fin', dEnd], ['Temps de jeu', hrs]);
    }
    const n = Number(g.replays);
    if (n > 0 && full) add('Rejoué', `${n} fois`, String(g.replay_reason || '').trim() ? 'rj' : '');
    if (!full) {
      if (n > 0) nl.push(['Rejoué', `${n} fois`]);
      if (String(g.replay_reason || '').trim()) nl.push(['Raison du rejeu', esc(g.replay_reason)]);
      // une seule suite dans l'ordre voulu, rangée 2 par 2 (colonne gauche / droite sur PC)
      nl.filter((x) => x[1]).forEach((x, k) => add(x[0], x[1], k % 2 ? 'cr' : 'cl'));
    }
    if (full) {
      const items = L.map((x) => x.replace(' genre"', '"')); // tout est recalculé ci-dessous
      const moved = [];
      while (items.length > 6 && moved.length < 2) moved.unshift(items.pop().replace('class="f"', 'class="f extra"'));
      const row1 = R.filter((x) => !x.includes('wide2')).length;
      if (moved.length) R.splice(row1, 0, ...moved);
      const rc = row1 + moved.length;
      const N = items.length, full = N >= 4 ? 8 - N : N; // rangées pleine largeur pour obtenir 4 rangées exactement
      const out = items.map((x, k) => (k < full ? x.replace('class="f"', 'class="f genre"') : x));
      return `<dl class="facts split"><div class="fl">${out.join('')}</div><div class="fr${rc >= 4 ? ' r4' : rc === 3 ? ' r3' : ''}">${R.join('')}</div></dl>`;
    }
    return `<dl class="facts">${rows.join('')}</dl>`;
  }

  function youtubeId(url) {
    const m = String(url || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
    return m ? m[1] : null;
  }
  function renderMarkdown(t) {
    t = t || '';
    if (/^\s*<\w/.test(t)) return t;
    if (window.marked) return window.marked.parse(t, { breaks: true });
    return t.split(/\n{2,}/).map((para) => `<p>${esc(para).replace(/\n/g, '<br>')}</p>`).join('');
  }
  function closeReplay() { const m = document.querySelector('.rj-modal'); if (!m) return; m.classList.remove('on'); setTimeout(() => m.remove(), 200); }
  function openReplay(text) {
    closeReplay();
    const m = document.createElement('div');
    m.className = 'rj-modal';
    m.innerHTML = `<div class="rj-box" role="dialog" aria-modal="true" aria-label="Raison du rejeu"><button class="x-btn rj-x" type="button" aria-label="Fermer" title="Fermer">×</button><h3>Raison du rejeu</h3><p>${esc(text)}</p></div>`;
    document.body.appendChild(m);
    requestAnimationFrame(() => m.classList.add('on'));
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('.f[data-replay]');
    if (t) { openReplay(t.getAttribute('data-replay')); return; }
    if (e.target.closest && (e.target.closest('.rj-x') || e.target.classList.contains('rj-modal'))) closeReplay();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeReplay();
    else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.f[data-replay]')) { e.preventDefault(); openReplay(e.target.getAttribute('data-replay')); }
  });
  function renderBlocks(blocks, reason, slug) {
    if (!Array.isArray(blocks)) blocks = [];
    const rs = String(reason || '').trim();
    if (!blocks.length && !rs) return '';
    const html = (rs ? `<div class="replay-reason"><p><strong>Raison du rejeu :</strong> ${esc(rs)}</p></div>` : '') + blocks.map((b) => {
      const type = b.type || b._block;
      if (type === 'titre') return b.text ? `<h2>${esc(b.text)}</h2>` : '';
      if (type === 'texte') return b.text ? `<div>${renderMarkdown(b.text)}</div>` : '';
      if (type === 'image') return b.image ? `<figure><img src="${esc(path(b.image))}" alt="${esc(b.caption)}" loading="lazy">${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''}</figure>` : '';
      if (type === 'galerie') {
        const im = Array.isArray(b.images) ? b.images : [];
        if (!im.length) return '';
        const tag = (src, cl) => `<img${cl ? ` class="${cl}" aria-hidden="true"` : ''} src="${esc(path(src))}" alt="" loading="lazy">`;
        const loop = im.length > 4; // PC : plus de 4 images -> carrousel en boucle (copies invisibles aux deux bouts)
        const arrow = (cl, lab, d) => `<button type="button" class="gal-nav ${cl}" aria-label="${lab}"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg></button>`;
        return `<div class="gal-wrap"${loop ? ` data-n="${im.length}"` : ''}><div class="gallery">${loop ? im.slice(-4).map((x) => tag(x, 'gclone')).join('') : ''}${im.map((x) => tag(x)).join('')}${loop ? im.slice(0, 4).map((x) => tag(x, 'gclone')).join('') : ''}</div>${im.length > 1 ? `<span class="gal-count">1 / ${im.length}</span><div class="gal-dots">${im.map((_, k) => `<i${k ? '' : ' class="on"'}></i>`).join('')}</div>` : ''}${loop ? `<div class="gal-ctl">${arrow('gal-prev', 'Image précédente', 'M15.5 5l-7 7 7 7')}<div class="gal-pdots">${im.map((_, k) => `<i${k ? '' : ' class="on"'}></i>`).join('')}</div>${arrow('gal-next', 'Image suivante', 'M8.5 5l7 7-7 7')}</div>` : ''}</div>`;
      }
      if (type === 'video') { const id = youtubeId(b.url); return id ? `<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${id}" allowfullscreen loading="lazy" title="Vidéo"></iframe></div>` : ''; }
      return '';
    }).join('');
    const written = blocks.some((b) => (b.type || b._block) === 'texte' && String(b.text || '').trim());
    const rx = REACTIONS_URL && slug && written
      ? `<div class="reactions" data-slug="${esc(slug)}" hidden><span class="rx-lbl">Ta réaction</span>${REACTION_EMOJIS.map((e) => `<button type="button" class="rx" data-e="${e}" aria-pressed="false" aria-label="Réagir avec ${e}"><span class="rx-e">${e}</span><span class="rx-n"></span></button>`).join('')}</div>`
      : '';
    return html.trim() ? `<div class="content">${html}${rx}</div>` : '';
  }

  // Branche la barre d'emoji : lit les totaux, enregistre un seul choix par navigateur (modifiable ou retirable).
  function initReactions(box) {
    const slug = box.dataset.slug;
    const url = REACTIONS_URL.replace(/\/$/, '') + '/r/' + encodeURIComponent(slug);
    const KEY = 'lll-react-' + slug;
    let mine = null;
    try { mine = localStorage.getItem(KEY); } catch (e) { /* stockage bloque : on continue sans */ }
    if (!REACTION_EMOJIS.includes(mine)) mine = null;
    let counts = {};
    const paint = () => box.querySelectorAll('.rx').forEach((b) => {
      const e = b.dataset.e, n = counts[e] | 0;
      b.querySelector('.rx-n').textContent = n > 0 ? n : '';
      b.classList.toggle('on', e === mine);
      b.setAttribute('aria-pressed', String(e === mine));
    });
    const save = () => { try { if (mine) localStorage.setItem(KEY, mine); else localStorage.removeItem(KEY); } catch (e) { /* rien */ } };
    fetch(url).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => { counts = d.counts || {}; paint(); box.hidden = false; }).catch(() => { /* service indisponible : la barre reste cachee */ });
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('.rx');
      if (!b) return;
      const e = b.dataset.e, prev = mine, snap = Object.assign({}, counts), body = {};
      const dec = (k) => { counts[k] = Math.max(0, (counts[k] | 0) - 1); };
      if (prev === e) { mine = null; body.remove = e; dec(e); }
      else { if (prev) { body.remove = prev; dec(prev); } mine = e; body.add = e; counts[e] = (counts[e] | 0) + 1; }
      save(); paint();
      fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d) => { if (d && d.counts) { counts = d.counts; paint(); } })
        .catch(() => { mine = prev; counts = snap; save(); paint(); });
    });
  }

  function gameNav(g) {
    const done = games.filter((x) => x.status === 'Complété' || x.status === 'Dropped').sort(SORTS.recent.fn);
    const i = done.findIndex((x) => x.slug === g.slug);
    const link = (x, dir) => x ? `<a class="gn ${dir}" href="#/jeu/${encodeURIComponent(x.slug)}"><small>${dir === 'prev' ? '‹ Plus récent' : 'Plus ancien ›'}</small><b>${esc(x.title)}</b></a>` : '<span class="gn ghost"></span>';
    const nav = i >= 0 ? `<nav class="gnav">${link(done[i - 1], 'prev')}${link(done[i + 1], 'next')}</nav>` : '';
    const ser = seriesOf(g);
    const sib = ser ? games.filter((x) => x.slug !== g.slug && seriesOf(x) === ser) : [];
    const sibHtml = sib.length ? `<div class="gser"><span>Même série</span>${sib.map((x) => `<a href="#/jeu/${encodeURIComponent(x.slug)}">${esc(x.title)}</a>`).join('')}</div>` : '';
    return sibHtml ? `<div class="gfoot">${sibHtml}</div>` : '';
  }
  function renderGame(slug) {
    const g = games.find((x) => x.slug === slug);
    if (!g) { app.innerHTML = backBtn('#/', 'Accueil') + '<p class="empty">Ce jeu n\'existe pas.</p>'; return; }
    const art = g.cover || g.banner;
    const showBar = g.status !== 'Pas lancé' && g.status !== 'En attente de sortie' && g.completion !== 'Endless' && g.status !== 'Endless';
    app.innerHTML = `${backBtn('#/avis', 'Retour', true)}
      <article class="game">
        <div class="cover">${art ? img(art, 'cv-main', g.title) : `<div class="ph">${esc(g.title)}</div>`}${g.banner ? img(g.banner, 'cv-alt', g.title) : ''}</div>
        <div class="ginfo">
          <h1>${esc(g.title)}</h1>
          <div class="row">${badge(g.status)}<span class="big-note">${esc(noteText(g))}${hasNote(g) ? '<small> / 10</small>' : ''}</span><button type="button" class="share-btn" data-slug="${esc(g.slug)}" title="Copier le lien de partage"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/></svg><span>Copier le lien</span></button></div>
          ${showBar ? progressBar(g) : '<div class="progress ghost" style="visibility:hidden"><span class="pct">0 %</span><div class="bar"></div></div>'}
          ${facts(g, true)}
        </div>
      </article>
      ${renderBlocks(g.blocks, '', g.slug)}${gameNav(g)}`;
    document.title = g.title + ' · La-Li-Lu-Le-Log';
    // carrousel d'images : met à jour le compteur et les points quand on glisse
    app.querySelectorAll('.gal-wrap').forEach((w) => {
      const gal = w.querySelector('.gallery'); const cnt = w.querySelector('.gal-count'); const dots = w.querySelectorAll('.gal-dots i');
      if (!gal || !cnt) return;
      gal.addEventListener('scroll', () => {
        const f1 = gal.querySelector('img:not(.gclone)'); const step = f1 ? f1.getBoundingClientRect().width + 10 : gal.clientWidth;
        const i = Math.max(0, Math.min(dots.length - 1, Math.round(gal.scrollLeft / step)));
        cnt.textContent = (i + 1) + ' / ' + dots.length;
        dots.forEach((d, k) => d.classList.toggle('on', k === i));
      }, { passive: true });
      // PC : carrousel en boucle (4 images visibles), fleches + points en bas
      const ctl = w.querySelector('.gal-ctl');
      if (ctl && w.dataset.n) {
        const n = +w.dataset.n; const V = 4;
        const pv = ctl.querySelector('.gal-prev'); const nx = ctl.querySelector('.gal-next'); const pd = ctl.querySelectorAll('.gal-pdots i');
        let inited = false; let pending = null; let last = V; let tm;
        const stepPx = () => (gal.children.length > 1 ? gal.children[1].offsetLeft - gal.children[0].offsetLeft : gal.clientWidth) || 1;
        const idxNow = () => Math.round(gal.scrollLeft / stepPx());
        const mark = () => { last = idxNow(); const i = (((last - V) % n) + n) % n; pd.forEach((d, k) => d.classList.toggle('on', k === i)); };
        const jump = (idx) => { gal.style.scrollSnapType = 'none'; gal.scrollLeft = idx * stepPx(); last = idx; requestAnimationFrame(() => { gal.style.scrollSnapType = ''; }); };
        const fix = () => { if (window.innerWidth <= 720) return; const i = idxNow(); if (i < V) jump(i + n); else if (i >= V + n) jump(i - n); pending = null; mark(); };
        const go = (idx) => { pending = idx; gal.scrollTo({ left: idx * stepPx(), behavior: 'smooth' }); };
        pv.addEventListener('click', () => go((pending === null ? idxNow() : pending) - 1));
        nx.addEventListener('click', () => go((pending === null ? idxNow() : pending) + 1));
        pd.forEach((d, k) => d.addEventListener('click', () => go(V + k)));
        gal.addEventListener('scroll', () => { if (window.innerWidth <= 720) return; mark(); clearTimeout(tm); tm = setTimeout(fix, 140); }, { passive: true });
        if (window.ResizeObserver) new ResizeObserver(() => {
          if (window.innerWidth <= 720 || !gal.clientWidth) { inited = false; return; }
          if (!inited) { inited = true; jump(V); mark(); } else { jump(last); }
        }).observe(gal);
      }
    });
    const rxBox = app.querySelector('.reactions');
    if (rxBox) initReactions(rxBox);
    const sb = app.querySelector('.share-btn');
    if (sb) sb.addEventListener('click', () => {
      // lien de partage : page /jeu/<slug>/ (aperçu avec bannière + titre), qui renvoie vers la fiche
      const url = new URL('jeu/' + sb.dataset.slug + '/', location.href.split('#')[0]).href;
      const ok = () => { const t = sb.querySelector('span'); t.textContent = 'Lien copié ✓'; sb.classList.add('done'); setTimeout(() => { t.textContent = 'Copier le lien'; sb.classList.remove('done'); }, 1800); };
      const fallback = () => { const ta = document.createElement('textarea'); ta.value = url; ta.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch (e) { window.prompt('Copie ce lien :', url); } ta.remove(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, fallback); else fallback();
    });
    fitCover();
  }
  function fitCover() {
    const art = document.querySelector('.game');
    const info = art && art.querySelector('.ginfo');
    if (!info) return;
    const h1 = info.querySelector('h1');
    if (h1) { h1.style.fontSize = ''; h1.style.height = ''; if (window.innerWidth > 720) { const h0 = h1.offsetHeight; let fs = parseFloat(getComputedStyle(h1).fontSize); const mn = fs * 0.55; while (h1.scrollWidth > h1.clientWidth + 1 && fs > mn) { fs -= 1; h1.style.fontSize = fs + 'px'; } h1.style.height = h0 + 'px'; } }
    syncDates(art);
    markTrunc(art);
    if (window.innerWidth <= 720) { art.style.gridTemplateColumns = ''; return; }
    const w = Math.max(220, Math.min(440, Math.round(info.offsetHeight * 2 / 3)));
    art.style.gridTemplateColumns = `${w}px minmax(0,1fr)`;
  }
  window.addEventListener('resize', fitCover);
  if (window.ResizeObserver) { let ro; const watch = () => { const i = document.querySelector('.game .ginfo'); if (ro) ro.disconnect(); if (i) { ro = new ResizeObserver(() => fitCover()); ro.observe(i); } }; new MutationObserver(watch).observe(document.getElementById('app'), { childList: true }); }

  /* ---------- séries ---------- */
  const SERIES_RULES = [
    [/metal gear/, 'Metal Gear'], [/persona/, 'Persona'], [/batman/, 'Batman'], [/devil may cry/, 'Devil May Cry'],
    [/deltarune/, 'Deltarune'], [/higurashi/, 'Higurashi'], [/kingdom come/, 'Kingdom Come: Deliverance'],
    [/danganronpa/, 'Danganronpa'], [/date with death/, 'Date with Death'], [/escape academy/, 'Escape Academy'],
    [/duck detective/, 'Duck Detective'], [/golden idol/, 'Golden Idol'], [/resident evil/, 'Resident Evil'],
    [/cyberpunk/, 'Cyberpunk']
  ];
  const seriesOf = (g) => {
    if (g.series) return g.series;
    const t = norm(g.title);
    for (const [re, name] of SERIES_RULES) if (re.test(t)) return name;
    return '';
  };
  const avg = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
  const fmt1 = (n) => n.toFixed(1).replace('.', ',');
  const gameTime = (g) => g.start_date || g.end_date || (g.release_year ? String(g.release_year) : '9999');

  function renderSeries() {
    const map = new Map();
    games.forEach((g) => {
      const name = seriesOf(g);
      if (!name || g.hide_series) return;
      const k = norm(name);
      if (!map.has(k)) map.set(k, { name, games: [] });
      map.get(k).games.push(g);
    });
    const groups = [...map.values()].filter((x) => x.games.length >= 2)
      .sort((a, b) => b.games.length - a.games.length || a.name.localeCompare(b.name));
    if (!groups.length) { app.innerHTML = '<div class="sec-head"><h2>Séries</h2></div><p class="empty">Aucune série avec au moins 2 jeux pour l\'instant.</p>'; return; }
    app.innerHTML = `<section class="avis-panel ypanel"><div class="sec-head"><h2>Séries</h2><span class="count">${groups.length}</span></div>
      <div class="stiles" id="stiles">` + groups.map((gr, i) => {
      const gs = gr.games.slice().sort((a, b) => gameTime(a).localeCompare(gameTime(b)));
      const m = avg(gs.filter(hasNote).map((g) => g.note));
      const cg = gs.find((g) => g.cover) || gs.find((g) => g.banner);
      const art = cg && (cg.cover || cg.banner);
      gr.sorted = gs;
      return `<button class="pcard portrait stile" data-series="${i}" aria-expanded="false">
        ${art ? img(art, 'pc-img', gr.name) : ''}
        <span class="pc-body"><span class="pc-name">${esc(gr.name)}</span>${m !== null ? `<span class="pc-meta">note moyenne ${fmt1(m)}</span>` : ''}</span></button>`;
    }).join('') + '</div></section>';
    window.__series = groups;
    requestAnimationFrame(alignSeriesPanel); setTimeout(alignSeriesPanel, 300); setTimeout(alignSeriesPanel, 1200);
    openSeriesIdx = openSeriesName ? groups.findIndex((x) => x.name === openSeriesName) : -1;
    if (openSeriesIdx >= 0) placeSeriesPanel(false);
  }
  // Séries et GOTY : le panneau est élargi vers la droite jusqu'au bord droit du menu (Accueil … @pseudo)
  function alignSeriesPanel() {
    const pn = document.querySelector('section.ypanel'); const nav = document.querySelector('.top nav');
    if (!pn || !nav) return;
    pn.style.marginRight = '';
    if (window.innerWidth <= 720) return; // téléphone : le menu est dans le tiroir, on ne s'aligne pas dessus
    const extra = nav.getBoundingClientRect().right - pn.getBoundingClientRect().right;
    if (extra > 1) pn.style.marginRight = -extra + 'px';
  }
  window.addEventListener('resize', () => requestAnimationFrame(alignSeriesPanel));
  let openSeriesIdx = -1;
  let openSeriesName = '';
  function placeSeriesPanel(userClick, anchorIdx) {
    const wrap = document.getElementById('stiles');
    if (!wrap) return;
    // la tuile cliquée reste exactement à la même place à l'écran (pas de saut de la page quand un panneau se ferme / s'ouvre)
    const anchorEl = anchorIdx >= 0 ? wrap.querySelectorAll('.stile')[anchorIdx] : null;
    const anchorTop = anchorEl ? anchorEl.getBoundingClientRect().top : 0;
    const fixAnchor = () => { if (anchorEl) { const d = anchorEl.getBoundingClientRect().top - anchorTop; if (Math.abs(d) > 0.5) window.scrollBy({ top: d, left: 0, behavior: 'instant' }); } };
    wrap.querySelectorAll('.spanel').forEach((n) => n.remove());
    const tiles = [...wrap.querySelectorAll('.stile')];
    openSeriesName = openSeriesIdx >= 0 ? window.__series[openSeriesIdx].name : '';
    tiles.forEach((t, i) => { const on = i === openSeriesIdx; t.classList.toggle('on', on); t.setAttribute('aria-expanded', on); });
    if (openSeriesIdx < 0) { fixAnchor(); return; }
    const gr = window.__series[openSeriesIdx];
    const cols = Math.max(1, getComputedStyle(wrap).gridTemplateColumns.split(' ').length);
    const end = Math.min(tiles.length - 1, (Math.floor(openSeriesIdx / cols) + 1) * cols - 1);
    const panel = document.createElement('section');
    panel.className = 'spanel';
    panel.innerHTML = `<div class="sp-head"><h3>${esc(gr.name)}</h3><span class="v-meta">${gr.sorted.length} jeux</span><button class="x-btn" data-series-close aria-label="Fermer" title="Fermer">×</button></div>
      <div class="grid posters compact">${gr.sorted.map(miniPoster).join('')}</div>`;
    tiles[end].after(panel);
    fixAnchor();
    if (userClick) {
      // jamais de remontée : on descend seulement du minimum si le panneau est hors écran
      const pt = panel.getBoundingClientRect().top;
      if (pt > window.innerHeight - 120) window.scrollBy({ top: pt - window.innerHeight * 0.55, behavior: 'smooth' });
    }
  }

  window.addEventListener('resize', () => { if (openSeriesIdx >= 0) placeSeriesPanel(false); });

  /* ---------- GOTY ---------- */
  function gameByRef(ref) {
    const k = norm(ref);
    const exact = games.find((g) => norm(g.title) === k || g.slug === ref || norm(g.slug) === k);
    if (exact || !k) return exact;
    // titre modifié depuis (faute corrigée…) : on retrouve le jeu le plus proche
    const bi = (t) => { const a = new Set(); for (let i = 0; i < t.length - 1; i++) a.add(t.slice(i, i + 2)); return a; };
    const cl = (t) => norm(t).replace(/[^a-z0-9]/g, ''); const A = bi(cl(ref)); let best = null, bs = 0;
    games.forEach((g) => { const B = bi(cl(g.title)); let c = 0; A.forEach((x) => { if (B.has(x)) c++; }); const sc = (2 * c) / ((A.size + B.size) || 1); if (sc > bs) { bs = sc; best = g; } });
    return bs >= 0.75 ? best : undefined;
  }
  function gotyYears() {
    const set = new Set(gotyData.map((x) => String(x.annee || x.year || '')));
    games.forEach((g) => { if ((g.status === 'Complété' || g.status === 'Dropped') && g.end_date) set.add(g.end_date.slice(0, 4)); });
    return [...set].filter(Boolean).sort().reverse();
  }
  const gotyRows = (year) => {
    const entry = gotyData.find((x) => String(x.annee || x.year) === year);
    return toList(entry && entry.entries).map((e) => {
      const ref = typeof e === 'string' ? e : (e.game || e.title || '');
      return { g: gameByRef(ref), ref, comment: typeof e === 'object' ? e.comment : '' };
    }).filter((r) => r.ref).slice(0, 10);
  };
  function renderGotyIndex() {
    const years = gotyYears();
    if (!years.length) { app.innerHTML = '<div class="sec-head"><h2>GOTY</h2></div><p class="empty">Pas encore de top.</p>'; return; }
    app.innerHTML = `<section class="avis-panel ypanel"><div class="sec-head"><h2>GOTY</h2></div><p class="sub">Mon top 10 des jeux que j’ai joué chaque année .✦ ݁˖</p>
      <div class="ycards">${years.map((y) => {
      const n = gotyRows(y).length;
      const hue = (Number(y) * 47) % 360;
      return `<a class="ycard${n ? '' : ' empty-y'}" href="#/goty/${y}" style="--h:${isNaN(hue) ? 220 : hue}">
        <span class="y-year">${esc(y)}</span><span class="y-label">${n ? 'Top 10' : 'Bientôt'}</span></a>`;
    }).join('')}</div></section>`;
    requestAnimationFrame(alignSeriesPanel); setTimeout(alignSeriesPanel, 300); setTimeout(alignSeriesPanel, 1200);
  }
  function renderGoty(year) {
    const years = gotyYears();
    if (!years.includes(year)) { renderGotyIndex(); return; }
    const rows = gotyRows(year);
    const info = (r) => {
      const g = r.g;
      return {
        title: g ? g.title : r.ref,
        meta: g ? [toList(g.genre).slice(0, 2).join(' / '), toList(g.platform).join(', ')].filter(Boolean).join(' · ') : '',
        score: g && hasNote(g) ? noteText(g) : ''
      };
    };
    const wrap = (r, cls, inner) => (r.g ? `<a class="${cls}" href="#/jeu/${encodeURIComponent(r.g.slug)}">${inner}</a>` : `<div class="${cls}">${inner}</div>`);
    const top = rows.slice(0, 3);
    const rest = rows.slice(3);
    const podium = [1, 0, 2].filter((i) => top[i]).map((i) => {
      const r = top[i], t = info(r);
      const art = r.g && (r.g.cover || r.g.banner);
      return wrap(r, `pcard portrait gpod gp${i + 1}`, `${art ? img(art, 'pc-img', t.title) : ''}
        <div class="pc-body"><div class="pc-name"><span class="gp-rank">#${i + 1}</span> <span class="gp-title">${esc(t.title)}</span></div>${(t.meta || t.score) ? `<div class="gp-line"><span class="pc-meta">${esc(t.meta || '')}</span>${t.score ? `<span class="gp-score">${esc(t.score)}${/^[\d.,]+$/.test(String(t.score)) ? ' / 10' : ''}</span>` : ''}</div>` : ''}
        ${i === 0 && r.comment ? `<p class="gp-comment">${esc(r.comment)}</p>` : ''}</div>`);
    }).join('');
    const list = rest.map((r, i) => {
      const t = info(r);
      const art = r.g && (r.g.cover || r.g.banner);
      return wrap(r, 'toprow', `<span class="tr-rank">${i + 4}</span>
        <span class="tr-art">${art ? img(art, '', t.title) : ''}</span>
        <span class="tr-body"><span class="tr-title">${esc(t.title)}</span>
        <span class="tr-meta">${esc([t.meta, t.score ? 'Note ' + t.score + '/10' : ''].filter(Boolean).join(' · '))}</span>
        ${r.comment ? `<span class="tr-comment">${esc(r.comment)}</span>` : ''}</span>`);
    }).join('');
    app.innerHTML = `<div class="goty-head">${backBtn('#/goty', 'Tous les GOTY').replace('<span>Tous les GOTY</span>', '<span class="bl-long">Tous les GOTY</span><span class="bl-short">Retour</span>')}<h2>GOTY ${esc(year)}</h2><span></span></div>
      ${rows.length ? `<div class="podium" data-n="${top.length}">${podium}</div>
        ${list ? `<div class="toplist" style="--rows:${Math.ceil(rest.length / 2)}">${list}</div>` : ''}`
      : `<p class="empty">Le top 10 ${esc(year)} n'est pas encore fait.</p>`}`;
  }

  document.addEventListener('scroll', (e) => {
    const l = e.target;
    if (!l || !l.classList || !l.classList.contains('lr-list')) return;
    const dots = l.parentElement.querySelectorAll('.lr-dots i');
    const k = Math.round(l.scrollLeft / Math.max(1, l.clientWidth));
    dots.forEach((d, i) => d.classList.toggle('on', i === k));
  }, true);

  /* ---------- objectifs 2027 ---------- */
  function renderObjectifs() {
    const entry = (Array.isArray(objData) ? objData : []).find((x) => String(x.annee) === '2027') || {};
    const yes = (v) => v === true || v === 'true' || v === 'oui';
    const isDone = (g) => g && g.status === 'Complété';
    // licences : un objectif peut avoir des sous-jeux (« titres ») à cocher un par un
    const lic = toList(entry.licences).map((e) => (typeof e === 'string' ? { name: e } : e)).filter((e) => e && e.name).map((e) => {
      const titres = toList(e.titres).map((t) => (typeof t === 'string' ? { name: t } : t)).filter((t) => t && t.name).map((t) => ({ name: t.name, fait: yes(t.fait) }));
      const all = titres.length ? titres.every((t) => t.fait) : false;
      return { name: e.name, image: e.image || '', comment: e.comment || '', titres, ok: yes(e.fait) || all };
    });
    const jeux = toList(entry.jeux).map((e) => {
      const ref = typeof e === 'string' ? e : (e.game || e.title || '');
      const g = gameByRef(ref);
      return { name: g ? g.title : ref, image: (typeof e === 'object' && e.image) || (g && (g.banner || g.cover)) || '', comment: typeof e === 'object' ? (e.comment || '') : '', titres: [], ok: (typeof e === 'object' && yes(e.fait)) || isDone(g) };
    }).filter((r) => r.name);
    const items = [...lic, ...jeux];
    // barre : chaque sous-jeu compte pour 1 ; un objectif sans sous-jeu compte pour 1
    const leaf = (x) => (x.titres.length ? x.titres.length : 1);
    const leafDone = (x) => (x.ok ? leaf(x) : (x.titres.length ? x.titres.filter((t) => t.fait).length : 0));
    const total = items.reduce((a, x) => a + leaf(x), 0);
    const fait = items.reduce((a, x) => a + leafDone(x), 0);
    const pct = total ? Math.round((fait / total) * 100) : 0;
    const chk = (on) => `<span class="ob2-chk${on ? ' on' : ''}" role="checkbox" aria-checked="${on ? 'true' : 'false'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>`;
    const card = (x, k) => {
      const more = x.titres.length;
      const dots = x.titres.length ? `<span class="ob2-dots">${x.titres.map((t) => `<i${t.fait || x.ok ? ' class="on"' : ''}></i>`).join('')}</span>` : '';
      const art = x.image ? img(x.image, 'ob2-img', x.name) : '';
      const list = x.titres.length ? `<ul class="ob2-list">${x.titres.map((t) => `<li class="${t.fait || x.ok ? 'on' : ''}">${chk(t.fait || x.ok)}<span>${esc(t.name)}</span></li>`).join('')}</ul>` : '';
      const inner = `${art}<span class="ob2-shade"></span>${chk(x.ok)}<span class="ob2-ttl"><b>${esc(x.name)}</b>${dots}</span>${more ? '<span class="ob2-chev" aria-hidden="true"></span>' : ''}`;
      return `<div class="ob2-item${x.ok ? ' is-done' : ''}${more ? ' can-open' : ''}" style="--i:${k}">
        ${more ? `<button type="button" class="ob2-card${x.image ? '' : ' noart'}" data-ob2 aria-expanded="false">${inner}</button>` : `<div class="ob2-card${x.image ? '' : ' noart'}">${inner}</div>`}
        ${more ? `<div class="ob2-drop"><div class="ob2-drop-in">${list}</div></div>` : ''}</div>`;
    };
    app.innerHTML = `<section class="avis-panel obj-panel ob2"><div class="sec-head"><h2>Objectifs 2027</h2></div>
      ${total ? `<div class="ob2-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>` : '<p class="empty">Les objectifs 2027 arrivent bientôt.</p>'}
      ${items.length ? `<div class="ob2-grid">${items.map(card).join('')}</div>` : ''}</section>`;
  }

  /* ---------- statistiques ---------- */
  const MONTHS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];
  const hrows = (items, max) => items.map(([label, n]) => `<div class="hrow"><span class="t" title="${esc(label)}">${esc(label)}</span>
    <span class="b"><i style="width:${max ? Math.round((n / max) * 100) : 0}%"></i></span><span class="n">${n}</span></div>`).join('');
  const vcols = (items) => {
    const max = Math.max(1, ...items.map((x) => x[1]));
    return `<div class="vbars">${items.map(([label, n]) => `<div class="vcol"><b>${n || ''}</b><i style="height:${n ? Math.max(4, Math.round((n / max) * 110)) : 2}px"></i><span>${esc(label)}</span></div>`).join('')}</div>`;
  };
  const tile = (v, l, s) => `<div class="tile"><div class="v">${v}</div><div class="l">${l}</div>${s ? `<div class="s">${s}</div>` : ''}</div>`;

  function renderStats(year) {
    const done = games.filter((g) => g.status === 'Complété' || g.status === 'Dropped');
    const years = [...new Set(done.filter((g) => g.end_date).map((g) => g.end_date.slice(0, 4)))].filter((y) => y !== '2023').sort().reverse(); // l'année 2023 n'est pas affichée dans les stats
    if (year !== 'Tous' && !years.includes(year)) year = 'Tous';
    const sel = year === 'Tous' ? done : done.filter((g) => (g.end_date || '').slice(0, 4) === year);
    const comp = sel.filter((g) => g.status === 'Complété');
    const drop = sel.filter((g) => g.status === 'Dropped');
    const noted = sel.filter(hasNote);
    const m = avg(noted.map((g) => g.note));
    const timed = (year === 'Tous' ? games : sel).filter((g) => typeof g.playtime === 'number' && g.playtime > 0);
    const hours = timed.reduce((a, g) => a + g.playtime, 0);
    const replays = sel.reduce((a, g) => a + (Number(g.replays) > 0 ? Number(g.replays) : 0), 0);

    const chips = ['Tous', ...years].map((y) => `<a class="chip${y === year ? ' on' : ''}" href="#/stats/${y}">${y}</a>`).join('');
    const tiles = [
      tile(comp.length, 'Jeux terminés'),
      tile(drop.length, 'Jeux abandonnés'),
      tile(m !== null ? fmt1(m) : 'N/A', 'Note moyenne', noted.length ? `sur ${noted.length} jeux notés` : ''),
      tile(timed.length ? `${Math.round(hours)} h` : 'N/A', 'Heures de jeu', timed.length ? `sur ${timed.length} jeux avec durée` : ''),
      replays ? tile(replays, 'Rejeux') : ''
    ].join('');

    const dist = [];
    for (let n = 10; n >= 1; n--) dist.push([String(n), noted.filter((g) => Math.round(g.note) === n).length]);
    const distMax = Math.max(1, ...dist.map((x) => x[1]));

    let time;
    if (year === 'Tous') {
      const ys = [...years].reverse().map((y) => [y, done.filter((g) => (g.end_date || '').slice(0, 4) === y && g.status === 'Complété').length]);
      time = { title: 'Jeux terminés par année', html: vcols(ys) };
    } else {
      const ms = MONTHS.map((l, i) => [l, comp.filter((g) => g.end_date && Number(g.end_date.slice(5, 7)) === i + 1).length]);
      time = { title: `Jeux terminés par mois en ${year}`, html: vcols(ms) };
    }

    const gc = new Map();
    sel.forEach((g) => toList(g.genre).forEach((x) => gc.set(x, (gc.get(x) || 0) + 1)));
    const genres = [...gc.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8);

    const solo = sel.filter((g) => String(g.mode).toLowerCase() === 'solo').length;
    const multi = sel.filter((g) => String(g.mode).toLowerCase() === 'multi').length;

    const longest = timed.slice().sort((a, b) => b.playtime - a.playtime).slice(0, 5);
    const best = noted.filter((g) => g.note >= 10).length;
    const topNotes = noted.slice().sort((a, b) => b.note - a.note || String(b.end_date || '').localeCompare(String(a.end_date || ''))).slice(0, 5);
    const pc = new Map();
    sel.forEach((g) => toList(g.platform).forEach((x) => pc.set(x, (pc.get(x) || 0) + 1)));
    const plats = [...pc.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 6);
    const perYear = year === 'Tous' && years.length ? Math.round(comp.length / years.length) : 0;

    app.innerHTML = `<div class="sec-head"><h2>Statistiques</h2></div>
      <div class="filters">${chips}</div>
      ${sel.length ? `<div class="tiles">${tiles}</div>
      <div class="panels">
        <div class="pcol">
        <div class="panel"><h3>${time.title}</h3>${time.html}${perYear ? `<p class="hint">En moyenne ${perYear} jeux terminés par an</p>` : ''}</div>
        <div class="panel"><h3>Les plus longs</h3>${longest.length ? `<ol class="rank-list">${longest.map((g) => `<li><a href="#/jeu/${encodeURIComponent(g.slug)}">${esc(g.title)}</a><span>${esc(String(g.playtime).replace('.', ','))} h</span></li>`).join('')}</ol>` : '<p class="empty">Aucune durée renseignée.</p>'}
          ${solo + multi ? `<p class="hint">Solo : ${solo} · Multi : ${multi}</p>` : ''}</div>
        </div><div class="pcol">
        <div class="panel"><h3>Répartition des notes</h3>${noted.length ? hrows(dist, distMax) : '<p class="empty">Aucune note.</p>'}
          ${best ? `<p class="hint">${best} jeu${best > 1 ? 'x' : ''} noté${best > 1 ? 's' : ''} 10 / 10</p>` : ''}</div>
        <div class="panel"><h3>Plateformes</h3>${plats.length ? hrows(plats, plats[0][1]) : '<p class="empty">Aucune plateforme renseignée.</p>'}</div>
        </div><div class="pcol">
        <div class="panel"><h3>Genres les plus joués</h3>${genres.length ? hrows(genres, genres[0][1]) : '<p class="empty">Aucun genre renseigné.</p>'}</div>
        <div class="panel"><h3>Les mieux notés</h3>${topNotes.length ? `<ol class="rank-list">${topNotes.map((g) => `<li><a href="#/jeu/${encodeURIComponent(g.slug)}">${esc(g.title)}</a><span>${esc(noteText(g))} / 10</span></li>`).join('')}</ol>` : '<p class="empty">Aucune note.</p>'}</div>
        </div>
      </div>` : '<p class="empty">Aucun jeu terminé pour cette période.</p>'}`;
  }

  /* ---------- aperçu (fenêtre) ---------- */
  function openModal(slug) {
    const g = games.find((x) => x.slug === slug);
    if (!g) return;
    const banner = g.banner || g.cover;
    const showBar = g.status !== 'Pas lancé' && g.status !== 'En attente de sortie' && g.completion !== 'Endless' && g.status !== 'Endless';
    modal.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(g.title)}">
      <button class="close" data-close aria-label="Fermer">×</button>
      ${banner ? img(banner, 'banner', g.title) : `<div class="banner ph">${esc(g.title)}</div>`}
      <div class="inner">
        <div class="m-head"><div><h2>${esc(g.title)}</h2>${badge(g.status)}</div>
          <a class="m-link" href="#/jeu/${encodeURIComponent(g.slug)}" data-close>${(Array.isArray(g.blocks) && g.blocks.length) ? 'Voir l’avis' : 'Détails'} ›</a></div>
        ${showBar ? progressBar(g) : '<div style="height:14px"></div>'}
        ${facts(g, false)}
      </div></div>`;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    document.documentElement.classList.add('modal-lock'); // téléphone : la page derrière ne défile plus
    markTrunc(modal);
    modal.querySelector('.close').focus();
  }
  function closeModal() { modal.hidden = true; modal.innerHTML = ''; document.body.style.overflow = ''; document.documentElement.classList.remove('modal-lock'); }
  // téléphone : tant que la fenêtre d'un jeu est ouverte, un glissé ne fait ni défiler la page derrière ni bouger la barre du navigateur
  modal.addEventListener('touchmove', (e) => {
    if (modal.hidden) return;
    const sh = modal.querySelector('.sheet');
    if (!sh || !sh.contains(e.target) || sh.scrollHeight <= sh.clientHeight + 1) e.preventDefault();
  }, { passive: false });

  /* ---------- visionneuse d'images ---------- */
  const lb = document.getElementById('lightbox');
  const lbImg = lb.querySelector('img');
  const lbCount = lb.querySelector('.lb-count');
  let lbList = [];
  let lbIdx = 0;
  function lbShow() {
    lbImg.src = lbList[lbIdx];
    lbCount.textContent = lbList.length > 1 ? `${lbIdx + 1} / ${lbList.length}` : '';
    lb.classList.toggle('single', lbList.length < 2);
  }
  function openLb(el) {
    const all = Array.from(document.querySelectorAll('.content img:not(.gclone)'));
    lbList = all.map((i) => i.currentSrc || i.src);
    lbIdx = all.indexOf(el);
    if (lbIdx < 0) { const u = el.currentSrc || el.src; lbIdx = Math.max(0, lbList.indexOf(u)); }
    lbShow();
    lb.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function closeLb() { lb.hidden = true; lbImg.removeAttribute('src'); document.body.style.overflow = ''; }
  function stepLb(d) { lbIdx = (lbIdx + d + lbList.length) % lbList.length; lbShow(); }

  /* ---------- routage ---------- */
  document.addEventListener('scroll', (e) => {
    const c = e.target;
    if (!c.classList || !c.classList.contains('carousel')) return;
    const wrap = c.closest('.car-wrap');
    if (!(c._skipUntil && performance.now() < c._skipUntil)) { c.classList.add('moving'); clearTimeout(c._mt); c._mt = setTimeout(() => c.classList.remove('moving'), 100); }
    if (c.dataset.loop) { clearTimeout(c._lt); c._lt = setTimeout(() => fixLoop(c), 140); }
    if (wrap && !c.dataset.loop) { wrap.dataset.start = c.scrollLeft < 4 ? '1' : '0'; wrap.dataset.end = c.scrollLeft + c.clientWidth >= c.scrollWidth - 4 ? '1' : '0'; }
    const dots = c.closest('section').querySelectorAll('.dots i');
    if (!dots.length) return;
    const card = c.firstElementChild;
    const step = card ? card.getBoundingClientRect().width + 10 : 1;
    const idx = c.dataset.loop ? ((Math.round(c.scrollLeft / step) - +c.dataset.n) % dots.length + dots.length) % dots.length : Math.min(dots.length - 1, Math.round(c.scrollLeft / step));
    dots.forEach((d, i) => d.classList.toggle('on', i === idx));
  }, true);
  const enterPage = () => { app.classList.remove('enter'); if (/^#?\/?$/.test(location.hash)) return; void app.offsetWidth; app.classList.add('enter'); };
  const scrollPos = {};
  let lastY = 0;
  let currentHash = null;
  let userNav = false;
  let navCount = 0;
  window.addEventListener('scroll', () => { lastY = window.scrollY; }, { passive: true });
  function route() {
    if (window.innerWidth <= 720 && (location.hash || '').startsWith('#/series')) { location.replace('#/'); return; } // téléphone : pas de page Séries
    if (currentHash !== null) scrollPos[currentHash] = lastY;
    const restoreY = !userNav && scrollPos[location.hash || '#/'] ? scrollPos[location.hash || '#/'] : 0;
    userNav = false;
    currentHash = location.hash || '#/';
    navCount += 1;
    track();
    closeModal();
    closeLb();
    app.style.minHeight = '';
    const h = location.hash || '#/';
    document.title = 'La-Li-Lu-Le-Log';
    const navKey = h.startsWith('#/avis') ? 'avis' : h.startsWith('#/goty') ? 'goty' : h.startsWith('#/series') ? 'series'
      : h.startsWith('#/2027') ? '2027' : h.startsWith('#/stats') ? 'stats' : (h === '#/' || h === '') ? 'home' : '';
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === navKey));
    document.body.classList.toggle('gotyyear', /^#\/goty\/./.test(h));
    document.body.classList.toggle('gamepage', h.startsWith('#/jeu/') || /^#\/goty\/./.test(h));
    if (h.startsWith('#/recherche/')) {
      const q = decodeURIComponent(h.slice(12));
      if (document.activeElement !== searchInput && searchInput.value.trim() !== q) searchInput.value = q;
      document.body.classList.remove('avispage'); document.body.classList.remove('home');
      renderSearch(q);
      window.scrollTo({ top: restoreY, left: 0, behavior: 'instant' });
      enterPage();
      return;
    }
    document.body.classList.toggle('avispage', h.startsWith('#/avis'));
    document.body.classList.toggle('home', !/^#\/(jeu|avis|goty|series|stats|recherche|2027)/.test(h));
    if (document.activeElement !== searchInput && searchInput.value) searchInput.value = '';
    if (h.startsWith('#/jeu/')) renderGame(decodeURIComponent(h.slice(6)));
    else if (h.startsWith('#/avis')) { avisExpanded = false; renderAvis(); }
    else if (h.startsWith('#/goty')) { const gy = decodeURIComponent(h.slice(7)); if (gy) renderGoty(gy); else renderGotyIndex(); }
    else if (h.startsWith('#/series')) renderSeries();
    else if (h.startsWith('#/2027')) renderObjectifs();
    else if (h.startsWith('#/stats')) renderStats(decodeURIComponent(h.slice(8)) || 'Tous');
    else renderHome();
    window.scrollTo({ top: restoreY, left: 0, behavior: 'instant' });
    lastY = restoreY;
    enterPage();
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-allavis]')) { avisStatus = 'Complété'; }
    const cn = e.target.closest('[data-car]');
    if (cn) { const c = cn.closest('section').querySelector('.carousel'); if (c) { const f = c.firstElementChild; const st = f ? f.getBoundingClientRect().width + 18 : c.clientWidth; const k = Math.max(1, Math.floor(c.clientWidth / st)); c.scrollBy({ left: Number(cn.dataset.car) * st * k, behavior: 'smooth' }); } return; }
    const nl = e.target.closest('a[href^="#/"]');
    if (nl && !nl.hasAttribute('data-back')) userNav = true;
    const bk = e.target.closest('[data-back]');
    if (bk && navCount > 1) { e.preventDefault(); history.back(); return; }
    if (!lb.hidden) {
      if (e.target.closest('.lb-prev')) { stepLb(-1); return; }
      if (e.target.closest('.lb-next')) { stepLb(1); return; }
      if (e.target.closest('.lb-close') || e.target === lb) { closeLb(); return; }
      return;
    }
    const zoom = e.target.closest('.content img');
    if (zoom) { openLb(zoom); return; }
    const open = e.target.closest('[data-open]');
    if (open) { openModal(open.dataset.open); return; }
    if (e.target.closest('[data-close]') || e.target === modal) { closeModal(); return; }
    if (e.target.closest('[data-series-close]')) { const prev = openSeriesIdx; openSeriesIdx = -1; placeSeriesPanel(true, prev); return; }
    const st = e.target.closest('.stile');
    if (st) { const i = +st.dataset.series; openSeriesIdx = openSeriesIdx === i ? -1 : i; placeSeriesPanel(true, i); return; }
    document.querySelectorAll('.fold.open,.dd.open').forEach((f) => { if (!f.contains(e.target)) f.classList.remove('open'); });
    const opt = e.target.closest('[data-dd]');
    if (opt) {
      const v = opt.dataset.value; const w = opt.dataset.which;
      keepScroll(() => {
        if (opt.dataset.dd === 'size') { avisSize = v; renderAvis(); }
        else if (opt.dataset.dd === 'sort') { if (w === 'avis') { avisSort = v; avisExpanded = false; renderAvis(); } else { homeSort = v; renderHome(); } }
        else if (opt.dataset.dd === 'note') { const o = NOTE_OPTS.find((x) => x.v === v) || NOTE_OPTS[0]; avisMin = o.min; avisMax = o.max; avisExpanded = false; renderAvis(); }
        else { if (w === 'genre') avisGenre = v; if (w === 'year') avisYear = v; avisExpanded = false; renderAvis(); }
      });
      return;
    }
    const mb = e.target.closest('[data-more]');
    if (mb) {
      const pl = mb.closest('.more-row').previousElementSibling;
      const open = pl.classList.toggle('collapsed') === false;
      mb.textContent = open ? 'Voir moins' : 'Voir plus';
      return;
    }
    const ob2 = e.target.closest('[data-ob2]');
    if (ob2) {
      const it = ob2.closest('.ob2-item'); const grid = it.parentElement; const wasOpen = it.classList.contains('open');
      const y0 = it.getBoundingClientRect().top;
      grid.querySelectorAll('.ob2-panel').forEach((pn) => pn.remove());
      grid.querySelectorAll('.ob2-item.open').forEach((o) => { o.classList.remove('open'); const ob = o.querySelector('[data-ob2]'); if (ob) ob.setAttribute('aria-expanded', 'false'); });
      if (!wasOpen) {
        it.classList.add('open'); ob2.setAttribute('aria-expanded', 'true');
        const top = it.offsetTop; let last = it; let n = it.nextElementSibling;
        while (n && n.classList.contains('ob2-item') && n.offsetTop === top) { last = n; n = n.nextElementSibling; }
        const pn = document.createElement('div'); pn.className = 'ob2-panel'; pn.innerHTML = it.querySelector('.ob2-drop-in').innerHTML; last.after(pn);
      }
      const dy = it.getBoundingClientRect().top - y0; if (dy) window.scrollBy(0, dy); // la carte cliquée reste sous le doigt
      return;
    }
    const osr = e.target.closest('[data-oseries]');
    if (osr) openSeriesName = osr.dataset.oseries;
    const ft = e.target.closest('[data-fold]');
    if (ft) { const box = ft.closest('.fold,.dd'); const on = box.classList.toggle('open'); ft.setAttribute('aria-expanded', on); return; }
    const more = e.target.closest('[data-avis-more]');
    if (more) { avisExpanded = !avisExpanded; keepScroll(() => updateAvisResults()); if (!avisExpanded) { const rb = document.getElementById('avis-results'); if (rb) rb.scrollIntoView({ block: 'start', behavior: 'smooth' }); } return; }
    const f = e.target.closest('[data-filter]');
    if (f && f.dataset.filter === 'home-status') {
      const s0 = document.querySelector('section.statut'); const t0 = s0 ? s0.getBoundingClientRect().top : null;
      const y0 = window.scrollY; const a0 = s0 ? t0 + y0 : null; // position de la section dans la page, avant le changement
      app.style.minHeight = app.offsetHeight + 'px'; // le temps du changement : la page ne rétrécit pas d'un coup
      homeStatus = f.dataset.value; renderHome();
      app.style.minHeight = '';
      const s1 = document.querySelector('section.statut');
      if (a0 !== null && s1) {
        const a1 = s1.getBoundingClientRect().top + window.scrollY;
        const target = y0 + (a1 - a0);
        // juste la hauteur utile pour que la section reste à la même place à l'écran (plus de grand vide en bas)
        const need = target + window.innerHeight - document.documentElement.scrollHeight;
        if (need > 0) app.style.minHeight = (app.offsetHeight + need) + 'px';
        window.scrollTo({ top: target, left: 0, behavior: 'instant' });
      }
      return;
    }
    if (f) {
      keepScroll(() => {
        if (f.dataset.filter === 'avis-status') { avisStatus = f.dataset.value; avisExpanded = false; renderAvis(); }
        if (f.dataset.filter === 'avis-review') { avisReview = !avisReview; avisExpanded = false; renderAvis(); }
        if (f.dataset.filter === 'avis-year') { avisYear = f.dataset.value; avisExpanded = false; renderAvis(); }
      });
    }
  });
  document.addEventListener('input', (e) => {
    const nm = e.target.closest('[data-notemin]');
    if (nm) { const v = parseFloat(String(nm.value).replace(',', '.')); if (isNaN(v)) { avisMin = 0; avisMax = 10; } else { avisMin = avisMax = Math.max(0, Math.min(10, v)); } updateAvisResults(); return; }
    const r = e.target.closest('[data-range]');
    if (!r) return;
    const v = Number(r.value);
    if (r.dataset.range === 'min') { avisMin = Math.min(v, avisMax); r.value = avisMin; }
    else { avisMax = Math.max(v, avisMin); r.value = avisMax; }
    document.getElementById('range-label').textContent = rangeLabel();
    document.getElementById('range-fill').style.cssText = rangeFill();
    updateAvisResults();
  });

  document.addEventListener('keydown', (e) => {
    if (!lb.hidden) {
      if (e.key === 'Escape') closeLb();
      if (e.key === 'ArrowLeft' && lbList.length > 1) stepLb(-1);
      if (e.key === 'ArrowRight' && lbList.length > 1) stepLb(1);
      return;
    }
    if (e.key === 'Escape' && !modal.hidden) closeModal();
  });
  const suggest = document.getElementById('suggest');
  let sugIdx = -1;
  const hideSuggest = () => { suggest.hidden = true; suggest.innerHTML = ''; sugIdx = -1; };
  function showSuggest() {
    const q = searchInput.value.trim();
    if (!q) { hideSuggest(); return; }
    const list = searchGames(q);
    const top = list.slice(0, 7);
    suggest.innerHTML = top.length
      ? top.map((g) => {
        const art = g.banner || g.cover;
        const meta = [g.release_year, g.status !== 'Complété' ? g.status : '', hasNote(g) ? `${noteText(g)} / 10` : ''].filter(Boolean).join(' · ');
        return `<a class="sug" href="#/jeu/${encodeURIComponent(g.slug)}">${art ? img(art, '', '') : '<span class="sug-ph"></span>'}
          <span class="sug-t"><b>${esc(g.title)}</b><small>${esc(meta)}</small></span></a>`;
      }).join('') + (list.length > top.length ? `<a class="sug more" href="#/recherche/${encodeURIComponent(q)}">Voir les ${list.length} résultats</a>` : '')
      : `<div class="sug none">Aucun jeu trouvé</div>`;
    suggest.hidden = false;
    sugIdx = -1;
  }
  const toTop = document.createElement('button');
  toTop.type = 'button'; toTop.className = 'totop'; toTop.setAttribute('aria-label', 'Haut de page'); toTop.innerHTML = '<span aria-hidden="true"></span>';
  document.body.appendChild(toTop);
  const syncTop = () => toTop.classList.toggle('show', window.scrollY > 700 && /^#\/(avis|goty|series|stats)?/.test(location.hash) && !/^#\/jeu\//.test(location.hash));
  window.addEventListener('scroll', syncTop, { passive: true });
  window.addEventListener('hashchange', syncTop);
  toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  searchInput.addEventListener('input', showSuggest);
  searchInput.addEventListener('focus', showSuggest);
  searchInput.addEventListener('keydown', (e) => {
    const items = Array.from(suggest.querySelectorAll('a.sug'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!items.length) return;
      e.preventDefault();
      sugIdx = (sugIdx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      items.forEach((a, i) => a.classList.toggle('active', i === sugIdx));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const q = searchInput.value.trim();
      if (sugIdx >= 0 && items[sugIdx]) { location.hash = items[sugIdx].getAttribute('href'); }
      else if (q) location.hash = '#/recherche/' + encodeURIComponent(q);
      hideSuggest();
      searchInput.blur();
    } else if (e.key === 'Escape') {
      if (!suggest.hidden) hideSuggest(); else { searchInput.value = ''; }
      searchInput.blur();
    }
  });
  suggest.addEventListener('click', (e) => { if (e.target.closest('a.sug')) { hideSuggest(); searchInput.value = ''; } });
  document.addEventListener('click', (e) => { if (!e.target.closest('.search')) hideSuggest(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && !/^(input|textarea|select)$/i.test((e.target.tagName || '')) && lb.hidden && modal.hidden) { e.preventDefault(); searchInput.focus(); }
  });
  (function () {
    const a = document.getElementById('twitter-link');
    const h = TWITTER.trim().replace(/^@/, '');
    if (!a || !h) return;
    a.href = 'https://x.com/' + encodeURIComponent(h);
    document.getElementById('twitter-label').textContent = '@' + h;
    a.hidden = false;
  })();
  // écran de chargement : on attend la bannière, l'avatar et les images visibles (max 5 s) avant d'afficher le site
  function hideBoot() {
    const boot = document.getElementById('boot'); if (!boot) return;
    const vh = window.innerHeight * 1.6;
    const imgs = [...document.querySelectorAll('#app img, .top img')].filter((im) => im.getBoundingClientRect().top < vh);
    if (bannerPre.src) imgs.push(bannerPre);
    const wait = imgs.map((im) => (im.complete && im.naturalWidth ? Promise.resolve() : new Promise((r) => { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); })));
    const decode = imgs.map((im) => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()));
    const done = () => { document.querySelectorAll('.pcard[data-t]').forEach(() => {}); boot.classList.add('off'); setTimeout(() => boot.remove(), 450); };
    Promise.race([Promise.all(wait).then(() => Promise.all(decode)), new Promise((r) => setTimeout(r, 5000))]).then(() => setTimeout(done, 150));
  }
  window.addEventListener('hashchange', route);

  Promise.all([
    fetch('games.json').then((r) => r.json()),
    fetch('goty.json').then((r) => (r.ok ? r.json() : [])).catch(() => []),
    fetch('profile.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
    fetch('objectifs.json').then((r) => (r.ok ? r.json() : [])).catch(() => [])
  ])
    .then(([data, goty, prof, obj]) => { objData = Array.isArray(obj) ? obj : []; profile = prof || {}; applyTint(profile.banner); games = data.filter((g) => g && g.title); games.forEach((g) => { if (g.status === 'DEMO') g.status = 'Demo'; }); gotyData = Array.isArray(goty) ? goty : []; route(); hideBoot(); })
    .catch(() => { const b = document.getElementById('boot'); if (b) b.remove(); app.innerHTML = '<p class="empty">Impossible de charger les jeux. Vérifie que le site est bien en ligne sur GitHub Pages.</p>'; });

  /* ---------- lecteur de musique (ordinateur uniquement) ---------- */
  (function initPlayer() {
    if (!window.matchMedia('(min-width:721px)').matches) return;
    let pref = null; try { pref = localStorage.getItem('mp'); } catch (e) { /* ignoré */ }
    const box = document.createElement('div');
    box.id = 'mp'; box.setAttribute('role', 'button'); box.setAttribute('tabindex', '0');
    box.setAttribute('aria-label', 'Musique : lecture / pause'); box.title = 'Peace Reload — clic pour pause / lecture';
    box.innerHTML = '<img class="mp-pause" src="assets/player-pause.png" alt=""><img class="mp-play" src="assets/player-play.png" alt=""><span class="mp-time">00:00</span>';
    document.body.appendChild(box);
    const au = new Audio('assets/peace-reload.mp3'); au.loop = true; au.volume = 0.12; au.preload = 'auto';
    const tEl = box.querySelector('.mp-time');
    const two = (n) => String(n).padStart(2, '0');
    au.addEventListener('timeupdate', () => { const t = Math.floor(au.currentTime); tEl.textContent = two(Math.floor(t / 60)) + ':' + two(t % 60); });
    au.addEventListener('play', () => box.classList.add('playing'));
    au.addEventListener('pause', () => box.classList.remove('playing'));
    const save = (v) => { try { localStorage.setItem('mp', v); } catch (e) { /* ignoré */ } };
    const toggle = () => { if (au.paused) { save('on'); au.play().catch(() => {}); } else { save('off'); au.pause(); } };
    box.addEventListener('click', toggle);
    box.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
    if (pref !== 'off') {
      au.play().catch(() => {
        const first = (e) => {
          if (box.contains(e.target)) return;
          document.removeEventListener('pointerdown', first, true); document.removeEventListener('keydown', first, true);
          if (au.paused && pref !== 'off') au.play().catch(() => {});
        };
        document.addEventListener('pointerdown', first, true); document.addEventListener('keydown', first, true);
      });
    }
  })();
})();
