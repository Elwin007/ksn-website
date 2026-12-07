/* KSN Events — shared helpers, header, footer and ticket drawing */
(function () {
  var S = window.SITE;
  var KSN = window.KSN = {};

  /* ---------- small helpers ---------- */
  KSN.$ = function (sel, root) { return (root || document).querySelector(sel); };
  KSN.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  KSN.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  KSN.money = function (n) { return S.currency + ' ' + Math.round(n).toLocaleString('en-US'); };
  KSN.param = function (k) { return new URLSearchParams(location.search).get(k); };
  KSN.slug = function (s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'event'; };
  function rawSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  KSN.store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set: function (k, v) {
      var ok = rawSet(k, v);
      // the signed-in organizer ("ksn-organizer") is also kept in the organizer accounts list
      if (ok && k === 'ksn-organizer' && v) KSN.saveAccount(v);
      // any change to an organizer's info is carried to their events, cash-outs and every other copy at once
      if (ok && (k === 'ksn-organizer' || k === 'ksn-accounts') && KSN.repairOrganizerData) { KSN.repairOrganizerData(); KSN.changed(); }
      return ok;
    }
  };

  /* ---------- organizer accounts ("ksn-accounts") ----------
     Every organizer who signs up is stored here; only these accounts can log in.
     LOCAL STAND-IN: this list lives in the browser until the online database (Supabase) is connected. */
  /* organizer emails must be Gmail addresses (name@gmail.com) */
  KSN.isGmail = function (email) { return /^[a-z0-9](?:[a-z0-9.+_-]*[a-z0-9])?@gmail\.com$/i.test(String(email || '').trim()); };
  KSN.newId = function () { return 'acc-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  KSN.accounts = function () { return KSN.store.get('ksn-accounts', []); };
  var digits = function (s) { return String(s || '').replace(/\D/g, '').replace(/^250/, '0'); };
  KSN.findAccount = function (login) {
    var l = String(login || '').trim().toLowerCase(), d = digits(login);
    return KSN.accounts().filter(function (a) {
      return (a.email && a.email.toLowerCase() === l) || (d.length >= 9 && a.phone && digits(a.phone) === d);
    })[0] || null;
  };
  KSN.handleOf = function (a) { return a ? (a.handle || KSN.slug(a.brand || a.name || 'organizer').replace(/-/g, '')) : ''; };
  /* KSN Events itself, for events the owner creates from the owner dashboard (not a login account).
     Its username "ksn" is reserved (no organizer can take it) and it shows the red KSN tick instead of the blue one. */
  KSN.OWNER_ORG = { id: 'ksn-owner', name: 'KSN Events', handle: 'ksn', brand: 'ksn', official: true, verified: '2026-12-07', avatar: 'assets/apple-touch-icon.png', bio: 'Events organized by KSN Events, Kigali.' };
  KSN.isOwnerEvent = function (e) { return !!e && e.ownerId === KSN.OWNER_ORG.id; };
  KSN.findByHandle = function (h) {
    h = String(h || '').replace(/^@/, '').toLowerCase();
    if (h === KSN.OWNER_ORG.handle) return KSN.OWNER_ORG;
    return KSN.accounts().filter(function (a) { return KSN.handleOf(a).toLowerCase() === h; })[0] || null;
  };
  KSN.saveAccount = function (acc, ownerSetsVerified) {
    if (!acc) return;
    if (!acc.id) acc.id = KSN.newId();
    var list = KSN.accounts(), i = -1;
    list.forEach(function (a, n) { if (a.id === acc.id) i = n; });
    // the blue tick is given only by the KSN owner (owner dashboard): an organizer saving their own profile keeps whatever is stored
    if (!ownerSetsVerified) {
      acc = Object.assign({}, acc);
      if (i >= 0 && list[i].verified) acc.verified = list[i].verified; else delete acc.verified;
    }
    if (i >= 0) list[i] = acc; else list.push(acc);
    if (!rawSet('ksn-accounts', list)) { var slim = Object.assign({}, acc, { avatar: '', cover: '' }); if (i >= 0) list[i] = slim; else list[list.length - 1] = slim; rawSet('ksn-accounts', list); }
  };
  /* ---------- verified organizers (blue tick) ----------
     The owner verifies an organizer in admin.html; the tick then shows next to their name on the event page,
     their public profile and their dashboard. acc.verified = date it was given. */
  KSN.isVerified = function (acc) { return !!(acc && acc.verified); };
  KSN.setVerified = function (id, on) {
    var acc = KSN.accounts().filter(function (a) { return a.id === id; })[0];
    if (!acc) return false;
    acc = Object.assign({}, acc);
    if (on) acc.verified = new Date().toISOString(); else delete acc.verified;
    KSN.saveAccount(acc, true);
    var me = KSN.store.get('ksn-organizer', null);   // keep the signed-in copy in step
    if (me && me.id === id) { if (on) me.verified = acc.verified; else delete me.verified; rawSet('ksn-organizer', me); }
    KSN.changed && KSN.changed();
    return true;
  };
  KSN.tickHTML = function (acc, size) {
    if (!KSN.isVerified(acc)) return '';
    var s = size || 18, official = !!acc.official, label = official ? 'Official KSN Events' : 'Verified organizer';
    return '<span class="v-tick' + (official ? ' v-tick-ksn' : '') + '" title="' + label + '" role="img" aria-label="' + label + '">' +
      '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path fill="' + (official ? '#C60B22' : '#1D9BF0') + '" d="M22.5 12c0-1.6-.9-3-2.2-3.7.5-1.4.2-3-.9-4.1-1.1-1.1-2.7-1.4-4.1-.9C14.6 2 13.3 1.2 12 1.2S9.4 2 8.7 3.3c-1.4-.5-3-.2-4.1.9-1.1 1.1-1.4 2.7-.9 4.1C2.4 9 1.5 10.4 1.5 12s.9 3 2.2 3.7c-.5 1.4-.2 3 .9 4.1 1.1 1.1 2.7 1.4 4.1.9.7 1.3 2 2.1 3.3 2.1s2.6-.8 3.3-2.1c1.4.5 3 .2 4.1-.9 1.1-1.1 1.4-2.7.9-4.1 1.3-.7 2.2-2.1 2.2-3.7z"/>' +
      '<path fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" d="M7.8 12.3l2.8 2.8 5.6-6"/></svg></span>';
  };
  KSN.removeAccount = function (id) { rawSet('ksn-accounts', KSN.accounts().filter(function (a) { return a.id !== id; })); };

  /* ---------- delete everywhere ----------
     Deleting an event or an account removes everything that belongs to it, so it disappears from every page
     (home, event page, checkout, organizer dashboard, owner dashboard) and from every open tab. */
  KSN.deleteEvents = function (ids) {
    ids = [].concat(ids || []).filter(Boolean);
    if (!ids.length) return { events: 0, orders: 0 };
    var has = function (id) { return ids.indexOf(id) >= 0; };
    var evs = KSN.store.get('ksn-my-events', []), keep = evs.filter(function (e) { return !has(e.id); });
    var ords = KSN.store.get('ksn-orders', []), keepO = ords.filter(function (o) { return !has(o.eventId); });   // its ticket sales
    var hid = KSN.store.get('ksn-hidden-events', []), keepH = hid.filter(function (id) { return !has(id); });   // its "hidden" flag
    rawSet('ksn-my-events', keep);
    if (keepO.length !== ords.length) rawSet('ksn-orders', keepO);
    if (keepH.length !== hid.length) rawSet('ksn-hidden-events', keepH);
    var tks = KSN.store.get('ksn-tickets', []), keepT = tks.filter(function (t) { return !has(t.eventId); });   // its tickets
    if (keepT.length !== tks.length) rawSet('ksn-tickets', keepT);
    if (KSN.changed) KSN.changed();
    return { events: evs.length - keep.length, orders: ords.length - keepO.length };
  };
  KSN.deleteAccountEverywhere = function (acc) {
    if (!acc) return null;
    // their events (and those events' sales), their cash-out requests, their account and their notification state
    var ids = KSN.store.get('ksn-my-events', []).filter(function (e) { return KSN.ownsEvent(acc, e); }).map(function (e) { return e.id; });
    var res = KSN.deleteEvents(ids);
    var pays = KSN.store.get('ksn-payouts', []), keepP = pays.filter(function (p) { return !KSN.ownsPayout(acc, p); });
    if (keepP.length !== pays.length) rawSet('ksn-payouts', keepP);
    if (acc.id) KSN.removeAccount(acc.id);
    try {
      [KSN.myKey(acc, 'ksn-notif-seen'), KSN.myKey(acc, 'ksn-notif-read')].forEach(function (k) { localStorage.removeItem(k); });
      ['ksn-organizer', 'ksn-last-account'].forEach(function (k) { var s = KSN.store.get(k, null); if (s && s.id === acc.id) localStorage.removeItem(k); });
    } catch (e) {}
    if (KSN.changed) KSN.changed();
    return { events: res ? res.events : 0, orders: res ? res.orders : 0, payouts: pays.length - keepP.length };
  };
  // bring accounts made before this list existed into it
  (function migrate() {
    ['ksn-organizer', 'ksn-last-account'].forEach(function (k) {
      var a = KSN.store.get(k, null);
      if (!a) return;
      var had = !!a.id;
      if (!had) { var same = KSN.findAccount(a.email) || KSN.findAccount(a.phone); a.id = same ? same.id : KSN.newId(); rawSet(k, a); }
      if (!KSN.accounts().some(function (x) { return x.id === a.id; })) KSN.saveAccount(a);
    });
    // give the signed-in organizer's older events / cash-outs their owner id
    var me = KSN.store.get('ksn-organizer', null);
    if (me && me.id) {
      var evs = KSN.store.get('ksn-my-events', []), changed = false;
      evs.forEach(function (e) {
        var o = (e.organizer || '').toLowerCase();
        if (!e.ownerId && o && (o === String(me.brand || '').toLowerCase() || o === KSN.handleOf(me).toLowerCase())) { e.ownerId = me.id; changed = true; }
      });
      if (changed) rawSet('ksn-my-events', evs);
      var pays = KSN.store.get('ksn-payouts', []), pc = false;
      pays.forEach(function (p) { if (!p.ownerId && p.owner === KSN.handleOf(me)) { p.ownerId = me.id; pc = true; } });
      if (pc) rawSet('ksn-payouts', pays);
    }
  })();
  /* ---------- organizer data check & safe repair (runs on every page load) ----------
     The organizer accounts list ("ksn-accounts") is the source of truth. This keeps every other copy and link
     consistent with it. It never deletes accounts or events; it only clears leftovers that belong to nothing
     (sales of deleted events, cash-outs of deleted accounts). Problems it cannot fix are reported by KSN.auditOrganizers(). */
  KSN.repairOrganizerData = function () {
    var list = KSN.accounts(), dirty = false, used = {};
    var evs = KSN.store.get('ksn-my-events', []), evDirty = false;
    var pays = KSN.store.get('ksn-payouts', []), payDirty = false;
    list.forEach(function (a) {
      var before = JSON.stringify(a);
      if (!a.id) a.id = KSN.newId();
      ['name', 'brand', 'email', 'phone', 'bio', 'handle'].forEach(function (k) { if (typeof a[k] === 'string') a[k] = a[k].trim(); });
      if (a.email) a.email = a.email.toLowerCase();
      // every name this organizer has been known by (to relink older events / cash-outs)
      var known = [a.handle, a.brand, a.name, KSN.handleOf(a)].filter(Boolean).map(function (s) { return String(s).toLowerCase(); });
      // username: lowercase letters, numbers, dots, underscores; 3–30 long; unique
      var h = String(a.handle || KSN.handleOf(a)).replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._]/g, '');
      if (h.length < 3) h = (h + 'organizer').slice(0, Math.max(3, h.length + 9));
      h = h.slice(0, 30);
      var base = h, n = 2; while (used[h]) { h = base.slice(0, 28) + n++; }
      used[h] = 1;
      a.handle = h; a.brand = h;                       // the username is the organizer name shown on events
      if (!a.joined) a.joined = new Date().toISOString();
      // link events / cash-outs that have no owner yet but carry one of this organizer's names
      evs.forEach(function (e) {
        if (!e.ownerId && known.indexOf(String(e.organizer || '').toLowerCase()) >= 0) { e.ownerId = a.id; evDirty = true; }
        if (e.ownerId === a.id && e.organizer !== h) { e.organizer = h; evDirty = true; }
      });
      pays.forEach(function (p) {
        if (!p.ownerId && known.indexOf(String(p.owner || '').toLowerCase()) >= 0) { p.ownerId = a.id; payDirty = true; }
        if (p.ownerId === a.id && p.owner !== h) { p.owner = h; payDirty = true; }
      });
      if (JSON.stringify(a) !== before) dirty = true;
    });
    if (dirty) rawSet('ksn-accounts', list);
    if (evDirty) rawSet('ksn-my-events', evs);
    if (payDirty) rawSet('ksn-payouts', pays);
    // the signed-in copy and the "remembered for login" copy always match the account record
    ['ksn-organizer', 'ksn-last-account'].forEach(function (k) {
      var c = KSN.store.get(k, null); if (!c || !c.id) return;
      var acc = list.filter(function (a) { return a.id === c.id; })[0];
      if (acc && JSON.stringify(acc) !== JSON.stringify(c)) rawSet(k, acc);
    });
    /* leftovers of deleted events / accounts (e.g. deleted before "delete everywhere" existed):
       sales of events that no longer exist, cash-outs of deleted accounts, "hidden" flags of deleted events */
    var evIds = KSN.store.get('ksn-my-events', []).concat(window.EVENTS || []).map(function (e) { return e.id; });
    var ords = KSN.store.get('ksn-orders', []), keepO = ords.filter(function (o) { return !o.eventId || evIds.indexOf(o.eventId) >= 0; });
    if (keepO.length !== ords.length) rawSet('ksn-orders', keepO);
    var pays2 = KSN.store.get('ksn-payouts', []), keepP = pays2.filter(function (p) { return !p.ownerId || list.some(function (a) { return a.id === p.ownerId; }); });
    if (keepP.length !== pays2.length) rawSet('ksn-payouts', keepP);
    var hid = KSN.store.get('ksn-hidden-events', []), keepH = hid.filter(function (id) { return evIds.indexOf(id) >= 0; });
    if (keepH.length !== hid.length) rawSet('ksn-hidden-events', keepH);
    // notification read-state of accounts that no longer exist
    try {
      Object.keys(localStorage).forEach(function (k) {
        var m = /^ksn-notif-(seen|read):(.+)$/.exec(k);
        if (m && m[2] !== 'anon' && !list.some(function (a) { return a.id === m[2]; })) localStorage.removeItem(k);
      });
    } catch (e) {}
  };
  /* problems that need a person to fix, per account id: { id: ['…', …] } plus orphan events */
  KSN.auditOrganizers = function () {
    var list = KSN.accounts(), out = {}, digits = function (s) { return String(s || '').replace(/\D/g, '').replace(/^250/, '0'); };
    function add(id, msg) { (out[id] = out[id] || []).push(msg); }
    list.forEach(function (a) {
      if (!a.name) add(a.id, 'Full name is missing.');
      if (!a.email) add(a.id, 'Email is missing.');
      else if (!KSN.isGmail(a.email)) add(a.id, 'Email is not a Gmail address (' + a.email + ').');
      if (!a.phone) add(a.id, 'Phone number is missing.');
      else if (digits(a.phone).length < 9) add(a.id, 'Phone number looks invalid (' + a.phone + ').');
      if (!a.pwHash && !a.google) add(a.id, 'No password saved for this account.');
      list.forEach(function (b) {
        if (b.id === a.id) return;
        if (a.email && b.email && a.email === b.email) add(a.id, 'Same email as @' + KSN.handleOf(b) + '.');
        if (a.phone && b.phone && digits(a.phone).length >= 9 && digits(a.phone) === digits(b.phone)) add(a.id, 'Same phone number as @' + KSN.handleOf(b) + '.');
      });
    });
    var orphans = KSN.store.get('ksn-my-events', []).filter(function (e) { return e.ownerId && !KSN.isOwnerEvent(e) && !list.some(function (a) { return a.id === e.ownerId; }); });
    return { byAccount: out, orphanEvents: orphans };
  };
  KSN.repairOrganizerData();

  // a session whose account no longer exists (deleted) is signed out
  (function () {
    var me = KSN.store.get('ksn-organizer', null);
    if (me && me.id && !KSN.accounts().some(function (a) { return a.id === me.id; })) { try { localStorage.removeItem('ksn-organizer'); } catch (e) {} }
  })();
  /* Passwords are only kept as a salted SHA-256 hash. FRONT-END DEMO ONLY:
     real accounts need a server that checks passwords. */
  KSN.hashPassword = function (pw) {
    var text = 'ksn-events:' + pw;
    if (window.crypto && crypto.subtle && window.TextEncoder) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)).then(function (buf) {
        return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      });
    }
    var h = 5381; for (var i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;   // fallback when opened from disk
    return Promise.resolve('d' + (h >>> 0).toString(16));
  };
  KSN.checkPassword = function (account, pw) {
    if (!account || !account.pwHash) return Promise.resolve(true);   // older accounts made before passwords were stored
    return KSN.hashPassword(pw).then(function (h) { return h === account.pwHash; });
  };

  /* Yes / No confirmation box. Resolves true for Yes, false for No / Esc / click outside.
     KSN.confirmBox('Are you sure you want to delete this event?').then(function (yes) { ... }); */
  KSN.confirmBox = function (message, detail) {
    return new Promise(function (resolve) {
      var d = document.createElement('dialog');
      d.className = 'cf-dlg';
      d.setAttribute('aria-labelledby', 'cf-msg');
      d.innerHTML = '<p class="cf-msg" id="cf-msg"></p>' + (detail ? '<p class="cf-detail"></p>' : '') +
        '<div class="cf-btns"><button type="button" class="cf-yes">Yes</button><button type="button" class="cf-no">No</button></div>';
      d.querySelector('.cf-msg').textContent = message;
      if (detail) d.querySelector('.cf-detail').textContent = detail;
      document.body.appendChild(d);
      var done = false;
      function finish(v) { if (done) return; done = true; try { d.close(); } catch (e) {} d.remove(); resolve(v); }
      d.querySelector('.cf-yes').onclick = function () { finish(true); };
      d.querySelector('.cf-no').onclick = function () { finish(false); };
      d.addEventListener('cancel', function (e) { e.preventDefault(); finish(false); });   // Esc
      d.addEventListener('click', function (e) { if (e.target === d) finish(false); });     // click outside
      if (d.showModal) d.showModal(); else d.setAttribute('open', '');
      d.querySelector('.cf-no').focus();   // safe default
    });
  };

  KSN.toast = function (msg) {
    var t = KSN.$('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(KSN._tt); KSN._tt = setTimeout(function () { t.classList.remove('show'); }, 2600);
  };

  /* ---------- dates ---------- */
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  KSN.parseDate = function (iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); };
  KSN.today = function () { var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  KSN.time = function (hhmm) {
    var p = hhmm.split(':'), h = +p[0], m = p[1];
    return ((h % 12) || 12) + ':' + m + ' ' + (h < 12 ? 'AM' : 'PM');
  };
  KSN.dateParts = function (e) {
    var d = KSN.parseDate(e.date);
    return {
      mon: MON[d.getMonth()], day: String(d.getDate()),
      long: DAY[d.getDay()] + ', ' + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(),
      short: DAY[d.getDay()] + ', ' + d.getDate() + ' ' + MON[d.getMonth()],
      ticket: d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear()
    };
  };
  /* ---------- exact start/end of an event ----------
     Event dates and times are Kigali time (CAT, UTC+2, no daylight saving), so the countdown and calendar
     entries are right for every visitor, wherever they are. An end time earlier than the start = next day. */
  var KIGALI_OFFSET = 2;
  function kigali(dateIso, hhmm) {
    var d = String(dateIso).split('-'), t = String(hhmm || '00:00').split(':');
    return new Date(Date.UTC(+d[0], +d[1] - 1, +d[2], +t[0] - KIGALI_OFFSET, +t[1] || 0));
  }
  KSN.eventTimes = function (e) {
    var start = kigali(e.date, e.start), end = kigali(e.endDate || e.date, e.end || e.start);
    if (end <= start) end = new Date(end.getTime() + 864e5);   // e.g. 22:00 → 02:00 ends the next morning
    return { start: start, end: end };
  };
  /* countdown text: "Starts in 3 days 4 h", "Starts in 2 h 15 min", "Happening now", "This event has ended" */
  KSN.countdown = function (e, now) {
    var t = KSN.eventTimes(e), n = (now || new Date()).getTime(), ms = t.start - n;
    if (n >= t.end) return { state: 'ended', text: 'This event has ended' };
    if (ms <= 0) return { state: 'live', text: 'Happening now' };
    var min = Math.floor(ms / 6e4), d = Math.floor(min / 1440), h = Math.floor(min % 1440 / 60), m = min % 60;
    return { state: 'soon', days: d, hours: h, mins: m,
      text: 'Starts in ' + (d ? d + (d === 1 ? ' day ' : ' days ') + h + ' h' : h ? h + ' h ' + m + ' min' : Math.max(1, m) + ' min') };
  };
  /* ---------- add to calendar ---------- */
  function calStamp(d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }   // 20261212T170000Z
  function calText(e) {
    var link = new URL('event.html?id=' + encodeURIComponent(e.id), location.href).href;
    return (e.description ? e.description + '\n\n' : '') + 'Tickets: ' + link;
  }
  KSN.googleCalUrl = function (e) {
    var t = KSN.eventTimes(e);
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
      '&text=' + encodeURIComponent(e.title) +
      '&dates=' + calStamp(t.start) + '/' + calStamp(t.end) +
      '&details=' + encodeURIComponent(calText(e)) +
      '&location=' + encodeURIComponent(e.address || e.venue || '') +
      '&ctz=Africa/Kigali';
  };
  /* .ics file: opens in Apple Calendar, Outlook and most phone calendars */
  KSN.icsFor = function (e) {
    var t = KSN.eventTimes(e);
    var esc = function (s) { return String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1'); };
    var fold = function (line) { var out = [], i = 0; while (line.length - i > 74) { out.push((i ? ' ' : '') + line.slice(i, i + (i ? 73 : 74))); i += i ? 73 : 74; } out.push((i ? ' ' : '') + line.slice(i)); return out.join('\r\n'); };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//KSN Events//Tickets//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      'UID:' + esc(e.id) + '@' + (S.domain || 'ksn.events'),
      'DTSTAMP:' + calStamp(new Date()),
      'DTSTART:' + calStamp(t.start), 'DTEND:' + calStamp(t.end),
      fold('SUMMARY:' + esc(e.title)),
      fold('LOCATION:' + esc(e.address || e.venue)),
      fold('DESCRIPTION:' + esc(calText(e))),
      'BEGIN:VALARM', 'TRIGGER:-PT3H', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(e.title) + ' starts in 3 hours', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n') + '\r\n';
  };
  KSN.downloadICS = function (e) {
    var blob = new Blob([KSN.icsFor(e)], { type: 'text/calendar;charset=utf-8' }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = (KSN.slug(e.title) || 'event') + '.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  };
  /* the "Add to calendar" button + its menu (Google Calendar / Apple & Outlook) — wire with KSN.wireCalendar */
  KSN.calendarHTML = function (e) {
    var ICO = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/></svg>';
    return '<div class="cal">' +
      '<button type="button" class="btn btn-ghost cal-btn" aria-haspopup="menu" aria-expanded="false">' + ICO + 'Add to calendar</button>' +
      '<div class="cal-menu" role="menu" hidden>' +
        '<a role="menuitem" href="' + KSN.esc(KSN.googleCalUrl(e)) + '" target="_blank" rel="noopener">Google Calendar</a>' +
        '<button type="button" role="menuitem" data-ics>Apple Calendar</button>' +
        '<button type="button" role="menuitem" data-ics>Outlook / other (.ics)</button>' +
      '</div></div>';
  };
  KSN.wireCalendar = function (root, e) {
    var box = KSN.$('.cal', root); if (!box) return;
    var btn = KSN.$('.cal-btn', box), menu = KSN.$('.cal-menu', box);
    var set = function (open) { menu.hidden = !open; btn.setAttribute('aria-expanded', open); };
    btn.addEventListener('click', function (ev) { ev.stopPropagation(); set(menu.hidden); });
    menu.addEventListener('click', function (ev) {
      if (ev.target.closest('[data-ics]')) { KSN.downloadICS(e); KSN.toast('Calendar file downloaded. Open it to add the event.'); }
      if (ev.target.closest('[role=menuitem]')) set(false);
    });
    document.addEventListener('click', function (ev) { if (!menu.hidden && !box.contains(ev.target)) set(false); });
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && !menu.hidden) { set(false); btn.focus(); } });
  };
  KSN.dayDiff = function (e) { return Math.round((KSN.parseDate(e.date) - KSN.today()) / 864e5); };
  KSN.matchesWhen = function (e, when) {
    var diff = KSN.dayDiff(e);
    if (when === 'today') return diff === 0;
    if (when === 'tomorrow') return diff === 1;
    if (when === 'weekend') {
      var dow = KSN.today().getDay();              // 0 Sun … 6 Sat
      var toSat = dow === 0 ? -1 : 6 - dow;         // on Sunday the weekend is yesterday + today
      return diff >= Math.max(0, toSat) && diff <= toSat + 1;
    }
    return true;
  };

  /* ---------- events (sample data + events published from the organizer page in this browser) ---------- */
  KSN.allEvents = function () {
    var mine = KSN.store.get('ksn-my-events', []);
    return mine.concat(window.EVENTS);
  };
  /* events the site owner hid from the public site (admin.html → Events → Hide) */
  KSN.isHidden = function (id) { return KSN.store.get('ksn-hidden-events', []).indexOf(id) >= 0; };
  /* run cb when this event is hidden by the owner or deleted while the page is open (e.g. from another tab) */
  KSN.watchHidden = function (id, cb) {
    var done = false;
    function check() { if (!done && (KSN.isHidden(id) || !KSN.findEvent(id))) { done = true; cb(); } }
    window.addEventListener('storage', function (e) { if (!e.key || e.key === 'ksn-hidden-events' || e.key === 'ksn-my-events') check(); });
    window.addEventListener('ksn:data-changed', check);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
  };
  /* ---------- tickets left ----------
     Each ticket type has a quantity (qty) set by the organizer. Left = qty − tickets already sold for that type.
     A type without a quantity (older events) has no limit. Returns { tierId: number left (or Infinity) }. */
  KSN.ticketsLeft = function (e) {
    var sold = {};
    KSN.store.get('ksn-orders', []).forEach(function (o) {
      if (o.eventId !== e.id) return;
      (o.items || []).forEach(function (it) {
        var t = (it.tierId && e.tiers.filter(function (x) { return x.id === it.tierId; })[0]) ||
                e.tiers.filter(function (x) { return x.name === it.tier; })[0];   // by id, or by name for older sales
        if (t) sold[t.id] = (sold[t.id] || 0) + (Number(it.n) || 0);
      });
    });
    var left = {};
    e.tiers.forEach(function (t) {
      var q = Number(t.qty);
      left[t.id] = q > 0 ? Math.max(0, q - (sold[t.id] || 0)) : Infinity;
    });
    return left;
  };
  KSN.isSoldOut = function (e) {
    var l = KSN.ticketsLeft(e);
    return e.tiers.length > 0 && e.tiers.every(function (t) { return l[t.id] <= 0; });
  };
  /* an event has ended once its end time (Kigali time) has passed — then tickets are no longer sold */
  KSN.hasEnded = function (e, now) { return (now || Date.now()) >= KSN.eventTimes(e).end.getTime(); };
  KSN.upcoming = function () {
    return KSN.allEvents().filter(function (e) { return !KSN.hasEnded(e) && !KSN.isHidden(e.id); })
      .sort(function (a, b) { return (a.date + a.start).localeCompare(b.date + b.start); });
  };
  KSN.findEvent = function (id) {
    return KSN.allEvents().filter(function (e) { return e.id === id; })[0];
  };
  KSN.minPrice = function (e) { return Math.min.apply(null, e.tiers.map(function (t) { return t.price; })); };
  KSN.priceLabel = function (e) { var m = KSN.minPrice(e); return m > 0 ? 'From ' + KSN.money(m) : 'Free'; };

  /* ---------- event card (home + organizer preview) ---------- */
  var PIN = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
  var CLOCK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  /* ---------- full-size photo viewer (flyers, profile and cover photos) ----------
     Dark screen, the whole photo fitted to the screen; Zoom in / tap to see it bigger and drag around; ✕ / Esc / tap outside to close. */
  KSN.viewImage = function (src, label, returnFocus) {
    if (!src) return;
    var dlg = document.createElement('dialog');
    dlg.className = 'fv-dlg';
    dlg.setAttribute('aria-label', label);
    dlg.innerHTML = '<button type="button" class="fv-x" aria-label="Close"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>' +
      '<div class="fv-stage"><img class="fv-img" src="' + KSN.esc(src) + '" alt="' + KSN.esc(label) + '"></div>' +
      '<button type="button" class="fv-zoom" aria-pressed="false"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M11 8v6M8 11h6"/></svg><span>Zoom in</span></button>';
    document.body.appendChild(dlg);
    /* zoom: tap the flyer or the button to see it bigger (drag / scroll to move around), tap again to fit the screen */
    var stage = dlg.querySelector('.fv-stage'), img = dlg.querySelector('.fv-img'), zb = dlg.querySelector('.fv-zoom');
    function setZoom(on, ev) {
      var r = img.getBoundingClientRect(), fx = ev ? (ev.clientX - r.left) / r.width : 0.5, fy = ev ? (ev.clientY - r.top) / r.height : 0.3;
      dlg.classList.toggle('is-zoomed', on);
      zb.setAttribute('aria-pressed', on); zb.querySelector('span').textContent = on ? 'Fit to screen' : 'Zoom in';
      zb.querySelector('svg path').setAttribute('d', on ? 'M20 20l-4-4M8 11h6' : 'M20 20l-4-4M11 8v6M8 11h6');
      if (on) {   // zoomed: at least 2× the screen-fit size, keep the tapped spot in view
        img.style.width = Math.max(r.width * 1.5, Math.min(r.width * 2.5, img.naturalWidth)) + 'px';   // 2.5× (at most the photo's real size)
        requestAnimationFrame(function () { stage.scrollLeft = fx * stage.scrollWidth - stage.clientWidth / 2; stage.scrollTop = fy * stage.scrollHeight - stage.clientHeight / 2; });
      } else { img.style.width = ''; stage.scrollTop = stage.scrollLeft = 0; }
    }
    var drag = null, moved = false;
    img.addEventListener('click', function (ev) { if (moved) { moved = false; return; } setZoom(!dlg.classList.contains('is-zoomed'), ev); });
    zb.addEventListener('click', function () { setZoom(!dlg.classList.contains('is-zoomed')); });
    // drag to move around when zoomed (mouse); fingers scroll the zoomed flyer natively
    stage.addEventListener('pointerdown', function (ev) { if (!dlg.classList.contains('is-zoomed') || ev.pointerType !== 'mouse') return; drag = { x: ev.clientX, y: ev.clientY, l: stage.scrollLeft, t: stage.scrollTop }; moved = false; });
    stage.addEventListener('pointermove', function (ev) { if (!drag) return; var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) moved = true; stage.scrollLeft = drag.l - dx; stage.scrollTop = drag.t - dy; });
    window.addEventListener('pointerup', function () { drag = null; });   // (zoom + drag: as on the flyer)
    var close = function () { try { dlg.close(); } catch (x) {} dlg.remove(); document.documentElement.classList.remove('fv-open'); if (returnFocus && returnFocus.focus) returnFocus.focus(); };
    dlg.querySelector('.fv-x').onclick = close;
    dlg.addEventListener('click', function (ev) { if (ev.target === dlg || (ev.target === stage && !dlg.classList.contains('is-zoomed'))) close(); });   // click on the dark area
    dlg.addEventListener('cancel', function (ev) { ev.preventDefault(); close(); });    // Esc
    document.documentElement.classList.add('fv-open');   // stop the page scrolling behind it
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    dlg.querySelector('.fv-x').focus();
  };

  /* ---------- organizer public profile (host.html?u=username) ---------- */
  KSN.hostUrl = function (handle) { return 'host.html?u=' + encodeURIComponent(String(handle || '').replace(/^@/, '').toLowerCase()); };

  KSN.cardHTML = function (e, href) {
    var d = KSN.parseDate(e.date), DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var dp = KSN.dateParts(e), wd = DAYS[d.getDay()];
    var art = e.poster
      ? '<img class="ec-img" src="' + KSN.esc(e.poster) + '" alt="" loading="lazy">'
      : '<span class="ec-fallback" style="background-color:' + KSN.esc(e.color || '#1A1A1A') + '"><span>' + KSN.esc(e.title) + '</span></span>';
    var tag = href ? 'a' : 'div';
    var orgAcc = KSN.findByHandle(e.organizer), orgName = (orgAcc && orgAcc.name) || e.organizer || '';
    return '<' + tag + ' class="ec"' + (href ? ' href="' + KSN.esc(href) + '"' : '') + ' aria-label="' + KSN.esc(e.title + ', ' + wd + ' ' + dp.day + ' ' + dp.mon + ', ' + e.venue) + '">' +
      '<div class="ec-media">' + art +
        '<span class="ec-date"><small>' + wd + '</small><b>' + dp.day + '</b><small>' + dp.mon + '</small></span>' +
        '<span class="ec-cat">' + KSN.esc(e.cat) + '</span>' +
      '</div>' +
      '<div class="ec-body">' +
        (orgName ? '<p class="ec-org"><span>' + KSN.esc(orgName) + '</span>' + KSN.tickHTML(orgAcc, 15) + '</p>' : '') +
        '<h3 class="ec-title">' + KSN.esc(e.title) + '</h3>' +
        '<p class="ec-line">' + PIN + '<span>' + KSN.esc(e.venue) + '</span></p>' +
        '<p class="ec-line">' + CLOCK + '<span>' + KSN.time(e.start) + '</span></p>' +
      '</div>' +
    '</' + tag + '>';
  };

  /* ---------- header & footer ---------- */
  var ICON = {
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    whatsapp: '<path d="M3 21l1.7-4.7A8.5 8.5 0 1 1 7.7 19.3z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a3.5 3.5 0 0 1-1.8-1.8l.8-1-1-2z"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 6l10 7 10-7"/>',
    instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="0.6" fill="currentColor"/>',
    facebook: '<path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/>',
    tiktok: '<path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 3c.6 2.8 2.6 4.6 5.5 5"/>',
    youtube: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="M10 9l5 3-5 3z" fill="currentColor"/>'
  };
  function svg(name) {
    return '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[name] + '</svg>';
  }
  function iconLink(href, label, name, ext) {
    return '<a class="icon-btn" href="' + href + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + ' aria-label="' + label + '">' + svg(name) + '</a>';
  }

  /* ---------- organizer profile menu (dashboard header) ---------- */
  var PI = {
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>'
  };
  function pIcon(n, s) { return '<svg width="' + (s || 15) + '" height="' + (s || 15) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + PI[n] + '</svg>'; }
  function profileHTML(me) {
    var name = me.name || me.brand || 'Organizer';
    var initials = name.split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase();
    var handle = '@' + (me.handle || KSN.slug(me.brand || me.name || 'organizer').replace(/-/g, ''));
    return '<div class="prof">' +
      '<button type="button" class="prof-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="prof-menu" aria-label="Account menu">' +
        (me.avatar ? '<span class="prof-av" style="background-image:url(\'' + me.avatar + '\')"></span>' : '<span class="prof-av">' + KSN.esc(initials) + '</span>') +
        '<svg class="prof-caret" width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 8h14l-7 9z"/></svg>' +
      '</button>' +
      '<div class="prof-menu" id="prof-menu" role="menu" hidden>' +
        '<div class="prof-id"><span class="prof-mail"><span>' + KSN.esc(handle) + '</span>' + KSN.tickHTML(me, 15) + '</span></div>' +   // username only (no email)
        '<a href="profile.html" role="menuitem">' + pIcon('user') + 'Profile</a>' +
        '<a href="settings.html" role="menuitem">' + pIcon('gear') + 'Settings</a>' +
        '<hr>' +
        '<button type="button" role="menuitem" class="prof-public" data-link="https://' + S.domain + '/' + KSN.esc(handle.slice(1)) + '">Public Link' + pIcon('copy', 14) + '</button>' +
        '<button type="button" role="menuitem" class="prof-logout">Logout</button>' +
      '</div></div>';
  }
  function wireProfile(h, me, closeOther) {
    var pbtn = KSN.$('.prof-btn', h), pmenu = KSN.$('.prof-menu', h);
    var setP = KSN.setProfileOpen = function (open) {
      pmenu.hidden = !open; pbtn.setAttribute('aria-expanded', open);
      if (open) closeOther();
    };
    pbtn.addEventListener('click', function (e) { e.stopPropagation(); setP(pmenu.hidden); });
    document.addEventListener('click', function (e) { if (!pmenu.hidden && !e.target.closest('.prof')) setP(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pmenu.hidden) { setP(false); pbtn.focus(); } });
    pmenu.addEventListener('click', function (e) {
      var s = e.target.closest('[data-soon]');
      if (s) { e.preventDefault(); setP(false); KSN.toast(s.textContent.trim() + ' is coming soon.'); return; }
      if (e.target.closest('.prof-logout')) {
        // sign out but remember the account (details, photos, password hash) for the next login
        KSN.store.set('ksn-last-account', KSN.store.get('ksn-organizer', null));
        try { localStorage.removeItem('ksn-organizer'); } catch (x) {}
        location.href = 'login.html';
      }
      var pub = e.target.closest('.prof-public');
      if (pub) {   // copy the organizer's public link only — no page opens
        var link = pub.getAttribute('data-link'), done = function () { setP(false); KSN.toast('Link copied'); };
        (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(done, function () {
          var t = document.createElement('textarea'); t.value = link; t.style.cssText = 'position:fixed;opacity:0';
          document.body.appendChild(t); t.select();
          try { document.execCommand('copy'); done(); } catch (x) { window.prompt('Copy this link:', link); }
          t.remove();
        });
      }
    });
  }

  /* ---------- organizer notifications (ticket sales on their events) ---------- */
  /* ---------- ownership: each organizer only sees what belongs to their own account ----------
     Events and cash-outs carry the owner's account id (ownerId). Older records without one are matched by
     the organizer's username/brand. KSN's own sample events (js/data.js) belong to no organizer. */
  KSN.ownsEvent = function (me, e) {
    if (!me || !e) return false;
    if (e.ownerId) return e.ownerId === me.id;
    if (!KSN.store.get('ksn-my-events', []).some(function (x) { return x.id === e.id; })) return false;
    var o = (e.organizer || '').toLowerCase();
    return !!o && (o === String(me.brand || '').toLowerCase() || o === KSN.handleOf(me).toLowerCase());
  };
  KSN.myEvents = function (me) { return KSN.allEvents().filter(function (e) { return KSN.ownsEvent(me, e); }); };
  KSN.myEventIds = function (me) { return KSN.myEvents(me).map(function (e) { return e.id; }); };
  /* ---------- KSN commission (owner dashboard → Percentages) ----------
     "ksn-commission" = { rate: default % KSN keeps from organizers' ticket sales, per: { accountId: % } }.
     Each order saves the % at the time of sale (order.commission), so changing the % later only affects new sales.
     KSN's own events (@ksn) pay no commission: all of their sales are KSN's. */
  KSN.commissionSettings = function () {
    var c = KSN.store.get('ksn-commission', null) || {};
    return { rate: Number(c.rate) || 0, per: c.per || {} };
  };
  KSN.commissionRate = function (ownerId) {
    if (ownerId === KSN.OWNER_ORG.id) return 0;
    var c = KSN.commissionSettings(), r = c.per[ownerId];
    return r === undefined || r === null || r === '' ? c.rate : Number(r) || 0;
  };
  KSN.orderSubtotal = function (o) {   // the ticket money (without the service fee)
    if (o && o.items && o.items.length) return o.items.reduce(function (s, it) { return s + (Number(it.price) || 0) * (Number(it.n) || 0); }, 0);
    return Math.max(0, (o && o.total || 0) - (o && o.fee || 0));
  };
  /* { rate, gross, cut, net }: what KSN keeps (cut) and what the organizer earns (net) from one order */
  KSN.orderSplit = function (o, e) {
    e = e || KSN.allEvents().filter(function (x) { return x.id === o.eventId; })[0];
    var gross = KSN.orderSubtotal(o);
    var rate = KSN.isOwnerEvent(e) ? 0 : (o.commission !== undefined && o.commission !== null ? Number(o.commission) : KSN.commissionRate(e && e.ownerId));
    var cut = Math.round(gross * rate / 100);
    return { rate: rate, gross: gross, cut: cut, net: gross - cut };
  };
  KSN.ownsPayout = function (me, p) { return !!me && (p.ownerId ? p.ownerId === me.id : p.owner === KSN.handleOf(me)); };
  KSN.myPayouts = function (me) { return KSN.store.get('ksn-payouts', []).filter(function (p) { return KSN.ownsPayout(me, p); }); };
  /* per-account storage key, e.g. notification read state */
  KSN.myKey = function (me, k) { return k + ':' + (me && me.id ? me.id : 'anon'); };
  function agoShort(iso) {
    var s = Math.max(0, (Date.now() - new Date(iso)) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    var d = Math.floor(s / 86400); return d < 31 ? d + (d === 1 ? ' day ago' : ' days ago') : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
  function notifications(me) {
    var ids = KSN.myEventIds(me);
    var list = KSN.store.get('ksn-orders', []).filter(function (o) { return ids.indexOf(o.eventId) >= 0; }).slice(0, 20).map(function (o) {
      var ev = KSN.findEvent(o.eventId);   // its flyer is shown next to the notification
      return { id: 'order-' + o.id, at: o.at, img: ev && ev.poster, color: ev && ev.color,
        text: '<b>' + KSN.esc(o.name) + '</b> ' + (o.total > 0 ? 'bought' : 'booked') + ' ' + o.tickets + (o.tickets === 1 ? ' ticket' : ' tickets') + ' for <b>' + KSN.esc(o.eventTitle) + '</b>' + (o.total > 0 ? ' · ' + KSN.money(o.total) : '') };
    });
    if (me.joined) list.push({ id: 'welcome', at: me.joined, text: '<b>Welcome to KSN Events!</b> Create your first event to start selling tickets.' });
    return list.sort(function (a, b) { return b.at.localeCompare(a.at); });
  }
  var BELL = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/></svg>';
  function notifHTML() {
    return '<div class="ntf">' +
      '<button type="button" class="ntf-btn" aria-haspopup="true" aria-expanded="false" aria-controls="ntf-panel" aria-label="Notifications">' + BELL + '<span class="ntf-badge" hidden></span></button>' +
      '<div class="ntf-panel" id="ntf-panel" role="region" aria-label="Notifications" hidden>' +
        '<div class="ntf-head"><b>Notifications</b><button type="button" class="ntf-read">Mark all as read</button></div>' +
        '<div class="ntf-list"></div>' +
      '</div></div>';
  }
  function wireNotif(h, me, closeOthers) {
    var btn = KSN.$('.ntf-btn', h), panel = KSN.$('.ntf-panel', h), badge = KSN.$('.ntf-badge', h);
    /* read state: everything before "seen" (Mark all as read) + individually clicked ids */
    var SEEN = KSN.myKey(me, 'ksn-notif-seen'), READ = KSN.myKey(me, 'ksn-notif-read');   // per organizer
    function isUnread(n) {
      return n.at > KSN.store.get(SEEN, '') && KSN.store.get(READ, []).indexOf(n.id) < 0;
    }
    function render() {
      var list = notifications(me), unread = list.filter(isUnread).length;
      badge.hidden = !unread; badge.textContent = unread > 9 ? '9+' : unread;
      btn.setAttribute('aria-label', unread ? 'Notifications, ' + unread + ' unread' : 'Notifications');
      KSN.$('.ntf-read', h).disabled = !unread;
      KSN.$('.ntf-list', h).innerHTML = list.length ? list.map(function (n) {
        var un = isUnread(n);
        return '<button type="button" class="ntf-item' + (un ? ' unread' : '') + '" data-id="' + KSN.esc(n.id) + '"' +
          (un ? ' title="Mark as read"' : ' aria-disabled="true"') + '>' +
          // event flyer on the left (KSN logo for the welcome note), with the red unread dot on its corner
          '<span class="ntf-thumb" aria-hidden="true"' + (!n.img && n.color ? ' style="background:' + KSN.esc(n.color) + '"' : '') + '>' +
            (n.img ? '<img src="' + KSN.esc(n.img) + '" alt="">' : n.id === 'welcome' ? '<img src="assets/ksn-logo.png" alt="" class="ntf-logo">' : '') +
            '<span class="ntf-dot"></span></span>' +
          '<span class="ntf-body"><span class="ntf-text">' + n.text + '</span><small>' + agoShort(n.at) + (un ? '<span class="sr-only"> · unread, click to mark as read</span>' : '') + '</small></span></button>';
      }).join('') : '<p class="ntf-empty">No notifications yet</p>';
    }
    KSN.$('.ntf-list', h).addEventListener('click', function (e) {
      var it = e.target.closest('.ntf-item'); if (!it || !it.classList.contains('unread')) return;
      var read = KSN.store.get(READ, []);
      read.push(it.getAttribute('data-id')); KSN.store.set(READ, read.slice(-200));
      render();
      var next = KSN.$('.ntf-item.unread', h) || KSN.$('.ntf-read', h); if (next && !next.disabled) next.focus();
    });
    var setN = KSN.setNotifOpen = function (open) {
      panel.hidden = !open; btn.setAttribute('aria-expanded', open);
      if (open) { render(); closeOthers(); }
    };
    btn.addEventListener('click', function (e) { e.stopPropagation(); setN(panel.hidden); });
    // close on clicks outside (ignore clicks on rows that were just re-drawn and are no longer in the page)
    document.addEventListener('click', function (e) { if (!panel.hidden && e.target.isConnected && !e.target.closest('.ntf')) setN(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) { setN(false); btn.focus(); } });
    KSN.$('.ntf-read', h).addEventListener('click', function () { KSN.store.set(SEEN, new Date().toISOString()); render(); });
    render();
  }

  KSN.renderChrome = function () {
    var h = KSN.$('[data-header]');
    if (h) {
      var ownerBar = h.getAttribute('data-header') === 'owner';   // owner pages outside admin.html (e.g. creating a KSN event)
      var org = ownerBar || h.getAttribute('data-header') === 'organizer';
      h.className = 'site-header' + (h.getAttribute('data-header') === 'overlay' ? ' overlay' : '');
      var me = org && !ownerBar ? KSN.store.get('ksn-organizer', null) : null;
      var logo = '<a class="brand" href="' + (ownerBar ? 'admin.html' : org ? 'overview.html' : 'index.html') + '"><img src="assets/ksn-logo.png" alt="KSN Events" width="69" height="32"></a>';

      if (org) {
        /* dashboard header: logo, notifications bell, profile — no nav links or menu toggle */
        h.innerHTML = '<div class="ksn-glass dash-bar">' + logo + '<div class="spacer"></div>' + (me ? notifHTML() + profileHTML(me) : '') + '</div>';
        if (me) {
          wireProfile(h, me, function () { if (KSN.setNotifOpen) KSN.setNotifOpen(false); });
          wireNotif(h, me, function () { if (KSN.setProfileOpen) KSN.setProfileOpen(false); });
        }
      } else {
      h.innerHTML =
        '<div class="ksn-glass">' + logo +
          '<nav class="nav" aria-label="Main"><a href="index.html#events">Events</a><a href="login.html">For organizers</a></nav>' +
          '<div class="spacer"></div>' +
          '<a class="btn btn-red btn-sm hdr-create" href="login.html">Create event</a>' +
          '<button type="button" class="menu-btn" aria-label="Open menu" aria-expanded="false" aria-controls="mobile-menu">' +
            '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path class="i-open" d="M4 7h16M4 12h16M4 17h16"/><path class="i-close" d="M6 6l12 12M18 6L6 18"/></svg>' +
          '</button>' +
          '<nav class="mobile-menu" id="mobile-menu" aria-label="Main" hidden>' +
            '<a href="index.html#events">Events</a><a href="login.html">For organizers</a>' +
          '</nav>' +
        '</div>';
      var btn = KSN.$('.menu-btn', h), menu = KSN.$('.mobile-menu', h);
      var setOpen = function (open) {
        menu.hidden = !open;
        btn.setAttribute('aria-expanded', open);
        btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      };
      btn.addEventListener('click', function () { setOpen(menu.hidden); });
      menu.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
      document.addEventListener('click', function (e) { if (!menu.hidden && !h.contains(e.target)) setOpen(false); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { setOpen(false); btn.focus(); } });
      window.addEventListener('resize', function () { if (window.innerWidth > 640 && !menu.hidden) setOpen(false); });
      }
    }
    var f = KSN.$('[data-footer]');
    if (f) {
      var c = S.contact;
      f.className = 'site-footer';
      f.innerHTML =
        '<div class="foot-card"><div class="foot-in">' +
          '<img src="assets/ksn-logo.png" alt="KSN Events">' +
          '<div class="foot-right">' +
            '<div class="foot-grp"><strong>Contact us</strong><div class="icons">' +
              iconLink('tel:' + c.phone, 'Call KSN Events', 'phone') +
              iconLink('https://wa.me/' + c.whatsapp, 'Chat with KSN Events on WhatsApp', 'whatsapp', true) +
              iconLink('mailto:' + c.email, 'Email KSN Events', 'mail') +
            '</div></div>' +
            '<span class="foot-div" aria-hidden="true"></span>' +
            '<div class="icons">' +
              iconLink(c.instagram, 'KSN Events on Instagram', 'instagram', true) +
              iconLink(c.facebook, 'KSN Events on Facebook', 'facebook', true) +
              iconLink(c.tiktok, 'KSN Events on TikTok', 'tiktok', true) +
              iconLink(c.youtube, 'KSN Events on YouTube', 'youtube', true) +
            '</div>' +
          '</div>' +
        '</div><div class="foot-copy">© ' + new Date().getFullYear() + ' KSN Events · Kigali, Rwanda · <a href="privacy.html">Privacy</a></div></div>';
    }
  };

  /* browser tab title: "<page name> · KSN EVENTS" (home page: just "KSN EVENTS") */
  KSN.setTitle = function (name) {
    name = String(name || '').replace(/\s+/g, ' ').trim();
    document.title = name ? name + ' · KSN EVENTS' : 'KSN EVENTS';
  };

  /* ---------- event flyer: crop tool + original copy (Create event page and the Edit event window) ---------- */
  /* the uploaded photo, not cropped: longest side at most 1600 px so it fits in browser storage */
  KSN.originalCopy = function (img) {
    var w = img.naturalWidth, h = img.naturalHeight, s = Math.min(1, 1600 / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.round(w * s); c.height = Math.round(h * s);
    var x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  };

  /* ---------- Edit image: square crop with zoom, rotate and drag ----------
     The result is a square JPG of at most 1200 × 1200 px (never enlarged beyond the photo's own detail). */
  /* opts (all optional): aspect = frame width / height (1 = square), round = round frame (profile photos),
     max = longest side of the result in px, title = window title, shape = word used in the hints */
  KSN.editImage = function (img, done, opts) {
    opts = opts || {};
    var AR = opts.aspect || 1, MAX = opts.max || 1200, ROUND = !!opts.round, SHAPE = opts.shape || (ROUND ? 'circle' : AR === 1 ? 'square' : 'frame');
    var dlg = document.createElement('dialog');
    dlg.className = 'ie-dlg' + (AR > 1.6 ? ' ie-wide' : '');
    dlg.setAttribute('aria-labelledby', 'ieTitle');
    dlg.innerHTML =
      '<div class="ie-head"><h2 id="ieTitle">' + KSN.esc(opts.title || 'Edit image') + '</h2>' +
        '<button type="button" class="ie-x" aria-label="Close without changes"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="ie-stage" tabindex="0" aria-label="Drag to move the image inside the ' + SHAPE + '. Arrow keys move it, plus and minus zoom."><canvas></canvas></div>' +
      '<p class="ie-hint">Drag the image to position it inside the ' + SHAPE + '.</p>' +
      '<div class="ie-ctrls">' +
        // − / + zoom out / in; ↺ / ↻ turn a quarter left / right (the sliders follow)
        '<div class="ie-row"><button type="button" class="ie-i" data-zoom="-1" aria-label="Zoom out" title="Zoom out" disabled>−</button><input type="range" class="ie-zoom" min="1" max="4" step="0.01" value="1" aria-label="Zoom"><button type="button" class="ie-i" data-zoom="1" aria-label="Zoom in" title="Zoom in">+</button></div>' +
        '<div class="ie-row"><button type="button" class="ie-i" data-rot="-90" aria-label="Rotate left" title="Rotate left">↺</button><input type="range" class="ie-rot" min="-180" max="180" step="1" value="0" aria-label="Rotate (degrees)"><button type="button" class="ie-i" data-rot="90" aria-label="Rotate right" title="Rotate right">↻</button></div>' +
      '</div>' +
      '<div class="ie-btns"><button type="button" class="ie-reset">Reset</button><span class="ie-sp"></span><button type="button" class="ie-cancel">Cancel</button><button type="button" class="ie-ok">OK</button></div>';
    document.body.appendChild(dlg);
    var stage = dlg.querySelector('.ie-stage'), cv = dlg.querySelector('canvas'), ctx = cv.getContext('2d');
    var zoomIn = dlg.querySelector('.ie-zoom'), rotIn = dlg.querySelector('.ie-rot');
    var iw = img.naturalWidth, ih = img.naturalHeight;
    var W = 0, H = 0, FW = 0, FH = 0, dpr = Math.max(1, window.devicePixelRatio || 1);
    var st = { z: 1, r: 0, x: 0, y: 0 };   // zoom, rotation (deg), offset of the image centre from the frame centre (stage px)
    function base() { return Math.max(FW / iw, FH / ih); }   // zoom 1 = the image just covers the frame
    function scale() { return base() * st.z; }
    function clamp() {   // keep the square covered by the image (exact when not rotated)
      var s = scale(), a = Math.abs(st.r) * Math.PI / 180, c = Math.abs(Math.cos(a)), n = Math.abs(Math.sin(a));
      var bw = (iw * c + ih * n) * s, bh = (iw * n + ih * c) * s;   // bounding box of the rotated image
      var mx = Math.max(0, (bw - FW) / 2), my = Math.max(0, (bh - FH) / 2);
      st.x = Math.max(-mx, Math.min(mx, st.x)); st.y = Math.max(-my, Math.min(my, st.y));
    }
    function layout() {
      W = stage.clientWidth; H = stage.clientHeight;
      FW = Math.round(Math.min(W * 0.9, H * 0.9 * AR)); FH = Math.round(FW / AR);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
      clamp(); draw();
    }
    function paint(c, cx, cy, k) {   // draw the image into context c, frame centre at (cx, cy), k = output px per stage px
      c.save(); c.translate(cx + st.x * k, cy + st.y * k); c.rotate(st.r * Math.PI / 180);
      var s = scale() * k; c.scale(s, s); c.drawImage(img, -iw / 2, -ih / 2); c.restore();
    }
    function draw() {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      ctx.imageSmoothingQuality = 'high';
      paint(ctx, W / 2, H / 2, 1);
      var fx = (W - FW) / 2, fy = (H - FH) / 2;
      ctx.fillStyle = 'rgba(0,0,0,.62)';   // darken everything outside the frame
      ctx.beginPath(); ctx.rect(0, 0, W, H);
      if (ROUND) ctx.ellipse(W / 2, H / 2, FW / 2, FH / 2, 0, 0, Math.PI * 2); else ctx.rect(fx, fy, FW, FH);
      ctx.fill('evenodd');
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 2; ctx.beginPath();
      if (ROUND) ctx.ellipse(W / 2, H / 2, FW / 2 - 1, FH / 2 - 1, 0, 0, Math.PI * 2); else ctx.rect(fx + 1, fy + 1, FW - 2, FH - 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1; ctx.beginPath();   // rule-of-thirds guides
      for (var i = 1; i < 3; i++) { ctx.moveTo(fx + FW * i / 3, fy); ctx.lineTo(fx + FW * i / 3, fy + FH); ctx.moveTo(fx, fy + FH * i / 3); ctx.lineTo(fx + FW, fy + FH * i / 3); }
      ctx.stroke();
    }
    function setZoom(z) {
      st.z = Math.max(1, Math.min(4, z)); zoomIn.value = st.z; clamp(); draw();
      var zb = dlg.querySelectorAll('[data-zoom]');   // − is off at the smallest zoom, + at the largest
      if (zb.length) { zb[0].disabled = st.z <= 1.001; zb[1].disabled = st.z >= 3.999; }
    }
    zoomIn.addEventListener('input', function () { setZoom(+this.value); });
    rotIn.addEventListener('input', function () { st.r = +this.value; clamp(); draw(); });
    function setRot(deg) { st.r = ((deg + 180) % 360 + 360) % 360 - 180; rotIn.value = st.r; clamp(); draw(); }   // keep within −180…180
    dlg.querySelector('.ie-ctrls').addEventListener('click', function (ev) {
      var b = ev.target.closest('.ie-i'); if (!b) return;
      if (b.dataset.zoom) setZoom(st.z + Number(b.dataset.zoom) * 0.25);   // 25% steps
      if (b.dataset.rot) setRot(Math.round((st.r + Number(b.dataset.rot)) / 90) * 90);   // quarter turns, snapping to 0 / 90 / 180 / −90
    });
    // drag (mouse, touch, pen)
    var drag = null;
    stage.addEventListener('pointerdown', function (e) { drag = { x: e.clientX, y: e.clientY, ox: st.x, oy: st.y }; stage.setPointerCapture(e.pointerId); stage.classList.add('grabbing'); });
    stage.addEventListener('pointermove', function (e) { if (!drag) return; st.x = drag.ox + e.clientX - drag.x; st.y = drag.oy + e.clientY - drag.y; clamp(); draw(); });
    var endDrag = function () { drag = null; stage.classList.remove('grabbing'); };
    stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('wheel', function (e) { e.preventDefault(); setZoom(st.z * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false });
    stage.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 20 : 5, k = e.key;
      if (k === 'ArrowLeft') st.x -= step; else if (k === 'ArrowRight') st.x += step;
      else if (k === 'ArrowUp') st.y -= step; else if (k === 'ArrowDown') st.y += step;
      else if (k === '+' || k === '=') return setZoom(st.z + 0.1), e.preventDefault();
      else if (k === '-') return setZoom(st.z - 0.1), e.preventDefault();
      else return;
      e.preventDefault(); clamp(); draw();
    });
    function close(result) {
      window.removeEventListener('resize', layout);
      try { dlg.close(); } catch (x) {} dlg.remove(); done(result);
    }
    dlg.querySelector('.ie-reset').onclick = function () { st = { z: 1, r: 0, x: 0, y: 0 }; rotIn.value = 0; setZoom(1); };
    dlg.querySelector('.ie-x').onclick = dlg.querySelector('.ie-cancel').onclick = function () { close(null); };
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(null); });   // Esc
    dlg.querySelector('.ie-ok').onclick = function () {
      // output: the frame area, longest side at most MAX px, never larger than the photo's own pixels in that area
      var long = Math.max(FW, FH), N = Math.max(1, Math.min(MAX, Math.round(long / scale()))), k = N / long, out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(FW * k)); out.height = Math.max(1, Math.round(FH * k));
      var c = out.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, out.width, out.height); c.imageSmoothingQuality = 'high';
      paint(c, out.width / 2, out.height / 2, k);
      close(out.toDataURL('image/jpeg', 0.85));
    };
    window.addEventListener('resize', layout);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
    layout();
    dlg.querySelector('.ie-ok').focus();
  };

  /* ---------- keep every open page up to date ----------
     When organizer info changes (in this tab or another one), the header is redrawn and pages
     get a "ksn:data-changed" event so they can show the new info without a reload. */
  KSN.changed = function () {
    var h = KSN.$('[data-header="organizer"]');
    if (h && KSN.$('.prof', h) && document.readyState !== 'loading') KSN.renderChrome();
    try { window.dispatchEvent(new CustomEvent('ksn:data-changed')); } catch (e) {}
  };
  window.addEventListener('storage', function (e) {
    if (!e.key || /^ksn-(accounts|organizer|my-events|payouts|orders)$/.test(e.key)) {
      // signed out or account deleted in another tab: leave the organizer dashboard
      if (KSN.$('[data-header="organizer"]') && !KSN.store.get('ksn-organizer', null)) { location.replace('login.html'); return; }
      KSN.repairOrganizerData();
      KSN.changed();
    }
  });

  /* =====================================================================
     TICKETS — every ticket is separate: its own code, holder, signed QR code and PDF page.
     Stored in "ksn-tickets" (in the browser until Supabase is connected).
     ===================================================================== */

  /* load an external script once (QR code / PDF / QR reader libraries) */
  var scriptCache = {};
  KSN.loadScript = function (url, globalName) {
    if (globalName && window[globalName]) return Promise.resolve(window[globalName]);
    if (!scriptCache[url]) scriptCache[url] = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = url; s.async = true;
      s.onload = function () { res(globalName ? window[globalName] : true); };
      s.onerror = function () { delete scriptCache[url]; rej(new Error('Could not load ' + url)); };
      document.head.appendChild(s);
    });
    return scriptCache[url];
  };
  KSN.LIBS = {
    qr: 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js',      // window.qrcode
    pdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',             // window.jspdf
    reader: 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js'                          // window.jsQR
  };

  /* ticket code, e.g. KSN-7F3K-92QX (no easily confused letters like O/0, I/1) */
  var CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  KSN.newTicketId = function () {
    var b = new Uint8Array(8); crypto.getRandomValues(b);
    var s = Array.prototype.map.call(b, function (x) { return CODE_CHARS[x % 32]; }).join('');
    return 'KSN-' + s.slice(0, 4) + '-' + s.slice(4);
  };

  /* signature: HMAC-SHA256 over the ticket's identity, so a made-up or edited code fails */
  function b64url(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  var hmacKey = null;
  function signingKey() {
    if (!hmacKey) hmacKey = crypto.subtle.importKey('raw', new TextEncoder().encode(S.ticketKey || 'ksn'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    return hmacKey;
  }
  function signText(text) {
    return signingKey().then(function (k) { return crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text)); })
      .then(function (sig) { return b64url(sig.slice(0, 16)); });   // 128-bit signature
  }
  /* one line of text, no separators (names go inside the signed text) */
  var clean = function (s) { return String(s == null ? '' : s).replace(/[\r\n|]+/g, ' ').replace(/\s+/g, ' ').trim(); };
  /* 0786650088 → 078***0088 (the full number stays private; the organizer's scanner shows it) */
  KSN.maskPhone = function (p) { p = String(p || '').replace(/\s+/g, ''); return p.length > 7 ? p.slice(0, 3) + '***' + p.slice(-4) : p ? '***' : ''; };
  /* Version 2 tickets: the holder's name, the buyer and the masked phone are signed too,
     so changing a name on the QR breaks it. Version 1 (older tickets) only signed the code/event/type. */
  var signedPart = function (t) {
    if (t.v !== 2) return ['KSN1', t.id, t.eventId, t.tierId].join('|');
    return ['KSN2', t.id, t.eventId, t.tierId, clean(t.label || t.holder), clean(t.buyer), KSN.maskPhone(t.phone), t.n, t.of,
      clean(t.eventName), qrWhen(t.when), clean(t.venue), clean(t.tier)].join('|');
  };
  var qrWhen = function (w) { return clean(String(w || '').replace(/ · /g, ' - ')); };
  KSN.signTicket = function (t) { return signText(signedPart(t)); };
  /* What the QR code contains. Version 2 is readable: any phone camera shows the ticket holder's details,
     and the last line (#KSN2|event|type|signature) lets the KSN scanner check it can't be faked. */
  KSN.ticketPayload = function (t) {
    if (t.v !== 2) return signedPart(t) + '|' + t.sig;
    return [
      'KSN EVENTS TICKET',
      'Name: ' + clean(t.label || t.holder),
      'Bought by: ' + clean(t.buyer),
      'Phone: ' + KSN.maskPhone(t.phone),
      'Event: ' + clean(t.eventName),
      'Date: ' + qrWhen(t.when),
      'Venue: ' + clean(t.venue),
      'Ticket: ' + clean(t.tier) + ' - ' + t.n + ' of ' + t.of,
      'Code: ' + t.id,
      '#KSN2|' + t.eventId + '|' + t.tierId + '|' + t.sig
    ].join('\n');
  };
  var sameSig = function (good, given) {   // compare every character (no early exit)
    given = String(given || '');
    var diff = good.length ^ given.length;
    for (var i = 0; i < good.length; i++) diff |= good.charCodeAt(i) ^ (given.charCodeAt(i) || 0);
    return diff === 0;
  };
  var CODE_RE = /^KSN-[2-9A-Z]{4}-[2-9A-Z]{4}$/;
  /* check a scanned QR code: { ok, v, id, eventId, tierId, name, buyer, phone, n, of } or { ok: false, reason } */
  KSN.verifyPayload = function (text) {
    text = String(text || '').trim();
    var bad = function (reason, id) { return Promise.resolve({ ok: false, reason: reason, id: id }); };
    if (/^KSN1\|/.test(text)) {   // older tickets
      var p = text.split('|');
      if (p.length !== 5 || !CODE_RE.test(p[1])) return bad('notksn');
      var t1 = { id: p[1], eventId: p[2], tierId: p[3] };
      return signText(signedPart(t1)).then(function (good) {
        return sameSig(good, p[4]) ? { ok: true, v: 1, id: t1.id, eventId: t1.eventId, tierId: t1.tierId } : { ok: false, reason: 'forged', id: t1.id };
      });
    }
    var lines = text.split(/\r?\n/), f = {};
    if (lines[0] !== 'KSN EVENTS TICKET') return bad('notksn');
    var last = lines[lines.length - 1];
    lines.slice(1, -1).forEach(function (l) { var i = l.indexOf(': '); if (i > 0) f[l.slice(0, i)] = l.slice(i + 2); });
    var k = last.split('|'), m = /^(.*) - (\d+) of (\d+)$/.exec(f.Ticket || '');
    if (k.length !== 4 || k[0] !== '#KSN2' || !CODE_RE.test(f.Code || '')) return bad('forged', f.Code);
    if (!m) return bad('forged', f.Code);
    var t = { v: 2, id: f.Code, eventId: k[1], tierId: k[2], label: f.Name, buyer: f['Bought by'], phone: '', n: +m[2], of: +m[3],
      eventName: f.Event, when: f.Date, venue: f.Venue, tier: m[1] };
    var part = signedPart(t).split('|'); part[6] = f.Phone || '';   // the phone on the QR is already masked
    return signText(part.join('|')).then(function (good) {
      if (!sameSig(good, k[3])) return { ok: false, reason: 'forged', id: t.id };
      return { ok: true, v: 2, id: t.id, eventId: t.eventId, tierId: t.tierId, name: f.Name, buyer: f['Bought by'], phone: f.Phone, n: t.n, of: t.of, tier: t.tier };
    });
  };

  KSN.tickets = function () { return KSN.store.get('ksn-tickets', []); };
  KSN.findTicket = function (id) { id = String(id || '').trim().toUpperCase(); return KSN.tickets().filter(function (t) { return t.id === id; })[0] || null; };
  /* door check-ins ("used") — kept per scanning device until the database is connected */
  KSN.ticketScan = function (id) { return KSN.store.get('ksn-checkins', {})[id] || null; };
  KSN.markTicketUsed = function (id, by) {
    var all = KSN.store.get('ksn-checkins', {}); if (all[id]) return all[id];
    all[id] = { at: new Date().toISOString(), by: by || '' }; KSN.store.set('ksn-checkins', all); return null;
  };

  /* QR code as a canvas (black on white, quiet zone around it) */
  KSN.qrCanvas = function (text, size) {
    return KSN.loadScript(KSN.LIBS.qr, 'qrcode').then(function (qrcode) {
      // UTF-8 so names with accents (Élise, Ngoga…) read correctly on every phone
      if (qrcode.stringToBytesFuncs && qrcode.stringToBytesFuncs['UTF-8']) qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
      // the readable ticket QR is long: level L keeps it less dense so it scans from a phone screen
      var q = qrcode(0, text.length > 120 ? 'L' : 'M'); q.addData(text, 'Byte'); q.make();
      var n = q.getModuleCount(), quiet = 4, cell = Math.max(1, Math.floor(size / (n + quiet * 2)));
      var c = document.createElement('canvas'), px = cell * (n + quiet * 2);
      c.width = c.height = px;
      var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, px, px); g.fillStyle = '#000';
      for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (q.isDark(r, k)) g.fillRect((k + quiet) * cell, (r + quiet) * cell, cell, cell);
      return c;
    });
  };

  /* ---------- ticket picture (1920 × 1080): flyer, event, holder, ticket type, code and QR ---------- */
  function loadImg(src) {
    return new Promise(function (res) {
      if (!src) return res(null);
      var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { res(null); }; i.src = src;
    });
  }
  KSN.drawTicket = function (canvas, t) {
    var W = 1920, H = 1080, RED = '#C60B22';
    canvas.width = W; canvas.height = H;
    var g = canvas.getContext('2d');
    var rr = function (x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    var wrap = function (text, maxW) {
      var words = String(text).split(' '), lines = [], line = '';
      words.forEach(function (w) { var s = line ? line + ' ' + w : w; if (g.measureText(s).width > maxW && line) { lines.push(line); line = w; } else { line = s; } });
      if (line) lines.push(line); return lines;
    };
    var fit = function (text, maxW) { text = String(text || ''); if (g.measureText(text).width <= maxW) return text; while (text.length > 1 && g.measureText(text + '…').width > maxW) text = text.slice(0, -1); return text + '…'; };
    var fonts = document.fonts && document.fonts.load
      ? Promise.all(['800 76px Inter', '700 56px Inter', '400 34px Inter'].map(function (f) { return document.fonts.load(f); })).catch(function () {})
      : Promise.resolve();
    return Promise.all([fonts, KSN.qrCanvas(KSN.ticketPayload(t), 600)]).then(function (r) {
      return Promise.all([loadImg('assets/ksn-logo.png'), loadImg(t.poster), r[1]]);
    }).then(function (imgs) {
      render(imgs[0], imgs[1], imgs[2]);
      try { canvas.toDataURL('image/jpeg', 0.1); } catch (e) { render(null, null, imgs[2], true); }   // opened from disk: redraw without images
      return canvas;
    });
    /* security pattern, different on every ticket (made from its code): fine wavy lines + tiny repeated
       text with the code and holder name. Pasting another QR, name or code over it shows. */
    function security() {
      var seed = 0; String(t.id).split('').forEach(function (ch) { seed = (seed * 31 + ch.charCodeAt(0)) >>> 0; });
      var rnd = function () { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
      g.save();
      g.beginPath(); g.rect(960, 0, W - 960, H - 73); g.clip();
      // guilloche waves
      g.lineWidth = 1.2;
      for (var w = 0; w < 14; w++) {
        var amp = 18 + rnd() * 40, len = 160 + rnd() * 260, ph = rnd() * 6.283, y0 = 30 + w * 70 + rnd() * 20;
        g.strokeStyle = w % 2 ? 'rgba(198,11,34,0.10)' : 'rgba(0,0,0,0.06)';
        g.beginPath();
        for (var px = 960; px <= W; px += 6) { var py = y0 + Math.sin(px / len * 6.283 + ph) * amp; if (px === 960) g.moveTo(px, py); else g.lineTo(px, py); }
        g.stroke();
      }
      // micro text
      g.translate(1440, 500); g.rotate(-0.35);
      g.fillStyle = 'rgba(198,11,34,0.08)'; g.font = '600 15px Inter, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      var micro = (t.id + ' · ' + String(t.label || t.holder || '').toUpperCase() + ' · KSN EVENTS · ORIGINAL TICKET · ');
      var line = micro + micro + micro + micro + micro + micro;
      for (var r = -40; r <= 40; r++) g.fillText(line, -1400 + (r % 3) * 90, r * 26);
      g.restore();
    }
    function render(logo, poster, qr, textLogo) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H);
      security();
      // flyer
      g.save(); rr(87, 77, 846, 846, 37); g.fillStyle = RED; g.fill(); g.clip();
      if (poster) {
        var s = Math.max(846 / poster.width, 846 / poster.height), pw = poster.width * s, ph = poster.height * s;
        g.drawImage(poster, 87 + (846 - pw) / 2, 77 + (846 - ph) / 2, pw, ph);
      } else {
        g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        g.font = '800 80px Inter, sans-serif';
        g.save(); var tl = wrap(String(t.eventName).toUpperCase(), 700).slice(0, 4); tl.forEach(function (l, i) { g.fillText(l, 510, 500 - (tl.length - 1) * 45 + i * 90); }); g.restore();
      }
      g.restore();
      var x = 1013, maxW = 1840 - x;
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      // ADMIT ONE · TYPE
      g.fillStyle = RED; g.font = '700 34px Inter, sans-serif';
      g.fillText(fit('ADMIT ONE · ' + String(t.tier || '').toUpperCase(), maxW), x, 140);
      // event name (up to 2 lines)
      g.fillStyle = '#000000'; g.font = '800 76px Inter, sans-serif';
      var lines = wrap(String(t.eventName).toUpperCase(), maxW).slice(0, 2), y = 225;
      lines.forEach(function (l, i) { g.fillText(fit(l, maxW), x, y + i * 82); });
      y += lines.length * 82 + 40;
      // holder
      g.font = '700 56px Inter, sans-serif'; g.fillText(fit(t.holder || t.label, maxW), x, y); y += 62;
      g.fillStyle = '#333333'; g.font = '400 36px Inter, sans-serif';
      g.fillText(fit(t.when, maxW), x, y); y += 50;
      g.fillText(fit(t.venue, maxW), x, y);
      // code + ticket n of m (left of the QR)
      g.fillStyle = '#000000'; g.font = '700 46px Inter, sans-serif'; g.fillText(t.id, x, 820);
      g.fillStyle = '#555555'; g.font = '400 32px Inter, sans-serif'; g.fillText('Ticket ' + t.n + ' of ' + t.of + (t.price ? ' · ' + KSN.money(t.price) : ' · Free'), x, 870);
      // QR code
      if (qr) { g.imageSmoothingEnabled = false; g.drawImage(qr, 1510, 560, 330, 330); g.imageSmoothingEnabled = true; }
      g.fillStyle = '#555555'; g.font = '400 24px Inter, sans-serif'; g.textAlign = 'center'; g.fillText('Scan at the entrance', 1675, 925);
      // footer
      g.fillStyle = RED; g.fillRect(0, H - 73, W, 73);
      if (logo) { var lh = 44, lw = logo.width * lh / logo.height; g.drawImage(logo, 82, H - 73 + (73 - lh) / 2, lw, lh); }
      g.fillStyle = '#FFFFFF'; g.textBaseline = 'middle';
      if (textLogo) { g.font = '800 40px Inter, sans-serif'; g.textAlign = 'left'; g.fillText('KSN', 82, H - 36); }
      g.font = '400 30px Inter, sans-serif'; g.textAlign = 'center'; g.fillText('One ticket = one entry. Valid once.', W / 2, H - 36);
      g.font = '400 37px Inter, sans-serif'; g.textAlign = 'right'; g.fillText(S.domain, W - 82, H - 36);
    }
  };

  /* ---------- PDF: one page per ticket ---------- */
  KSN.ticketsPDF = function (tickets) {
    return KSN.loadScript(KSN.LIBS.pdf, 'jspdf').then(function (lib) {
      // Locked PDF: opens without a password, can be printed, but editing, copying and taking parts out are
      // switched off (owner password is random and never stored). The ticket itself is a flat picture: no text to edit.
      var owner = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      var pdf = new lib.jsPDF({ orientation: 'landscape', unit: 'mm', format: [297, 167.0625],
        encryption: { userPassword: '', ownerPassword: owner, userPermissions: ['print'] } });
      var i = 0;
      function next() {
        if (i >= tickets.length) return pdf;
        var c = document.createElement('canvas'), t = tickets[i];
        return KSN.drawTicket(c, t).then(function () {
          if (i > 0) pdf.addPage([297, 167.0625], 'landscape');
          pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 297, 167.0625);
          pdf.setProperties({ title: 'KSN Events tickets', subject: t.eventName, creator: 'KSN Events' });
          i++; return next();
        });
      }
      return next();
    });
  };
  KSN.downloadBlob = function (blob, file) {
    var url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = file;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  };
  /* file name for one ticket: KSN-ticket-2-of-3-Elise-Uwase-KSN-7F3K-92QX.pdf */
  KSN.ticketFileName = function (t) {
    var who = String(t.label || t.holder || 'Guest').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'Guest';
    return 'KSN-ticket-' + t.n + '-of-' + t.of + '-' + who + '-' + t.id + '.pdf';
  };
  KSN.downloadTicketsPDF = function (tickets, file) {
    return KSN.ticketsPDF(tickets).then(function (pdf) { KSN.downloadBlob(pdf.output('blob'), file); });
  };

  /* ---------- email the tickets to the buyer: one PDF attachment per ticket ----------
     Needs SITE.ticketEmailEndpoint (the Supabase "send-tickets" function). Resolves { sent: true|false, reason }. */
  KSN.emailTickets = function (order, tickets) {
    if (!S.ticketEmailEndpoint) return Promise.resolve({ sent: false, reason: 'not-connected' });
    var pdfs = [], i = 0;
    function next() {   // one after the other, so a phone doesn't draw all tickets at once
      if (i >= tickets.length) return Promise.resolve();
      var t = tickets[i++];
      return KSN.ticketsPDF([t]).then(function (pdf) {
        pdfs.push({ fileName: KSN.ticketFileName(t), pdfBase64: pdf.output('datauristring').split(',')[1] });
        return next();
      });
    }
    return next().then(function () {
      return fetch(S.ticketEmailEndpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: order.email, name: order.name, orderId: order.id, eventTitle: order.eventTitle,
          tickets: tickets.map(function (t) { return { id: t.id, holder: t.holder || t.label, tier: t.tier }; }),
          pdfs: pdfs
        })
      });
    }).then(function (r) { return { sent: r.ok, reason: r.ok ? '' : 'error ' + r.status }; })
      .catch(function (e) { return { sent: false, reason: e.message }; });
  };

  /* old name kept for any page still calling it */
  KSN.downloadCanvas = function (canvas, file) {
    var url;
    try { url = canvas.toDataURL('image/jpeg', 0.92); } catch (e) { KSN.toast('Could not create the image in this browser.'); return; }
    var a = document.createElement('a'); a.href = url; a.download = file;
    document.body.appendChild(a); a.click(); a.remove();
  };

  /* eye button inside a password box (button.eye next to the input): show / hide the password */
  var EYE_ON = '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
  var EYE_OFF = '<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>';
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button.eye');
    if (!b) return;
    var box = b.closest('label, .lg-field'), pw = box && box.querySelector('input');
    if (!pw) return;
    e.preventDefault();
    var show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    b.setAttribute('aria-pressed', show ? 'true' : 'false');
    var svg = b.querySelector('svg'); if (svg) svg.innerHTML = show ? EYE_OFF : EYE_ON;
    pw.focus();
  });

  document.addEventListener('DOMContentLoaded', KSN.renderChrome);
})();
