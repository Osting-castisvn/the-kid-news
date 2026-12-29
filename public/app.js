/* THE KID NEWS — 홈(index.html) 스크립트: 최신 호 + 보관함 + 검색 */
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

  var WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
  function formatDate(iso) {
    if (!iso) return '';
    var p = String(iso).split('-').map(Number);
    if (p.length !== 3 || p.some(isNaN)) return iso;
    var d = new Date(p[0], p[1] - 1, p[2]);
    return p[0] + '년 ' + p[1] + '월 ' + p[2] + '일 (' + WEEKDAYS[d.getDay()] + ')';
  }
  function pad2(n) { return String(n).padStart(2, '0'); }

  function badgesHtml(issue) {
    var tags = Array.isArray(issue.tags) && issue.tags.length ? issue.tags : [];
    if (!tags.length) return '';
    return '<div class="badges">' + tags.map(function (t, i) {
      var cls = i === 0 ? 'badge deep' : i === 1 ? 'badge blue' : i === 2 ? 'badge green' : 'badge';
      return '<span class="' + cls + '">' + esc(t) + '</span>';
    }).join('') + '</div>';
  }

  function featuredHtml(issue) {
    var pdf = issue.pdfUrl || '';
    return [
      '<article class="featured">',
      '  <div class="featured-top">',
      '    <span class="issue-no">No. ' + pad2(issue.no) + ' · 제' + esc(issue.no) + '호</span>',
      '    <span class="issue-date">' + esc(formatDate(issue.date)) + '</span>',
      '  </div>',
      '  <h3 class="featured-title">' + esc(issue.title || '') + '</h3>',
      issue.subtitle ? '  <p class="featured-subtitle">' + esc(issue.subtitle) + '</p>' : '',
      '  ' + badgesHtml(issue),
      issue.newsSummary ? '  <p class="featured-summary">' + esc(issue.newsSummary) + '</p>' : '',
      '  <div class="featured-actions">',
      '    <a class="btn btn-primary" href="/issues/' + encodeURIComponent(issue.no) + '">📖 신문 읽기 &amp; PDF</a>',
      pdf ? '    <a class="btn btn-accent" href="' + esc(pdf) + '" download>⬇️ A4 PDF 다운로드</a>' : '',
      '  </div>',
      '</article>'
    ].filter(Boolean).join('\n');
  }

  function cardHtml(issue) {
    var pdf = issue.pdfUrl || '';
    return [
      '<a class="issue-card" href="/issues/' + encodeURIComponent(issue.no) + '">',
      '  <div class="issue-card-top">',
      '    <span class="issue-no">No. ' + pad2(issue.no) + '</span>',
      '    <span class="issue-date">' + esc(formatDate(issue.date)) + '</span>',
      '  </div>',
      '  <h3 class="issue-card-title">' + esc(issue.title || '') + '</h3>',
      issue.newsSummary ? '  <p class="issue-card-summary">' + esc(issue.newsSummary) + '</p>' : '',
      '  ' + badgesHtml(issue),
      '  <div class="issue-card-foot"><span>신문 읽기 →</span>' + (pdf ? '<span>PDF 포함</span>' : '') + '</div>',
      '</a>'
    ].filter(Boolean).join('\n');
  }

  var allCache = [];
  var query = '';

  function render(latestList, searchList) {
    var featuredSlot = $('#featured-slot');
    var grid = $('#archive-grid');
    var latestNote = $('#latest-note');
    var archiveCount = $('#archive-count');
    var searchMeta = $('#search-meta');

    if (query) {
      // 검색 중에는 검색 결과만 보여 준다
      if (!searchList.length) {
        grid.innerHTML = '<div class="empty-state">‘' + esc(query) + '’ 검색 결과가 없어요.<br>다른 낱말로 찾아보세요.</div>';
      } else {
        grid.innerHTML = searchList.map(cardHtml).join('\n');
      }
      searchMeta.textContent = '‘' + query + '’ 검색 결과 ' + searchList.length + '건';
      archiveCount.textContent = '전체 ' + latestList.length + '호';
      return;
    }

    searchMeta.textContent = '';
    archiveCount.textContent = '전체 ' + latestList.length + '호';

    if (!latestList.length) {
      featuredSlot.innerHTML = '<div class="empty-state">아직 발행된 호가 없어요. 첫 호를 기다려 주세요!</div>';
      grid.innerHTML = '<div class="empty-state">아직 보관함이 비어 있어요.</div>';
      latestNote.textContent = '';
      return;
    }

    var latest = latestList[0];
    featuredSlot.innerHTML = featuredHtml(latest);
    latestNote.textContent = '최신 발행 ' + (latest.date || '');
    grid.innerHTML = latestList.map(cardHtml).join('\n');
  }

  function fetchIssues(q) {
    var url = '/api/issues' + (q ? '?q=' + encodeURIComponent(q) : '');
    return fetch(url, { headers: { Accept: 'application/json' } })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (list) { return Array.isArray(list) ? list : []; });
  }

  function load() {
    var grid = $('#archive-grid');
    var q = query;
    Promise.all([fetchIssues(''), q ? fetchIssues(q) : Promise.resolve([])])
      .then(function (res) {
        allCache = res[0];
        render(res[0], res[1]);
      })
      .catch(function () {
        grid.innerHTML = '<div class="empty-state">신문을 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</div>';
      });
  }

  var input = $('#search-input');
  var form = $('#search-form');
  var timer = null;

  function applyQuery(q, push) {
    query = (q || '').trim();
    if (push) {
      var url = new URL(window.location.href);
      if (query) url.searchParams.set('q', query);
      else url.searchParams.delete('q');
      window.history.replaceState(null, '', url.pathname + url.search + (url.hash || ''));
    }
    load();
  }

  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      applyQuery(input.value, true);
    });
  }
  if (input) {
    input.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { applyQuery(input.value, true); }, 280);
    });
  }

  // 페이지 진입 시 ?q= 반영
  var initialQ = new URLSearchParams(window.location.search).get('q') || '';
  if (initialQ && input) {
    input.value = initialQ;
    query = initialQ.trim();
  }
  load();
})();
