/* THE KID NEWS — 호 상세 페이지(issue.html / /issues/:no) 스크립트
   웹 템플릿은 scripts/make_public_pdf.py 의 A4 3장 구성과 같은 순서로 렌더링한다.
   1장 어린이 뉴스(2열 카드) · 2장 어휘(뜻 → 좌측 사이드바 + 우측 4컷 만화 → 한 줄 정리) + 한국사 인물
   · 3장 필사(흐린 글자 따라 쓰기 + 빈 칸에 혼자 써 보기) + 8급 한자(따라 쓰기 격자) */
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

  function normalizeImg(u) {
    if (!u) return '';
    u = String(u).trim();
    if (!u) return '';
    if (/^https?:\/\//i.test(u)) return u;
    if (u.charAt(0) === '/') return u;
    return '/images/issues/' + u.replace(/^images\/issues\//, '');
  }

  // 호 대표 이미지: 업로드 썸네일 → 첫 뉴스 그림 → 첫 어휘 그림 → 한국사 그림 → dayN_news1.jpg
  function issueCover(issue) {
    if (!issue) return '';
    if (issue.thumbUrl) return normalizeImg(issue.thumbUrl);
    if (issue.coverUrl) return normalizeImg(issue.coverUrl);
    var news = Array.isArray(issue.news) ? issue.news : [];
    if (news[0] && news[0].image) return normalizeImg(news[0].image);
    var vocabs = Array.isArray(issue.vocabs) ? issue.vocabs : [];
    if (vocabs[0] && vocabs[0].image) return normalizeImg(vocabs[0].image);
    if (issue.history && issue.history.image) return normalizeImg(issue.history.image);
    if (issue.no) return '/images/issues/day' + issue.no + '_news1.jpg';
    return '';
  }

  function getIssueNo() {
    var m = window.location.pathname.match(/\/issues\/(\d+)/);
    if (m) return m[1];
    var q = new URLSearchParams(window.location.search).get('no');
    return q && /^\d+$/.test(q) ? q : '';
  }

  function issueBadge(issue, category) {
    var no = issue && issue.no ? String(issue.no) : '';
    var mast = no ? '<span class="issue-badge-mast">THE KID NEWS 제' + esc(no) + '호</span>' : '';
    var cat = '<span class="issue-badge-cat">' + esc(category || '어린이 뉴스') + '</span>';
    return '<div class="issue-badge">' + mast + cat + '</div>';
  }

  // ---------- 섹션 렌더링 ----------

  // 1장 — 오늘의 어린이 뉴스 (PC 2열 카드)
  // 카드 순서: 카테고리 배지 → 제목 → 부제 → 본문 → 그림 → 핵심 단어 → 💭 생각 톡톡!
  function newsSection(news, issue) {
    if (!Array.isArray(news) || !news.length) return '';
    var cards = news.map(function (n) {
      n = n || {};
      var kw = Array.isArray(n.keywords) && n.keywords.length
        ? '<div class="keywords-box">'
          + '<strong class="keywords-title">핵심 단어</strong>'
          + '<ul class="chips" aria-label="핵심 단어">' + n.keywords.map(function (k) { return '<li>' + esc(k) + '</li>'; }).join('') + '</ul>'
          + '</div>'
        : '';
      var figure = n.image
        ? '<figure class="card-figure"><img src="' + esc(normalizeImg(n.image)) + '" alt="' + esc(n.title || '뉴스 그림') + '" loading="lazy"></figure>'
        : '';
      return [
        '<article class="card news-card">',
        '  ' + issueBadge(issue, n.category || '어린이 뉴스'),
        '  <h3 class="card-title">' + esc(n.title || '') + '</h3>',
        n.subtitle ? '  <p class="card-subtitle">' + esc(n.subtitle) + '</p>' : '',
        n.body ? '  <p class="card-text">' + nl2br(n.body) + '</p>' : '',
        figure ? '  ' + figure : '',
        kw ? '  ' + kw : '',
        n.question ? '  <div class="info-box question-box"><strong>💭 생각 톡톡!</strong> ' + esc(n.question) + '</div>' : '',
        '</article>'
      ].filter(Boolean).join('\n');
    }).join('\n');
    return '<section class="editorial" id="sec-news">'
      + '<div class="editorial-head"><span class="corner-tag">🗞️ 어린이 뉴스</span><h2>오늘의 어린이 뉴스</h2></div>'
      + '<div class="news-grid">' + cards + '</div></section>';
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

  // 2×2 4컷 만화 — 각 컷 내부 순서는 PDF와 같이 위에서부터
  // 1. 줄거리 텍스트 → 좌/우 말풍선 → 그림(1/4 크롭)
  function comicGridHtml(v) {
    var panels = Array.isArray(v.panels) ? v.panels : [];
    var speeches = Array.isArray(v.speeches) ? v.speeches : [];
    var maxLen = Math.max(panels.length, speeches.length);
    if (!v.image || maxLen === 0 || maxLen > 4) return '';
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
        + '<p class="comic-cell-caption"><span class="comic-cell-num">' + (i + 1) + '.</span> ' + esc(caption) + '</p>'
        + speechRow
        + '<div class="comic-cell-stage">'
        + '<img class="comic-quad q' + i + '" src="' + esc(normalizeImg(v.image)) + '" alt="' + esc((v.title || '') + ' ' + (i + 1) + '컷') + '" loading="lazy">'
        + '</div>'
        + '</div>'
      );
    }
    return '<div class="comic-grid-4" aria-label="4컷 만화">' + cells.join('') + '</div>';
  }

  // 어휘 · 옛 한국사(포스터형) 공통 카드
  // 순서: 배지 → 제목/부제 → 뜻 박스 → [좌측 사이드바 + 우측 4컷 만화] → 오늘의 한 줄 정리!
  function posterCard(v, opts) {
    v = v || {};
    opts = opts || {};
    var parts = [];
    var head = '<div class="poster-head">'
      + issueBadge(opts.issue, opts.category || v.type || '오늘의 어휘')
      + (opts.issue && opts.issue.date ? '<span class="poster-date">' + esc(opts.issue.date) + '</span>' : '')
      + '</div>';
    parts.push(head);
    if (v.title) parts.push('<h3 class="card-title poster-title">' + esc(v.title) + '</h3>');
    if (v.subtitle) parts.push('<p class="card-subtitle poster-subtitle">' + esc(v.subtitle) + '</p>');
    if (v.meaning) parts.push('<div class="info-box meaning-box"><strong>뜻</strong> ' + nl2br(v.meaning) + '</div>');

    var hasComic = !!(v.image && ((Array.isArray(v.panels) && v.panels.length) || (Array.isArray(v.speeches) && v.speeches.length)));
    var side = [];
    var bdTitle = v.breakdownTitle || '핵심 개념';
    if (Array.isArray(v.breakdown) && v.breakdown.length) {
      side.push('<div class="side-box"><div class="side-title">' + esc(bdTitle) + '</div>' + breakdownHtml(v.breakdown) + '</div>');
    }
    if (v.example) {
      side.push('<div class="side-box"><div class="side-title">예문 · 예시</div><p class="side-text">' + nl2br(v.example) + '</p></div>');
    }
    if (v.lesson) {
      side.push('<div class="side-box"><div class="side-title">교훈 · 포인트</div><p class="side-text">' + nl2br(v.lesson) + '</p></div>');
    }

    var right = '';
    if (hasComic) {
      right = comicGridHtml(v);
    }
    if (!right && v.image) {
      right = '<figure class="card-figure"><img src="' + esc(normalizeImg(v.image)) + '" alt="' + esc((v.title || '') + ' 그림') + '" loading="lazy"></figure>';
    }
    if (!hasComic) {
      // 4컷 배열이 없거나 4칸을 넘는 예전 데이터는 목록으로라도 보여 준다
      if (Array.isArray(v.panels) && v.panels.length) right += panelsHtml(v.panels);
      if (Array.isArray(v.speeches) && v.speeches.length) right += speechesHtml(v.speeches);
    }

    if (side.length || right) {
      parts.push('<div class="poster-body">'
        + (side.length ? '<aside class="poster-side">' + side.join('') + '</aside>' : '')
        + '<div class="poster-main">' + right + '</div>'
        + '</div>');
    }
    if (v.summary) parts.push('<p class="summary-line"><strong>오늘의 한 줄 정리!</strong> ' + esc(v.summary) + '</p>');
    return '<article class="card poster-card">' + parts.filter(Boolean).join('\n') + '</article>';
  }

  function vocabSection(vocabs, issue) {
    if (!Array.isArray(vocabs) || !vocabs.length) return '';
    var single = vocabs.length === 1;
    var heading = single ? '오늘의 어휘 · ' + esc(vocabs[0].type || '한 마디') : '오늘의 어휘와 표현';
    var cards = vocabs.map(function (v) {
      return posterCard(v, { issue: issue, category: (v && (v.type || issue.vocabType)) || '오늘의 어휘' });
    }).join('\n');
    return '<section class="editorial" id="sec-vocab">'
      + '<div class="editorial-head"><span class="corner-tag">📚 오늘의 어휘</span><h2>' + heading + '</h2></div>'
      + cards
      + '</section>';
  }

  // 2장 아래 — 한국사 인물 (기사형)
  // 좌측: 시대 + 본문 + 꼭 기억할 포인트 + 대표 업적 / 우측: 그림 / 하단: 오늘의 한 줄 정리!
  function historyArticleCard(h, issue) {
    var parts = [];
    parts.push('<div class="poster-head">'
      + issueBadge(issue, '한국사 인물')
      + (issue && issue.date ? '<span class="poster-date">' + esc(issue.date) + '</span>' : '')
      + '</div>');
    parts.push('<h3 class="card-title poster-title">' + esc(h.title || '') + '</h3>');
    if (h.subtitle) parts.push('<p class="card-subtitle poster-subtitle">' + esc(h.subtitle) + '</p>');

    // 좌측: 시대 + 본문 + 꼭 기억할 포인트 + 대표 업적 / 우측: 그림
    var left = [];
    if (h.era) left.push('<div class="info-box era-box"><strong>시대</strong> ' + esc(h.era) + '</div>');
    if (h.story) left.push('<p class="card-text history-story">' + nl2br(h.story) + '</p>');
    if (h.point) left.push('<div class="info-box point-box"><strong>꼭 기억할 포인트</strong> ' + nl2br(h.point) + '</div>');
    var achs = (Array.isArray(h.achievements) && h.achievements.length) ? h.achievements : (Array.isArray(h.breakdown) ? h.breakdown : []);
    if (achs.length) {
      var listTitle = h.achievements && h.achievements.length ? '대표 업적과 주요 내용' : (h.breakdownTitle || '대표 업적');
      left.push('<div class="achievement-box"><div class="side-title">' + esc(listTitle) + '</div>' + breakdownHtml(achs) + '</div>');
    }
    var figure = h.image
      ? '<figure class="card-figure history-figure"><img src="' + esc(normalizeImg(h.image)) + '" alt="' + esc((h.title || '한국사 인물') + ' 그림') + '" loading="lazy"></figure>'
      : '';
    parts.push('<div class="history-layout">'
      + '<div class="history-main">' + left.join('\n') + '</div>'
      + (figure ? '<div class="history-side">' + figure + '</div>' : '')
      + '</div>');
    if (h.summary) parts.push('<p class="summary-line"><strong>오늘의 한 줄 정리!</strong> ' + esc(h.summary) + '</p>');
    return '<article class="card history-card">' + parts.filter(Boolean).join('\n') + '</article>';
  }

  function historySection(h, issue) {
    if (!h || typeof h !== 'object') return '';
    var isArticle = h.style === 'article' || !!h.story;
    var card = isArticle
      ? historyArticleCard(h, issue)
      : posterCard(h, { issue: issue, category: '한국사 인물' });
    return '<section class="editorial" id="sec-history">'
      + '<div class="editorial-head"><span class="corner-tag">🏯 한국사 인물</span><h2>한국사 인물 이야기</h2></div>'
      + card
      + '</section>';
  }

  // 3장 위 — 오늘의 필사 (10열 원고지)
  // 1. 흐린 글자 따라 쓰기 + 2. 빈 칸에 혼자 써 보기 두 세트
  function manuscriptRows(text) {
    var chars = Array.from(String(text || ''));
    return Math.max(2, Math.min(4, Math.ceil(chars.length / 10)));
  }

  function manuscriptGrid(text, faint, rows) {
    var chars = Array.from(String(text || '')).slice(0, rows * 10);
    var out = [];
    for (var i = 0; i < rows * 10; i++) {
      var ch = chars[i];
      var isChar = faint && ch && ch !== ' ';
      out.push('<span class="' + (isChar ? 'trace-char' : 'blank-cell') + '">' + (isChar ? esc(ch) : '') + '</span>');
    }
    return '<div class="copywriting-grid" aria-hidden="true">' + out.join('') + '</div>';
  }

  function copywritingCard(detail, item) {
    var rows = manuscriptRows(item.text);
    return '<article class="card copywriting-card">'
      + '<h3 class="copywriting-title">' + esc((detail && detail.title) || '오늘의 필사 문장') + '</h3>'
      + ((detail && detail.subtitle) ? '<p class="copywriting-subtitle">' + esc(detail.subtitle) + '</p>' : '')
      + '<div class="quote-box">'
      + '<div class="copywriting-label">' + esc(item.label || '오늘의 문장') + '</div>'
      + '<div class="copywriting-text">' + esc(item.text) + '</div>'
      + '</div>'
      + '<div class="manuscript-set">'
      + '<div class="manuscript-label trace-label">1. 흐린 글자 따라 쓰기</div>'
      + manuscriptGrid(item.text, true, rows)
      + '</div>'
      + '<div class="manuscript-set">'
      + '<div class="manuscript-label blank-label">2. 빈 칸에 혼자 써 보기</div>'
      + manuscriptGrid(item.text, false, rows)
      + '</div>'
      + '</article>';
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

    var cards;
    if (items.length === 1) {
      cards = copywritingCard(detail, items[0]);
    } else {
      cards = '<article class="card copywriting-card">'
        + '<h3 class="copywriting-title">' + esc((detail && detail.title) || '오늘의 필사 문장') + '</h3>'
        + ((detail && detail.subtitle) ? '<p class="copywriting-subtitle">' + esc(detail.subtitle) + '</p>' : '')
        + items.map(function (it) {
          var rows = manuscriptRows(it.text);
          return '<div class="manuscript-set">'
            + '<div class="copywriting-label">' + esc(it.label) + '</div>'
            + '<div class="copywriting-text">' + esc(it.text) + '</div>'
            + manuscriptGrid(it.text, true, rows)
            + '</div>';
        }).join('')
        + '</article>';
    }

    return '<section class="editorial" id="sec-copywriting">'
      + '<div class="editorial-head"><span class="corner-tag">✍️ 오늘의 필사</span><h2>' + esc((detail && detail.title) || '오늘의 필사 문장') + '</h2></div>'
      + cards
      + '</section>';
  }

  // 3장 아래 — 오늘의 8급 한자 (PC 2열 카드 + 따라 쓰기 격자)
  function hanjaCard(h) {
    h = h || {};
    var ch = String(h.char || '');
    var cells = '<span class="hanja-practice-cell faint" aria-hidden="true">' + esc(ch) + '</span>';
    for (var i = 0; i < 9; i++) cells += '<span class="hanja-practice-cell"></span>';
    return '<div class="hanja-card">'
      + '<div class="hanja-char-row">'
      + '<div class="hanja-char">' + esc(ch) + '</div>'
      + '<div class="hanja-ghost" aria-hidden="true">' + esc(ch) + '</div>'
      + '</div>'
      + '<div class="hanja-reading">' + esc(h.reading || '') + (h.strokes ? ' <span class="hanja-strokes">(' + esc(h.strokes) + '획)</span>' : '') + '</div>'
      + (h.tip ? '<p class="hanja-tip"><strong>팁</strong> ' + esc(h.tip) + '</p>' : '')
      + (h.words ? '<p class="hanja-words"><strong>단어</strong> ' + esc(h.words) + '</p>' : '')
      + '<div class="hanja-practice" aria-label="' + esc(ch) + ' 따라 쓰기">' + cells + '</div>'
      + '</div>';
  }

  function hanjaSection(list, flatHanja) {
    var arr = [];
    if (Array.isArray(list) && list.length) {
      arr = list;
    } else if (flatHanja) {
      arr = String(flatHanja).split(/[·,\s]+/).filter(Boolean).map(function (c) { return { char: c }; });
    }
    if (!arr.length) return '';
    var cards = arr.map(hanjaCard).join('');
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

    // 하단 중복 PDF 섹션 없이 본문 코너만 렌더링한다 (PDF 버튼은 상단 action-bar 유지)
    var html = [
      newsSection(issue.news, issue),
      vocabSection(issue.vocabs, issue),
      historySection(issue.history, issue),
      copywritingSection(issue.copywritingDetail, issue.copywriting),
      hanjaSection(issue.hanjaDetail, issue.hanja),
      flatOverviewSection(issue)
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
    var cover = issueCover(issue);
    if (cover) {
      var abs = /^https?:\/\//i.test(cover) ? cover : window.location.origin + cover;
      setMeta('og:image', abs, 'property');
      setMeta('twitter:image', abs);
    }
    setMeta('twitter:title', t);
    setMeta('twitter:description', desc);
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
