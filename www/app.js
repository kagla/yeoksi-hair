// 문의를 화면 이동 없이 보낸다. 실패하면 쓴 내용이 그대로 남는다.
(function () {
  var form = document.getElementById('form'), say = document.getElementById('say'), done = document.getElementById('done');
  if (!form || !window.fetch || !window.AbortController) return;
  var button = form.querySelector('button'), label = button.textContent, busy = false;

  // 같은 문의를 다시 눌러도 메일이 두 통 가지 않게 하는 표. 내용을 고치면 새로 만든다.
  function newToken() {
    var bytes = crypto.getRandomValues(new Uint8Array(16));
    form.elements.token.value = Array.from(bytes, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  newToken();
  form.addEventListener('input', function () { if (!busy) newToken(); });

  function fail(message) {
    say.textContent = message + ' 쓰신 내용은 그대로 있습니다.';
    say.hidden = false;
    say.scrollIntoView({ block: 'nearest' });
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (busy) return;
    var body = new FormData(form), stop = new AbortController();
    var timer = setTimeout(function () { stop.abort(); }, 80000);
    busy = true; button.disabled = true; button.textContent = '보내는 중입니다'; say.hidden = true;
    form.querySelectorAll('input,textarea,select').forEach(function (el) { el.disabled = true; });
    fetch(form.getAttribute('action'), { method: 'POST', body: body, headers: { Accept: 'application/json' }, signal: stop.signal })
      .then(function (r) { return r.json(); })
      .then(function (data) {
        if (data.ok !== true || !data.number) { fail(data.message || '보내지 못했습니다.'); return; }
        document.getElementById('number').textContent = data.number;
        form.reset(); newToken(); form.hidden = true; done.hidden = false; done.focus();
      })
      .catch(function () { fail('접수됐는지 확인하지 못했습니다. 다시 보내기를 눌러주세요. 이미 접수됐다면 두 번 가지 않습니다.'); })
      .finally(function () {
        clearTimeout(timer); busy = false; button.disabled = false; button.textContent = say.hidden ? label : '다시 보내기';
        form.querySelectorAll('input,textarea,select').forEach(function (el) { el.disabled = false; });
      });
  });
  document.getElementById('again').addEventListener('click', function () { done.hidden = true; form.hidden = false; form.elements.name.focus(); });
})();

// 머리 바꿔 보기. 글자를 먼저 보여준 뒤에 3D를 불러오고, 문제가 생기면 사진으로 바꾼다.
(function () {
  // 이름과, 가격표에서 찾아 더할 줄의 이름
  var LENGTHS = ['단발', '중단발', '긴 머리'];
  var WAVES = [['생머리', []], ['굵은 웨이브', ['굵은 웨이브펌']], ['잔 웨이브', ['잔 웨이브펌']]];
  var COLORS = [['검정', '#120e0d', '#120e0d', []], ['갈색', '#3f2214', '#4a2818', ['전체 염색']], ['구리', '#7a3012', '#8a3a16', ['전체 염색']], ['베이지', '#8a6a48', '#a98558', ['탈색', '전체 염색']], ['와인', '#4d1020', '#5c1628', ['전체 염색']]];
  var ALWAYS = ['여성 커트'], LONG = '긴 머리 추가';   // 긴 머리에 펌이나 염색을 하면 LONG 을 더한다.
  var root = document.documentElement, $ = function (id) { return document.getElementById(id); };
  var canvas = $('cv'), message = document.querySelector('[name=message]'), scene = null, now = [1, 0, 1], filled = '';

  // 가격표에 적힌 값을 읽는다. 숫자가 아니거나 표에 없으면 null.
  function price(name) {
    var found = null; document.querySelectorAll('#ct li').forEach(function (li) { var p = li.querySelector('.p').textContent; if (li.querySelector('b').textContent === name && /^[\d,]+원$/.test(p)) found = Number(p.replace(/[^\d]/g, '')); });
    return found;
  }
  function draw() {
    var more = WAVES[now[1]][1].concat(COLORS[now[2]][3]), names = ALWAYS.concat(more, now[0] === 2 && more.length ? [LONG] : []), total = 0;
    names.forEach(function (n) { var p = price(n); total = p === null || total === null ? null : total + p; });
    [['len', 0], ['wav', 1], ['col', 2]].forEach(function (x) { $(x[0]).querySelectorAll('button').forEach(function (b, i) { b.setAttribute('aria-pressed', String(i === now[x[1]])); }); });
    $('cname').textContent = COLORS[now[2]][0]; $('total').textContent = total === null ? '상담 후 안내' : total.toLocaleString('ko-KR') + '원'; $('parts').textContent = names.join(' + ');
    if (scene) scene.set({ length: now[0], wave: now[1], color: COLORS[now[2]][1], end: COLORS[now[2]][2] });
  }
  window.refreshPrice = draw;
  function button(box, text, i, k) { var b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.addEventListener('click', function () { now[k] = i; draw(); }); $(box).appendChild(b); return b; }
  LENGTHS.forEach(function (n, i) { button('len', n, i, 0); }); WAVES.forEach(function (w, i) { button('wav', w[0], i, 1); });
  COLORS.forEach(function (c, i) { var b = button('col', '', i, 2); b.style.setProperty('--c', c[2]); b.setAttribute('aria-label', c[0]); b.title = c[0]; });
  document.querySelectorAll('[data-look]').forEach(function (b) { b.addEventListener('click', function () { now = b.dataset.look.split(',').map(Number); draw(); scrollTo({ top: 0 }); }); });
  document.querySelectorAll('[data-who]').forEach(function (b) { b.addEventListener('click', function () { $('kind').value = b.dataset.who; $('ask').scrollIntoView(); }); });
  $('book').addEventListener('click', function () {
    var text = '원하는 머리: ' + LENGTHS[now[0]] + ', ' + WAVES[now[1]][0] + ', ' + COLORS[now[2]][0] + '\n원하는 날짜: ';
    if (!message.value || message.value === filled) { message.value = filled = text; message.dispatchEvent(new Event('input', { bubbles: true })); }
    $('ask').scrollIntoView();
  });
  // 미리 채운 글에 날짜를 적지 않으면 보내지 않는다.
  function check() { message.setCustomValidity(/원하는 날짜:\s*$/.test(message.value) ? '원하는 날짜를 적어 주세요.' : ''); }
  message.addEventListener('input', check); message.form.addEventListener('reset', function () { setTimeout(check); });
  function show(on) { document.querySelectorAll('.three').forEach(function (f) { f.hidden = !on; }); }
  function flat() { scene = null; root.classList.remove('d3'); show(false); }
  if (!root.classList.contains('d3')) return;
  show(true); draw();
  function load() {
    import('./scene.js').then(function (m) { return m.start(canvas, { still: matchMedia('(prefers-reduced-motion: reduce)').matches, onLost: flat, cover: function () { var c = canvas.getBoundingClientRect(), d = document.querySelector('.dock').getBoundingClientRect(); return Math.max(0, c.bottom - d.top); } }); }).then(function (s) { scene = s; draw(); canvas.classList.add('on'); }).catch(flat);
  }
  if (document.readyState === 'complete') load(); else addEventListener('load', load);
})();

// 엑셀 파일이나 구글 시트에 적은 가격과 소식을 보여준다. 읽지 못하면 index.html 에 적힌 내용이 그대로 남는다.
(function () {
  if (!window.fetch) return;
  var last = '';
  // 시트에 적힌 글은 태그로 해석하지 않고 글자로만 넣는다.
  function add(parent, tag, text, name) {
    var el = document.createElement(tag);
    if (text) el.textContent = text;
    if (name) el.className = name;
    parent.appendChild(el);
    return el;
  }
  function drawMenu(items) {
    var box = document.getElementById('ct'), groups = {}; box.textContent = '';
    items.forEach(function (item) {
      var name = item.group || '시술', list = groups['$' + name];
      if (!list) { var one = add(box, 'article'); add(one, 'h3', name); list = groups['$' + name] = add(one, 'ul'); }
      var li = add(list, 'li'), price = item.soldout ? '지금은 하지 않습니다' : /^[\d,]+$/.test(item.price) ? Number(item.price.replace(/,/g, '')).toLocaleString('ko-KR') + '원' : item.price;
      add(li, 'b', item.name); add(li, 'span', item.text, 'd'); add(li, 'span', price, 'p');
    });
    window.refreshPrice();
  }
  function drawNews(items) {
    var section = document.getElementById('news'), box = section.querySelector('.two > div'), notice = document.getElementById('notice'), top = null;
    box.textContent = ''; section.hidden = !items.length;
    document.querySelector('header nav a[href="#news"]').hidden = !items.length;
    items.forEach(function (item) {
      var one = add(box, 'details'), head = add(one, 'summary', item.title);
      if (item.date) add(head, 'span', item.date);
      if (item.text) add(one, 'p', item.text);
      if (item.top && !top) top = { title: item.title, one: one };
    });
    notice.hidden = !top;
    if (top) { notice.textContent = top.title; notice.onclick = function () { top.one.open = true; }; }
  }
  function draw(data) {
    var now = JSON.stringify([data.menu, data.news]);
    if (now !== last) { last = now; if (data.menu) drawMenu(data.menu); if (data.news) drawNews(data.news); }
    return data;
  }
  function read(url) { return fetch(url, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(draw); }
  // 읽어 둔 내용을 먼저 보여준다. 구글 시트를 쓰고 1분이 지난 것이면 시트를 다시 읽는다.
  read('content.php').then(function (data) { if (data.more) return read('content.php?refresh=1'); }).catch(function () {});
})();
