/* THE KID NEWS — 호 상세 페이지(issue.html / /issues/:no) 스크립트 */
(function () {
  'use strict';

  var $ = function (sel) { return document.querySelector(sel); };
  var yearEl = $('#year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
  function nl2br(s) { return esc(s).replace(/\n/g, '<br>'); }

  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  function formatDate(iso) {
    if (!iso) return '';
    var p = String(iso).split('-').map(Number);
    if (p.length !== 3 || p.some(isNaN)) return iso;
    var d = new Date(p[0], p[1] - 1, p[2]);
    return p[0] + '년 ' + p[1] + '월 ' + p[2] + '일 (' + WEEKDAYS[d.getDay()] + ')';
  }
  function pad2(n) { return String(n).padStart(2, '0'); }

  function toast(msg) {
    var el = $('#toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }

  function getIssueNo() {
    var m = window.location.pathname.match(/\/issues\/(\d+)/);
    if (m) return m[1];
    var q = new URLSearchParams(window.location.search).get('no');
    return q && /^\d+$/.test(q) ? q : '';
  }

  // ---------- 섹션 렌더링 ----------

  function newsSection(news) {
    if (!Array.isArray(news) || !news.length) return '';
    var cards = news.map(function (n) {
      n = n || {};
      var kw = Array.isArray(n.keywords) && n.keywords.length
        ? '<ul class="chips" aria-label="핵심 단어">' + n.keywords.map(function (k) { return '<li>' + esc(k) + '</li>'; }).join('') + '</ul>'
        : '';
      var figure = n.image
        ? '<figure class="card-figure"><img src="' + esc(n.image) + '" alt="' + esc(n.title || '뉴스 그림') + '" loading="lazy"></figure>'
        : '';
      return [
        '<article class="card">',
        '  <div class="news-layout">',
        '    <div>',
        n.category ? '      <span class="card-kicker">' + esc(n.category) + '</span>' : '',
        '      <h3 class="card-title">' + esc(n.title || '') + '</h3>',
        n.subtitle ? '      <p class="card-subtitle">' + esc(n.subtitle) + '</p>' : '',
        n.body ? '      <p class="card-text">' + nl2br(n.body) + '</p>' : '',
        '      ' + kw,
        n.question ? '      <div class="info-box"><strong>💭 생각 톡톡!</strong> ' + esc(n.question) + '</div>' : '',
        '    </div>',
        '    ' + figure,
        '  </div>',
        '</article>'
      ].filter(Boolean).join('\n');
    }).join('\n');
    return '<section class="editorial" id="sec-news">'
      + '<div class="editorial-head"><span class="corner-tag">🗞️ 어린이 뉴스</span><h2>오늘의 어린이 뉴스</h2></div>'
      + cards + '</section>';
  }

  function breakdownHtml(items) {
    if (!Array.isArray(items) || !items.length) return '';
    var lis = items.map(function (it) {
      if (it && typeof it === 'object') {
        if (it.ch) {
          return '<li><span class="ch">' + esc(it.ch) + '</span>'
            + (it.sound ? '<span class="sound">' + esc(it.sound) + '</span>' : '')
            + (it.desc ? '<span class="desc">' + esc(it.desc) + '</span>' : '') + '</li>';
        }
        return '<li>' + esc(it.text || it.title || it.desc || JSON.stringify(it)) + '</li>';
      }
      return '<li>' + esc(it) + '</li>';
    }).join('');
    return '<ul class="breakdown-list">' + lis + '</ul>';
  }

  function panelsHtml(panels) {
    if (!Array.isArray(panels) || !panels.length) return '';
    return '<ol class="panels" aria-label="4컷 만화 줄거리">' + panels.map(function (p, i) {
      return '<li><span class="num">' + (i + 1) + '</span><span>' + esc(p) + '</span></li>';
    }).join('') + '</ol>';
  }

  function speechesHtml(speeches) {
    if (!Array.isArray(speeches) || !speeches.length) return '';
    var rows = speeches.map(function (sp) {
      sp = sp || {};
      var left = sp.left ? '<span class="speech">' + esc(sp.left) + '</span>' : '<span></span>';
      var right = sp.right ? '<span class="speech right">' + esc(sp.right) + '</span>' : '<span></span>';
      return '<div class="speech-row">' + left + right + '</div>';
    }).join('');
    return '<div class="speeches" aria-label="4컷 만화 대사">' + rows + '</div>';
  }

  function comicGridHtml(v) {
    var panels = Array.isArray(v.panels) ? v.panels : [];
    var speeches = Array.isArray(v.speeches) ? v.speeches : [];
    var count = Math.max(panels.length, speeches.length, 4);
    if (!v.image || count !== 4) return '';
    var cells = [];
    for (var i = 0; i < 4; i++) {
      var sp = speeches[i] || {};
      var caption = panels[i] || '';
      var speechRow = '';
      if (sp.left || sp.right) {
        speechRow = '<div class="comic-cell-speeches">'
          + (sp.left ? '<span class="speech">' + esc(sp.left) + '</span>' : '<span></span>')
          + (sp.right ? '<span class="speech right">' + esc(sp.right) + '</span>' : '<span></span>')
          + '</div>';
      }
      cells.push(
        '<div class="comic-cell">'
        + '<div class="comic-cell-stage">'
        + '<img class="comic-quad q' + i + '" src="' + esc(v.image) + '" alt="' + esc((v.title || '') + ' ' + (i + 1) + '컷') + '" loading="lazy">'
        + '<span class="comic-badge">' + (i + 1) + '</span>'
        + '</div>'
        + speechRow
        + (caption ? '<p class="comic-cell-caption">' + esc(caption) + '</p>' : '')
        + '</div>'
      );
    }
    return '<div class="comic-grid-4" aria-label="4컷 만화">' + cells.join('') + '</div>';
  }

  function vocabCard(v) {
    v = v || {};
    var parts = [];
    if (v.type) parts.push('<span class="card-kicker">' + esc(v.type) + '</span>');
    parts.push('<h3 class="card-title">' + esc(v.title || '') + '</h3>');
    if (v.subtitle) parts.push('<p class="card-subtitle">' + esc(v.subtitle) + '</p>');
    var has4Cut = !!(v.image && ((Array.isArray(v.panels) && v.panels.length === 4) || (Array.isArray(v.speeches) && v.speeches.length === 4)));
    if (has4Cut) {
      parts.push(comicGridHtml(v));
    } else if (v.image) {
      parts.push('<figure class="card-figure"><img src="' + esc(v.image) + '" alt="' + esc((v.title || '') + ' 4컷 만화') + '" loading="lazy"></figure>');
    }
    if (v.meaning) parts.push('<div class="info-box"><strong>뜻</strong> ' + nl2br(v.meaning) + '</div>');
    if (v.breakdownTitle || (Array.isArray(v.breakdown) && v.breakdown.length)) {
      parts.push((v.breakdownTitle ? '<p class="section-note" style="margin:10px 0 2px;font-weight:800;color:var(--amber);">' + esc(v.breakdownTitle) + '</p>' : '') + breakdownHtml(v.breakdown));
    }
    if (!has4Cut) {
      parts.push(panelsHtml(v.panels));
      parts.push(speechesHtml(v.speeches));
    }
    if (v.example) parts.push('<div class="info-box plain"><strong>예문 · 예시</strong> ' + nl2br(v.example) + '</div>');
    if (v.lesson) parts.push('<div class="info-box green"><strong>교훈 · 포인트</strong> ' + nl2br(v.lesson) + '</div>');
    if (v.summary) parts.push('<p class="summary-line">오늘의 한 줄 정리! ' + esc(v.summary) + '</p>');
    return '<article class="card">' + parts.filter(Boolean).join('\n') + '</article>';
  }

  function vocabSection(vocabs) {
    if (!Array.isArray(vocabs) || !vocabs.length) return '';
    var single = vocabs.length === 1;
    return '<section class="editorial" id="sec-vocab">'
      + '<div class="editorial-head"><span class="corner-tag">📚 오늘의 어휘</span><h2>' + (single ? '오늘의 어휘 · ' + esc(vocabs[0].type || '한 마디') : '오늘의 어휘와 표현') + '</h2></div>'
      + vocabs.map(vocabCard).join('\n')
      + '</section>';
  }

  function historySection(h) {
    if (!h || typeof h !== 'object') return '';
    var parts = [];
    parts.push('<h3 class="card-title">' + esc(h.title || '') + '</h3>');
    if (h.subtitle) parts.push('<p class="card-subtitle">' + esc(h.subtitle) + '</p>');
    if (h.era) parts.push('<div class="info-box"><strong>시대</strong> ' + esc(h.era) + '</div>');
    if (h.meaning) parts.push('<div class="info-box"><strong>한 줄 소개</strong> ' + nl2br(h.meaning) + '</div>');

    var figure = h.image
      ? '<figure class="card-figure"><img src="' + esc(h.image) + '" alt="' + esc((h.title || '한국사 인물') + ' 그림') + '" loading="lazy"></figure>'
      : '';
    var bodyText = '';
    if (h.story) bodyText += '<p class="card-text">' + nl2br(h.story) + '</p>';
    if (h.example) bodyText += '<div class="info-box plain"><strong>핵심 키워드</strong> ' + esc(h.example) + '</div>';
    if (h.point) bodyText += '<div class="info-box"><strong>꼭 기억할 포인트</strong> ' + nl2br(h.point) + '</div>';

    if (figure || bodyText) {
      parts.push('<div class="news-layout" style="margin-top:8px;"><div>' + bodyText + '</div>' + figure + '</div>');
    }

    var listTitle = h.achievements && h.achievements.length ? '대표 업적과 주요 내용' : (h.breakdownTitle || '');
    var listItems = (h.achievements && h.achievements.length) ? h.achievements : h.breakdown;
    if (Array.isArray(listItems) && listItems.length) {
      parts.push((listTitle ? '<p class="section-note" style="margin:12px 0 2px;font-weight:800;color:var(--amber);">' + esc(listTitle) + '</p>' : '') + breakdownHtml(listItems));
    }
    parts.push(panelsHtml(h.panels));
    parts.push(speechesHtml(h.speeches));
    if (h.lesson) parts.push('<div class="info-box green"><strong>교훈 · 포인트</strong> ' + nl2br(h.lesson) + '</div>');
    if (h.summary) parts.push('<p class="summary-line">오늘의 한 줄 정리! ' + esc(h.summary) + '</p>');

    return '<section class="editorial" id="sec-history">'
      + '<div class="editorial-head"><span class="corner-tag">🏯 한국사 인물</span><h2>한국사 인물 이야기</h2></div>'
      + '<article class="card">' + parts.filter(Boolean).join('\n') + '</article>'
      + '</section>';
  }

  function manuscriptGrid(text) {
    var chars = Array.from(String(text || '')).slice(0, 120);
    if (!chars.length) return '';
    var cells = chars.map(function (ch) {
      return '<span>' + (ch === ' ' ? '' : esc(ch)) + '</span>';
    }).join('');
    return '<div class="copywriting-grid" aria-hidden="true">' + cells + '</div>';
  }

  function copywritingSection(detail, flatText) {
    var items = [];
    if (detail && Array.isArray(detail.items) && detail.items.length) {
      items = detail.items.slice(0, 3).map(function (it) {
        return { label: it.label || '오늘의 문장', text: it.text || '' };
      });
    } else if (flatText) {
      items = [{ label: '오늘의 문장', text: flatText }];
    }
    if (!items.length) return '';

    var boxes = items.map(function (it) {
      return '<div class="copywriting-box" style="margin-bottom:12px;">'
        + '<div class="copywriting-label">' + esc(it.label) + '</div>'
        + '<div class="copywriting-text">' + esc(it.text) + '</div>'
        + manuscriptGrid(it.text)
        + '</div>';
    }).join('');

    return '<section class="editorial" id="sec-copywriting">'
      + '<div class="editorial-head"><span class="corner-tag">✍️ 오늘의 필사</span><h2>' + esc((detail && detail.title) || '오늘의 필사 문장') + '</h2></div>'
      + '<article class="card">'
      + ((detail && detail.subtitle) ? '<p class="card-subtitle">' + esc(detail.subtitle) + '</p>' : '')
      + boxes
      + '</article></section>';
  }

  function hanjaSection(list, flatHanja) {
    var cards = [];
    if (Array.isArray(list) && list.length) {
      cards = list.map(function (h) {
        h = h || {};
        return '<div class="hanja-card">'
          + '<div class="hanja-char">' + esc(h.char || '') + '</div>'
          + '<div class="hanja-reading">' + esc(h.reading || '') + (h.strokes ? ' (' + esc(h.strokes) + '획)' : '') + '</div>'
          + (h.tip ? '<p><strong>팁</strong> ' + esc(h.tip) + '</p>' : '')
          + (h.words ? '<p class="hanja-words"><strong>단어</strong> ' + esc(h.words) + '</p>' : '')
          + '</div>';
      }).join('');
    } else if (flatHanja) {
      cards = '<div class="hanja-card"><div class="hanja-char">' + esc(flatHanja) + '</div></div>';
    }
    if (!cards) return '';
    return '<section class="editorial" id="sec-hanja">'
      + '<div class="editorial-head"><span class="corner-tag">🈴 8급 한자</span><h2>오늘의 8급 한자</h2></div>'
      + '<div class="hanja-grid">' + cards + '</div>'
      + '</section>';
  }

  function flatOverviewSection(issue) {
    var hasDetail = (Array.isArray(issue.news) && issue.news.length)
      || (Array.isArray(issue.vocabs) && issue.vocabs.length)
      || (issue.history && typeof issue.history === 'object')
      || (issue.copywritingDetail && typeof issue.copywritingDetail === 'object')
      || (Array.isArray(issue.hanjaDetail) && issue.hanjaDetail.length);
    if (hasDetail) return '';
    var rows = [];
    if (issue.vocabTitle || issue.vocabDesc) {
      rows.push('<div class="info-box plain"><strong>📚 ' + esc(issue.vocabTitle || '오늘의 어휘') + '</strong><br>' + esc(issue.vocabDesc || '') + '</div>');
    }
    if (issue.historyTitle || issue.historyDesc) {
      rows.push('<div class="info-box plain"><strong>🏯 ' + esc(issue.historyTitle || '한국사 인물') + '</strong><br>' + esc(issue.historyDesc || '') + '</div>');
    }
    if (issue.copywriting) {
      rows.push('<div class="info-box quote"><strong>✍️ 오늘의 필사 문장</strong><br>' + esc(issue.copywriting) + '</div>');
    }
    if (issue.hanja) {
      rows.push('<div class="info-box plain"><strong>🈴 오늘의 8급 한자</strong><br>' + esc(issue.hanja) + '</div>');
    }
    if (!rows.length) return '';
    return '<section class="editorial" id="sec-overview">'
      + '<div class="editorial-head"><span class="corner-tag">📋 한눈에 보기</span><h2>이 번 호의 코너</h2></div>'
      + '<article class="card">' + rows.join('') + '</article></section>';
  }

  function pdfSection(issue) {
    if (!issue.pdfUrl) return '';
    var url = issue.pdfUrl;
    return '<section class="editorial" id="pdf-section">'
      + '<div class="editorial-head"><span class="corner-tag">📄 A4 PDF</span><h2>신문 PDF로 보기</h2></div>'
      + '<div class="pdf-viewer">'
      + '<iframe src="' + esc(url) + '#view=FitH" title="THE KID NEWS 제' + esc(issue.no) + '호 A4 PDF 미리보기" loading="lazy"></iframe>'
      + '<div class="pdf-viewer-foot">'
      + '<a class="btn btn-accent" href="' + esc(url) + '" download>⬇️ A4 PDF 다운로드</a>'
      + '<a class="btn" href="' + esc(url) + '" target="_blank" rel="noopener">📄 새 탭에서 PDF 열기</a>'
      + '</div></div>'
      + '<p class="section-note" style="margin-top:8px;">모바일에서는 PDF 미리보기가 보이지 않을 수 있어요. 위 버튼으로 PDF를 새 탭에서 열거나 다운로드해 주세요.</p>'
      + '</section>';
  }

  // ---------- SEO (정적 파일로 열린 경우 보완) ----------

  function setMeta(name, content, attr) {
    attr = attr || 'name';
    var sel = 'meta[' + attr + '="' + name + '"]';
    var el = document.head.querySelector(sel);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, name);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  }
  function setCanonical(href) {
    var el = document.head.querySelector('link[rel="canonical"]');
    if (!el) {
      el = document.createElement('link');
      el.setAttribute('rel', 'canonical');
      document.head.appendChild(el);
    }
    el.setAttribute('href', href);
  }

  // ---------- 메인 ----------

  function renderIssue(issue) {
    var badgesEl = $('#issue-badges');
    var tags = Array.isArray(issue.tags) ? issue.tags : [];
    badgesEl.innerHTML = tags.map(function (t, i) {
      var cls = i === 0 ? 'badge deep' : i === 1 ? 'badge blue' : i === 2 ? 'badge green' : 'badge';
      return '<span class="' + cls + '">' + esc(t) + '</span>';
    }).join('');

    $('#issue-no').textContent = 'No. ' + pad2(issue.no) + ' · 제' + issue.no + '호';
    $('#issue-date').textContent = formatDate(issue.date);
    $('#issue-title').textContent = issue.title || ('제' + issue.no + '호');
    $('#issue-subtitle').textContent = issue.subtitle || '';

    var lead = $('#issue-lead');
    if (issue.newsSummary) {
      lead.textContent = issue.newsSummary;
      lead.hidden = false;
    }

    var dl = $('#btn-download');
    var open = $('#btn-open-pdf');
    if (issue.pdfUrl) {
      dl.href = issue.pdfUrl;
      open.href = issue.pdfUrl;
      dl.hidden = false;
      open.hidden = false;
    } else {
      dl.hidden = true;
      open.hidden = true;
    }

    var html = [
      newsSection(issue.news),
      vocabSection(issue.vocabs),
      historySection(issue.history),
      copywritingSection(issue.copywritingDetail, issue.copywriting),
      hanjaSection(issue.hanjaDetail, issue.hanja),
      flatOverviewSection(issue),
      pdfSection(issue)
    ].join('\n');
    $('#issue-sections').innerHTML = html;

    // SEO 메타 갱신
    var t = '제' + issue.no + '호 · ' + (issue.title || '') + ' | THE KID NEWS';
    document.title = t;
    var desc = (issue.newsSummary || issue.subtitle || issue.title || '').slice(0, 300);
    setMeta('description', desc);
    setMeta('og:title', t, 'property');
    setMeta('og:description', desc, 'property');
    setMeta('og:url', window.location.origin + '/issues/' + issue.no, 'property');
    if (issue.thumbUrl || (issue.news && issue.news[0] && issue.news[0].image)) {
      setMeta('og:image', window.location.origin + (issue.thumbUrl || issue.news[0].image), 'property');
    }
    setCanonical(window.location.origin + '/issues/' + issue.no);
  }

  function showError() {
    $('#issue-title').textContent = '신문을 찾을 수 없어요';
    $('#issue-subtitle').textContent = '';
    $('#issue-badges').innerHTML = '';
    $('#issue-no').textContent = '';
    $('#issue-date').textContent = '';
    $('#action-bar').hidden = true;
    $('#issue-error').hidden = false;
  }

  var no = getIssueNo();
  if (!no) {
    showError();
  } else {
    fetch('/api/issues/' + encodeURIComponent(no), { headers: { Accept: 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(renderIssue)
      .catch(showError);
  }

  // 버튼 동작
  var printBtn = $('#btn-print');
  if (printBtn) printBtn.addEventListener('click', function () { window.print(); });

  var copyBtn = $('#btn-copy');
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var url = window.location.href;
      var done = function () { toast('링크를 복사했어요!'); };
      var fail = function () { window.prompt('아래 주소를 복사해 주세요', url); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(fail);
      } else {
        fail();
      }
    });
  }

  var toTop = $('#to-top');
  if (toTop) {
    window.addEventListener('scroll', function () {
      toTop.classList.toggle('show', window.scrollY > 600);
    }, { passive: true });
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
})();
