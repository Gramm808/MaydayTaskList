(function () {
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function asset(src) {
    return /^(https?:)?\/\//.test(src) || src.charAt(0) === '/' ? src : '/' + src;
  }
  function loadData() {
    return fetch('/tasks.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    });
  }

  var STATUS = {
    'waiting-material': 'Waiting on material',
    'ready': 'Ready to work',
    'in-progress': 'In progress',
    'waiting-other': 'Waiting on another task or crew',
    'not-started': 'Not started',
    'question': 'Question to answer'
  };
  function field(label, text) {
    var d = el('div', 'field');
    d.appendChild(el('span', 'flabel', label + ': '));
    d.appendChild(document.createTextNode(text));
    return d;
  }

  var LONG_DESC = 350;
  // Description text; [label](/path) becomes a link (same-site paths or http(s) only), opens in a new tab.
  function descNode(text) {
    var d = el('div', 'desc');
    var re = /\[([^\]]+)\]\(((?:\/|https?:\/\/)[^)\s]+)\)/g, last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) d.appendChild(document.createTextNode(text.slice(last, m.index)));
      var link = el('a', 'desc-link', m[1]); link.href = m[2];
      link.target = '_blank'; link.rel = 'noopener';
      d.appendChild(link);
      last = re.lastIndex;
    }
    if (last < text.length) d.appendChild(document.createTextNode(text.slice(last)));
    if (text.length <= LONG_DESC) return d;
    var wrap = el('div', 'desc-wrap');
    d.className = 'desc clamped';
    var btn = el('button', 'more-toggle', 'Show more'); btn.type = 'button';
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', function () {
      var open = d.classList.toggle('clamped') === false;
      btn.textContent = open ? 'Show less' : 'Show more';
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    wrap.appendChild(d); wrap.appendChild(btn);
    return wrap;
  }

  function makeCard(t, isDone, kids, isSub) {
    var card = el('article', 'card' + (isDone ? ' done' : '') + (isSub ? ' subtask' : '') + (t.category ? ' cat-' + t.category : ''));
    if (t.id) card.id = t.id;
    var top = el('div', 'top');
    top.appendChild(el('div', 'num', isDone ? t.id + ' ✓' : t.id));
    var body = el('div');
    body.appendChild(el('div', 'loc', t.location || ''));
    body.appendChild(descNode(t.description || ''));
    var chips = el('div', 'chips');
    if (t.status && STATUS[t.status]) chips.appendChild(el('span', 'chip status-' + t.status, STATUS[t.status]));
    if (chips.childNodes.length) body.appendChild(chips);
    top.appendChild(body);
    card.appendChild(top);

    var more = el('details', 'more');
    var rows = [];
    if (t.current_state) rows.push(['Current state', t.current_state]);
    if (t.materials) rows.push(['Materials', t.materials]);
    if (t.note) rows.push(['Note', t.note]);
    if (!isDone && t.assigned) rows.push(['Assigned to', t.assigned]);
    if (isDone && t.completed_by) rows.push(['Completed by', t.completed_by]);
    if (rows.length) {
      more.appendChild(el('summary', null, 'Details'));
      rows.forEach(function (r) { more.appendChild(field(r[0], r[1])); });
    }

    var before = t.images || [];
    var after = isDone ? (t.after_images || []) : [];
    function makeGrid(srcs, label) {
      var grid = el('div', 'imgs' + (srcs.length > 1 ? ' multi' : ''));
      srcs.forEach(function (src) {
        var a = el('a'); a.href = asset(src); a.target = '_blank'; a.rel = 'noopener';
        var im = el('img'); im.src = asset(src); im.loading = 'lazy';
        im.alt = (label ? label + ' – ' : '') + 'Item ' + t.id + (t.location ? ' – ' + t.location : '');
        a.appendChild(im); grid.appendChild(a);
      });
      return grid;
    }
    if (after.length && before.length) {
      var toggle = el('div', 'ba-toggle');
      var bBtn = el('button', null, 'Before'); var aBtn = el('button', null, 'After');
      bBtn.type = 'button'; aBtn.type = 'button';
      var holder = el('div');
      function show(which) {
        var isAfter = which === 'after';
        bBtn.setAttribute('aria-pressed', String(!isAfter));
        aBtn.setAttribute('aria-pressed', String(isAfter));
        holder.textContent = '';
        holder.appendChild(isAfter ? makeGrid(after, 'After') : makeGrid(before, 'Before'));
      }
      bBtn.addEventListener('click', function () { show('before'); });
      aBtn.addEventListener('click', function () { show('after'); });
      toggle.appendChild(bBtn); toggle.appendChild(aBtn);
      card.appendChild(toggle); card.appendChild(holder);
      show('after');
    } else if (before.length || after.length) {
      card.appendChild(makeGrid(before.length ? before : after, ''));
    }
    if (rows.length) card.appendChild(more);
    if (kids && kids.length) {
      var doneKids = kids.filter(function (k) { return k.done; }).length;
      var sdet = el('details', 'subtasks');
      var ssum = el('summary', null, 'Sub-tasks ');
      ssum.appendChild(el('span', 'count', '(' + (kids.length - doneKids) + ' open' + (doneKids ? ' · ' + doneKids + ' done' : '') + ')'));
      sdet.appendChild(ssum);
      kids.filter(function (k) { return !k.done; }).forEach(function (k) { sdet.appendChild(makeCard(k, false, null, true)); });
      kids.filter(function (k) { return k.done; }).forEach(function (k) { sdet.appendChild(makeCard(k, true, null, true)); });
      card.appendChild(sdet);
    }
    return card;
  }

  function renderPunchList(data, category) {
    var list = document.getElementById('list');
    var items = (data.tasks || []).filter(function (t) { return t.category === category; });
    var open = items.filter(function (t) { return !t.done; });
    var done = items.filter(function (t) { return t.done; });

    // Sub-tasks: an item with "parent": "<id>" renders inside that parent's card when the parent is on this page.
    var ids = {};
    items.forEach(function (t) { ids[t.id] = true; });
    var kidsOf = {};
    items.forEach(function (t) {
      if (t.parent && ids[t.parent] && t.parent !== t.id) (kidsOf[t.parent] = kidsOf[t.parent] || []).push(t);
    });
    function isKid(t) { return !!(t.parent && ids[t.parent] && t.parent !== t.id); }
    var topOpen = open.filter(function (t) { return !isKid(t); });
    var topDone = done.filter(function (t) { return !isKid(t); });

    var sub = [];
    if (data.updated) sub.push('Updated ' + data.updated);
    sub.push(open.length + ' open' + (done.length ? ' · ' + done.length + ' done' : ''));
    document.getElementById('sub').textContent = sub.join(' · ');

    list.textContent = '';
    topOpen.forEach(function (t) { list.appendChild(makeCard(t, false, kidsOf[t.id])); });
    if (!open.length) list.appendChild(el('div', 'note center', items.length ? 'No open items.' : 'No items yet.'));

    if (done.length) {
      var det = el('details', 'done-group');
      var sum = el('summary', null, 'Completed ');
      sum.appendChild(el('span', 'count', '(' + done.length + ')'));
      det.appendChild(sum);
      topDone.forEach(function (t) { det.appendChild(makeCard(t, true, kidsOf[t.id])); });
      list.appendChild(det);
    }
  }

  function renderCounts(data) {
    var spans = document.querySelectorAll('[data-open-count]');
    Array.prototype.forEach.call(spans, function (s) {
      var cat = s.getAttribute('data-open-count');
      var n = (data.tasks || []).filter(function (t) { return t.category === cat && !t.done; }).length;
      s.textContent = n + ' open';
    });
  }

  function shortText(t, n) {
    var first = String(t.description || '').split('\n')[0].trim();
    if (first.length <= n) return first;
    var cut = first.slice(0, n), sp = cut.lastIndexOf(' ');
    if (sp > n * 0.6) cut = cut.slice(0, sp);
    return cut.replace(/[\s.,;:-]+$/, '') + '…';
  }

  function renderPriorities(data) {
    var box = document.getElementById('priorities');
    var list = document.getElementById('priority-list');
    if (!box || !list) return;
    var byId = {};
    (data.tasks || []).forEach(function (t) { byId[t.id] = t; });
    var items = (data.priorities || []).map(function (id) { return byId[id]; })
      .filter(function (t) { return t && !t.done; });
    list.textContent = '';
    items.forEach(function (t) {
      var page = t.category === 'electrical' ? '/electrical.html' : '/mechanical.html';
      var a = el('a', 'pri-link cat-' + t.category);
      a.href = page + '#' + encodeURIComponent(t.id); a.target = '_blank'; a.rel = 'noopener';
      a.appendChild(el('span', 'num', t.id));
      a.appendChild(el('span', 'pri-text', shortText(t, 28)));
      list.appendChild(a);
    });
    box.hidden = items.length === 0;
  }

  function goToHash() {
    var id = decodeURIComponent((location.hash || '').slice(1));
    if (!id) return;
    var target = document.getElementById(id);
    if (!target) return;
    for (var g = target.parentElement; g; g = g.parentElement) {
      if (g.tagName === 'DETAILS') g.open = true;
    }
    target.scrollIntoView({ block: 'start' });
    target.classList.add('flash');
    setTimeout(function () { target.classList.remove('flash'); }, 2500);
  }

  var body = document.body;
  var category = body.getAttribute('data-punchlist');
  var wantsCounts = document.querySelector('[data-open-count]');
  var wantsPriorities = document.getElementById('priorities');
  if (!category && !wantsCounts && !wantsPriorities) return;

  loadData().then(function (data) {
    if (category) {
      renderPunchList(data, category); goToHash();
      // Images load after the cards render and can shift the layout; re-align once unless the reader has already scrolled.
      var moved = false;
      ['wheel', 'touchmove', 'keydown'].forEach(function (ev) { window.addEventListener(ev, function () { moved = true; }, { passive: true, once: true }); });
      var realign = function () {
        if (moved || !location.hash) return;
        var t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (t) t.scrollIntoView({ block: 'start' });
      };
      window.addEventListener('load', realign);
      setTimeout(realign, 1200);
    }
    if (wantsCounts) renderCounts(data);
    if (wantsPriorities) renderPriorities(data);
  }).catch(function () {
    if (category) {
      var list = document.getElementById('list');
      list.textContent = '';
      list.appendChild(el('div', 'note center', 'Could not load the punch list.'));
    }
  });
})();
