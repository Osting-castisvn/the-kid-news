'use strict';

/**
 * THE KID NEWS — 서버 (Node.js + Express + multer)
 *
 * - 공개 페이지(public/) 제공 + 업로드 PDF/이미지(/uploads) 제공
 * - 호별 메타데이터: data/issues.json
 * - 업로드 PDF: uploads/pdfs/, 썸네일: uploads/imgs/
 * - 관리자 API: /api/admin/*  (환경변수 ADMIN_PASSWORD, 기본값 CHANGE_ME)
 */

require('dotenv').config();

const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const APP_VERSION = require('./package.json').version;
const PORT = Number(process.env.PORT) || 3090;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'CHANGE_ME';
const SITE_URL = (process.env.SITE_URL || 'https://kidnews.l-lab.io').replace(/\/+$/, '');
const SITE_NAME = 'THE KID NEWS';
const SITE_TAGLINE = '매일 아침 아이와 함께 읽는 어린이 신문';
const DEFAULT_OG_IMAGE = '/images/og-kidnews.png';

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'issues.json');
const PUBLIC_DIR = path.join(ROOT, 'public');
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const PDF_DIR = path.join(UPLOAD_DIR, 'pdfs');
const IMG_DIR = path.join(UPLOAD_DIR, 'imgs');

const MAX_PDF_BYTES = 30 * 1024 * 1024; // 30MB (Nginx client_max_body_size 30M 과 맞춤)
const MAX_THUMB_BYTES = 5 * 1024 * 1024;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12시간
const ALLOWED_STATUS = new Set(['draft', 'published']);
const DETAIL_KEYS = ['news', 'vocabs', 'vocab', 'vocabType', 'history', 'copywritingDetail', 'hanjaDetail', 'tags'];
const TEXT_FIELDS = {
  title: 200,
  subtitle: 300,
  newsSummary: 2000,
  vocabTitle: 200,
  vocabDesc: 1000,
  historyTitle: 200,
  historyDesc: 1000,
  copywriting: 1000,
  hanja: 200,
};

for (const dir of [DATA_DIR, PDF_DIR, IMG_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

// ---------------------------------------------------------------------------
// 데이터 저장소 (data/issues.json)
// ---------------------------------------------------------------------------

function loadIssues() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

function saveIssues(list) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DATA_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(list, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, DATA_FILE);
}

function publishedSorted(list) {
  return list
    .filter((i) => i && i.status === 'published')
    .sort((a, b) => (b.no || 0) - (a.no || 0));
}

// ---------------------------------------------------------------------------
// 값 정규화 / 검증
// ---------------------------------------------------------------------------

function str(v, max = 2000) {
  if (v === undefined || v === null) return '';
  return String(v).trim().slice(0, max);
}

function parseNo(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 && n < 100000 ? n : null;
}

function validDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function sanitizeValue(v, depth = 0) {
  if (depth > 6) return undefined;
  if (v === null) return null;
  if (typeof v === 'string') return v.slice(0, 5000);
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  if (typeof v === 'boolean') return v;
  if (Array.isArray(v)) {
    return v
      .slice(0, 50)
      .map((x) => sanitizeValue(x, depth + 1))
      .filter((x) => x !== undefined);
  }
  if (typeof v === 'object') {
    const out = {};
    for (const k of Object.keys(v).slice(0, 80)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const val = sanitizeValue(v[k], depth + 1);
      if (val !== undefined) out[k] = val;
    }
    return out;
  }
  return undefined;
}

function normalizeDetail(detail) {
  const d = sanitizeValue(detail) || {};
  const out = {};
  if (Array.isArray(d.news)) out.news = d.news.slice(0, 5);
  if (Array.isArray(d.vocabs)) {
    out.vocabs = d.vocabs.slice(0, 8);
  } else if (d.vocab && typeof d.vocab === 'object' && !Array.isArray(d.vocab)) {
    out.vocabs = [{ type: typeof d.vocabType === 'string' ? d.vocabType : d.vocab.type || '오늘의 어휘', ...d.vocab }];
  }
  if (d.history && typeof d.history === 'object' && !Array.isArray(d.history)) out.history = d.history;
  if (d.copywritingDetail && typeof d.copywritingDetail === 'object' && !Array.isArray(d.copywritingDetail)) {
    out.copywritingDetail = d.copywritingDetail;
  }
  if (Array.isArray(d.hanjaDetail)) out.hanjaDetail = d.hanjaDetail.slice(0, 8);
  if (Array.isArray(d.tags)) {
    out.tags = d.tags
      .filter((t) => typeof t === 'string')
      .slice(0, 10)
      .map((t) => t.slice(0, 30));
  }
  return out;
}

function normalizeImageUrl(u) {
  if (!u) return '';
  const s = String(u).trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('/')) return s;
  return `/images/issues/${s.replace(/^images\/issues\//, '')}`;
}

/** 호 대표 이미지: 썸네일 → news[0].image → vocabs[0].image → history.image → dayN_news1.jpg */
function issueCoverUrl(issue) {
  if (!issue) return '';
  if (issue.thumbUrl) return normalizeImageUrl(issue.thumbUrl);
  if (issue.coverUrl) return normalizeImageUrl(issue.coverUrl);
  const news = Array.isArray(issue.news) ? issue.news : [];
  if (news[0] && news[0].image) return normalizeImageUrl(news[0].image);
  const vocabs = Array.isArray(issue.vocabs) ? issue.vocabs : [];
  if (vocabs[0] && vocabs[0].image) return normalizeImageUrl(vocabs[0].image);
  if (issue.history && issue.history.image) return normalizeImageUrl(issue.history.image);
  if (issue.no) return `/images/issues/day${issue.no}_news1.jpg`;
  return '';
}

function deriveTags(rec) {
  const tags = [];
  if (Array.isArray(rec.news) && rec.news.length) tags.push('어린이 뉴스');
  if ((Array.isArray(rec.vocabs) && rec.vocabs.length) || rec.vocabTitle) tags.push('어휘');
  if (rec.history || rec.historyTitle) tags.push('한국사');
  if (rec.copywriting || rec.copywritingDetail) tags.push('필사');
  if ((Array.isArray(rec.hanjaDetail) && rec.hanjaDetail.length) || rec.hanja) tags.push('8급 한자');
  return tags;
}

/** 평평한(flat) 필드가 비어 있으면 상세 블록에서 자동으로 채운다. */
function fillDerivedFlats(rec) {
  const vocabs = Array.isArray(rec.vocabs) ? rec.vocabs : [];
  const firstVocab = vocabs[0] || null;
  if (!rec.vocabTitle && firstVocab && firstVocab.title) rec.vocabTitle = str(firstVocab.title, 200);
  if (!rec.vocabDesc && firstVocab) rec.vocabDesc = str(firstVocab.meaning || firstVocab.summary || '', 1000);
  if (!rec.historyTitle && rec.history && rec.history.title) rec.historyTitle = str(rec.history.title, 200);
  if (!rec.historyDesc && rec.history) {
    rec.historyDesc = str(rec.history.summary || rec.history.point || rec.history.meaning || '', 1000);
  }
  if (!rec.copywriting && rec.copywritingDetail && Array.isArray(rec.copywritingDetail.items)) {
    const firstItem = rec.copywritingDetail.items[0];
    if (firstItem && firstItem.text) rec.copywriting = str(firstItem.text, 1000);
  }
  if (!rec.hanja && Array.isArray(rec.hanjaDetail)) {
    rec.hanja = rec.hanjaDetail
      .map((h) => (h && h.char) || '')
      .filter(Boolean)
      .join(' · ')
      .slice(0, 200);
  }
  if (!rec.newsSummary && Array.isArray(rec.news) && rec.news.length) {
    const n0 = rec.news[0] || {};
    rec.newsSummary = str(n0.subtitle || n0.title || '', 2000);
  }
  return rec;
}

function extractDetail(body) {
  let detail = {};
  if (body && typeof body.detailJson === 'string' && body.detailJson.trim()) {
    try {
      const parsed = JSON.parse(body.detailJson);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) detail = parsed;
    } catch (err) {
      const e = new Error('상세 JSON(detailJson) 형식이 올바르지 않습니다.');
      e.status = 400;
      throw e;
    }
  }
  if (body && body.detail && typeof body.detail === 'object' && !Array.isArray(body.detail)) {
    detail = { ...detail, ...body.detail };
  }
  if (body) {
    for (const k of DETAIL_KEYS) {
      if (body[k] !== undefined) detail[k] = body[k];
    }
  }
  return detail;
}

/**
 * 입력(body)을 기존 레코드(existing)에 반영해 새 레코드를 만든다.
 * existing 이 없으면 신규 생성.
 */
function buildRecord(input, existing) {
  const errors = [];
  const has = (k) => Object.prototype.hasOwnProperty.call(input, k) && input[k] !== undefined;
  const rec = existing ? { ...existing } : {};
  const now = new Date().toISOString();

  if (!existing || has('no')) {
    const no = parseNo(input.no);
    if (!no) errors.push('호수(no)는 1 이상의 정수여야 합니다.');
    else rec.no = no;
  }
  if (!existing || has('date')) {
    const date = str(input.date, 10);
    if (!validDate(date)) errors.push('날짜(date)는 YYYY-MM-DD 형식의 실제 날짜여야 합니다.');
    else rec.date = date;
  }
  if (!existing || has('status')) {
    const st = has('status') && String(input.status).trim() !== '' ? String(input.status).trim() : existing ? existing.status : 'draft';
    if (!ALLOWED_STATUS.has(st)) errors.push("상태(status)는 'draft' 또는 'published' 여야 합니다.");
    else rec.status = st;
  } else if (!rec.status) {
    rec.status = 'draft';
  }

  for (const [key, max] of Object.entries(TEXT_FIELDS)) {
    if (has(key)) rec[key] = str(input[key], max);
  }
  if (!existing) {
    if (!rec.title) errors.push('제목(title)을 입력해 주세요.');
    for (const [key] of Object.entries(TEXT_FIELDS)) {
      if (rec[key] === undefined) rec[key] = '';
    }
  } else if (has('title') && !rec.title) {
    errors.push('제목(title)을 입력해 주세요.');
  }

  const detailTouched = has('detailJson') || has('detail') || DETAIL_KEYS.some((k) => has(k));
  if (detailTouched) {
    const detail = normalizeDetail(extractDetail(input));
    for (const k of ['news', 'vocabs', 'history', 'copywritingDetail', 'hanjaDetail', 'tags']) {
      if (detail[k] !== undefined) rec[k] = detail[k];
      else if (!existing) rec[k] = Array.isArray(rec[k]) || ['news', 'vocabs', 'hanjaDetail', 'tags'].includes(k) ? [] : null;
    }
  } else if (!existing) {
    rec.news = [];
    rec.vocabs = [];
    rec.history = null;
    rec.copywritingDetail = null;
    rec.hanjaDetail = [];
    rec.tags = [];
  }

  fillDerivedFlats(rec);

  if (!Array.isArray(rec.tags) || rec.tags.length === 0) rec.tags = deriveTags(rec);

  rec.createdAt = (existing && existing.createdAt) || now;
  rec.updatedAt = now;

  return { rec, errors };
}

// ---------------------------------------------------------------------------
// 파일 저장 도우미
// ---------------------------------------------------------------------------

function pad2(n) {
  return String(n).padStart(2, '0');
}

function pdfFileName(no, date) {
  return `THE-KID-NEWS_No-${pad2(no)}_${date}.pdf`;
}

function thumbFileName(no, date, ext) {
  return `THE-KID-NEWS_No-${pad2(no)}_${date}.${ext}`;
}

function isSafePdfName(name) {
  return typeof name === 'string' && /^[A-Za-z0-9._-]+\.pdf$/.test(name);
}

function isSafeImgName(name) {
  return typeof name === 'string' && /^[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(name);
}

function urlToUploadFile(url, kind) {
  // kind: 'pdfs' | 'imgs'
  if (typeof url !== 'string') return null;
  const prefix = `/uploads/${kind}/`;
  if (!url.startsWith(prefix)) return null;
  const name = path.basename(url.slice(prefix.length));
  const safe = kind === 'pdfs' ? isSafePdfName(name) : isSafeImgName(name);
  if (!safe) return null;
  const dir = kind === 'pdfs' ? PDF_DIR : IMG_DIR;
  return path.join(dir, name);
}

function removeUploadIfUnused(url, kind, issues, exceptNo) {
  const file = urlToUploadFile(url, kind);
  if (!file) return;
  const prefix = `/uploads/${kind}/`;
  const stillUsed = issues.some(
    (i) => i.no !== exceptNo && i[`${kind === 'pdfs' ? 'pdf' : 'thumb'}Url`] === url
  );
  if (stillUsed) return;
  try {
    if (fs.existsSync(file)) fs.unlinkSync(file);
  } catch (err) {
    console.warn(`[warn] 업로드 파일 삭제 실패: ${file} — ${err.message}`);
  }
}

// ---------------------------------------------------------------------------
// 관리자 세션
// ---------------------------------------------------------------------------

const sessions = new Map(); // token -> expiresAt(ms)
const loginFailures = new Map(); // ip -> { count, until }

function checkPassword(pw) {
  const a = Buffer.from(String(pw || ''), 'utf8');
  const b = Buffer.from(ADMIN_PASSWORD, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function createToken() {
  const token = crypto.randomBytes(24).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  sessions.set(token, expiresAt);
  return { token, expiresAt };
}

function pruneSessions() {
  const now = Date.now();
  for (const [t, exp] of sessions) if (exp <= now) sessions.delete(t);
}

function requireAdmin(req, res, next) {
  if (req.path === '/login') return next();

  const pwHeader = req.get('x-admin-password');
  if (pwHeader && checkPassword(pwHeader)) return next();

  pruneSessions();
  const bearer = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const token = req.get('x-admin-token') || bearer;
  if (token) {
    const exp = sessions.get(token);
    if (exp && exp > Date.now()) return next();
    if (exp) sessions.delete(token);
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.status(401).json({ error: '관리자 인증이 필요합니다. 다시 로그인해 주세요.' });
}

// ---------------------------------------------------------------------------
// XML / HTML 도우미
// ---------------------------------------------------------------------------

function escapeXml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function searchText(issue) {
  const parts = [
    `제${issue.no}호`,
    `No. ${pad2(issue.no)}`,
    issue.no,
    issue.date,
    issue.title,
    issue.subtitle,
    issue.newsSummary,
    issue.vocabTitle,
    issue.vocabDesc,
    issue.historyTitle,
    issue.historyDesc,
    issue.copywriting,
    issue.hanja,
    ...(Array.isArray(issue.tags) ? issue.tags : []),
  ];
  for (const n of issue.news || []) {
    parts.push(n.category, n.title, n.subtitle, n.body, n.question, ...(n.keywords || []));
  }
  for (const v of issue.vocabs || []) {
    parts.push(v.type, v.title, v.subtitle, v.meaning, v.summary, v.example, v.lesson);
    for (const b of v.breakdown || []) {
      parts.push(typeof b === 'string' ? b : `${b.ch || ''} ${b.sound || ''} ${b.desc || ''}`);
    }
  }
  if (issue.history) {
    const h = issue.history;
    parts.push(h.title, h.subtitle, h.era, h.story, h.meaning, h.example, h.point, h.lesson, h.summary);
    for (const a of h.achievements || h.breakdown || []) {
      parts.push(typeof a === 'string' ? a : `${a.ch || ''} ${a.desc || ''}`);
    }
  }
  if (issue.copywritingDetail) {
    parts.push(issue.copywritingDetail.title, issue.copywritingDetail.subtitle);
    for (const it of issue.copywritingDetail.items || []) parts.push(it.label, it.text);
  }
  for (const h of issue.hanjaDetail || []) parts.push(h.char, h.reading, h.tip, h.words);
  return parts.filter(Boolean).join(' ').toLowerCase();
}

function issueDescription(issue) {
  const base = issue.newsSummary || issue.subtitle || issue.title || '';
  return str(base, 300);
}

function seoHead(issue) {
  const canonical = `${SITE_URL}/issues/${issue.no}`;
  const title = `제${issue.no}호 · ${issue.title} | ${SITE_NAME}`;
  const desc = issueDescription(issue);
  const pdf = issue.pdfUrl ? `${SITE_URL}${issue.pdfUrl}` : '';
  const cover = issueCoverUrl(issue);
  const image = cover
    ? (/^https?:\/\//i.test(cover) ? cover : `${SITE_URL}${cover}`)
    : `${SITE_URL}${DEFAULT_OG_IMAGE}`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: `THE KID NEWS 제${issue.no}호 — ${issue.title}`,
    description: desc,
    datePublished: issue.date,
    dateModified: (issue.updatedAt || issue.date || '').slice(0, 10),
    inLanguage: 'ko-KR',
    author: { '@type': 'Organization', name: SITE_NAME },
    publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    image: [image],
    ...(pdf ? { associatedMedia: { '@type': 'MediaObject', contentUrl: pdf, encodingFormat: 'application/pdf' } } : {}),
  };
  const lines = [
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    `<meta name="description" content="${escapeHtml(desc)}">`,
    `<meta property="og:type" content="article">`,
    `<meta property="og:site_name" content="${SITE_NAME}">`,
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    `<meta property="og:description" content="${escapeHtml(desc)}">`,
    `<meta property="og:url" content="${escapeHtml(canonical)}">`,
    `<meta property="article:published_time" content="${escapeHtml(issue.date)}">`,
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`,
  ];
  return { title, lines, desc, image };
}

// ---------------------------------------------------------------------------
// Express 앱
// ---------------------------------------------------------------------------

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false, limit: '2mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PDF_BYTES, files: 2 },
});

const uploadFields = upload.fields([
  { name: 'pdf', maxCount: 1 },
  { name: 'thumb', maxCount: 1 },
]);

// ---------------------------------------------------------------------------
// 공개 API
// ---------------------------------------------------------------------------

app.get('/api/health', (req, res) => {
  res.json({ ok: true, version: APP_VERSION, site: SITE_NAME });
});

app.get('/api/issues', (req, res) => {
  const q = str(req.query.q, 100).toLowerCase();
  let list = publishedSorted(loadIssues());
  if (q) list = list.filter((i) => searchText(i).includes(q));
  res.json(list.map((i) => ({ ...i, coverUrl: issueCoverUrl(i) })));
});

app.get('/api/issues/:no', (req, res) => {
  const no = parseNo(req.params.no);
  if (!no) return res.status(400).json({ error: '호수가 올바르지 않습니다.' });
  const issue = loadIssues().find((i) => i.no === no && i.status === 'published');
  if (!issue) return res.status(404).json({ error: '신문을 찾을 수 없습니다.' });
  return res.json({ ...issue, coverUrl: issueCoverUrl(issue) });
});

app.get('/sitemap.xml', (req, res) => {
  const issues = publishedSorted(loadIssues());
  const urls = [
    { loc: `${SITE_URL}/`, lastmod: issues[0] ? (issues[0].updatedAt || issues[0].date || '').slice(0, 10) : '', freq: 'daily', prio: '1.0' },
    ...issues.map((i) => ({
      loc: `${SITE_URL}/issues/${i.no}`,
      lastmod: (i.updatedAt || i.date || '').slice(0, 10),
      freq: 'monthly',
      prio: '0.8',
    })),
    { loc: `${SITE_URL}/about.html`, lastmod: '', freq: 'monthly', prio: '0.3' },
    { loc: `${SITE_URL}/privacy.html`, lastmod: '', freq: 'yearly', prio: '0.2' },
    { loc: `${SITE_URL}/terms.html`, lastmod: '', freq: 'yearly', prio: '0.2' },
    { loc: `${SITE_URL}/contact.html`, lastmod: '', freq: 'yearly', prio: '0.2' },
  ];
  const body = urls
    .map(
      (u) =>
        `  <url>\n    <loc>${escapeXml(u.loc)}</loc>\n` +
        (u.lastmod ? `    <lastmod>${escapeXml(u.lastmod)}</lastmod>\n` : '') +
        `    <changefreq>${u.freq}</changefreq>\n    <priority>${u.prio}</priority>\n  </url>`
    )
    .join('\n');
  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`
  );
});

app.get('/rss.xml', (req, res) => {
  const issues = publishedSorted(loadIssues());
  const items = issues
    .map((i) => {
      const link = `${SITE_URL}/issues/${i.no}`;
      const pub = new Date(`${i.date}T07:30:00+07:00`).toUTCString();
      return (
        `    <item>\n` +
        `      <title>${escapeXml(`제${i.no}호 · ${i.title}`)}</title>\n` +
        `      <link>${escapeXml(link)}</link>\n` +
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>\n` +
        `      <pubDate>${escapeXml(pub)}</pubDate>\n` +
        `      <description>${escapeXml(issueDescription(i))}</description>\n` +
        `    </item>`
      );
    })
    .join('\n');
  const lastBuild = issues[0] ? new Date(`${issues[0].date}T07:30:00+07:00`).toUTCString() : new Date().toUTCString();
  res.type('application/rss+xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0">\n  <channel>\n` +
      `    <title>${SITE_NAME}</title>\n` +
      `    <link>${SITE_URL}/</link>\n` +
      `    <description>${escapeXml(SITE_TAGLINE)}</description>\n` +
      `    <language>ko-KR</language>\n` +
      `    <lastBuildDate>${escapeXml(lastBuild)}</lastBuildDate>\n` +
      `${items}\n  </channel>\n</rss>\n`
  );
});

// ---------------------------------------------------------------------------
// 관리자 API
// ---------------------------------------------------------------------------

app.post('/api/admin/login', (req, res) => {
  const ip = req.ip || 'unknown';
  const now = Date.now();
  const fail = loginFailures.get(ip);
  if (fail && fail.until > now && fail.count >= 10) {
    return res.status(429).json({ error: '로그인 시도가 너무 많습니다. 10분 뒤에 다시 시도해 주세요.' });
  }
  const password = (req.body && (req.body.password || req.body.adminPassword)) || req.get('x-admin-password') || '';
  if (!checkPassword(password)) {
    const next = fail && fail.until > now ? { count: fail.count + 1, until: fail.until } : { count: 1, until: now + 10 * 60 * 1000 };
    loginFailures.set(ip, next);
    return res.status(401).json({ error: '비밀번호가 올바르지 않습니다.' });
  }
  loginFailures.delete(ip);
  const { token, expiresAt } = createToken();
  return res.json({ ok: true, token, expiresAt });
});

app.use('/api/admin', requireAdmin);

app.post('/api/admin/logout', (req, res) => {
  const bearer = (req.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const token = req.get('x-admin-token') || bearer;
  if (token) sessions.delete(token);
  res.json({ ok: true });
});

app.get('/api/admin/issues', (req, res) => {
  const list = loadIssues().sort((a, b) => (b.no || 0) - (a.no || 0));
  res.json(list);
});

function handleCreate(req, res) {
  const body = req.body || {};
  const issues = loadIssues();
  const { rec, errors } = buildRecord(body, null);

  if (rec.no && issues.some((i) => i.no === rec.no)) {
    return res.status(409).json({ error: `제${rec.no}호가 이미 있습니다. 기존 호를 수정하거나 다른 호수로 등록해 주세요.` });
  }

  const pdfFile = req.files && req.files.pdf && req.files.pdf[0];
  const thumbFile = req.files && req.files.thumb && req.files.thumb[0];
  if (!pdfFile) errors.push('A4 PDF 파일을 첨부해 주세요.');
  if (pdfFile && !looksLikePdf(pdfFile)) errors.push('첨부한 파일이 PDF가 아닙니다. (.pdf 파일만 가능)');
  if (thumbFile && !looksLikeImage(thumbFile)) errors.push('썸네일은 JPG·PNG·WEBP 이미지 파일만 가능합니다.');

  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const pdfName = pdfFileName(rec.no, rec.date);
  fs.writeFileSync(path.join(PDF_DIR, pdfName), pdfFile.buffer);
  rec.pdfUrl = `/uploads/pdfs/${pdfName}`;

  if (thumbFile) {
    const ext = imageExt(thumbFile);
    const name = thumbFileName(rec.no, rec.date, ext);
    fs.writeFileSync(path.join(IMG_DIR, name), thumbFile.buffer);
    rec.thumbUrl = `/uploads/imgs/${name}`;
  } else {
    rec.thumbUrl = null;
  }

  issues.push(rec);
  saveIssues(issues);
  return res.status(201).json(rec);
}

function handleUpdate(req, res) {
  const no = parseNo(req.params.no);
  if (!no) return res.status(400).json({ error: '호수가 올바르지 않습니다.' });
  const issues = loadIssues();
  const idx = issues.findIndex((i) => i.no === no);
  if (idx === -1) return res.status(404).json({ error: `제${no}호를 찾을 수 없습니다.` });

  const existing = issues[idx];
  const body = req.body || {};
  if (body.no !== undefined && parseNo(body.no) !== no) {
    return res.status(400).json({ error: '주소의 호수와 다른 호수로는 바꿀 수 없습니다.' });
  }

  const { rec, errors } = buildRecord(body, existing);

  const pdfFile = req.files && req.files.pdf && req.files.pdf[0];
  const thumbFile = req.files && req.files.thumb && req.files.thumb[0] && req.files.thumb[0].size ? req.files.thumb[0] : null;
  if (pdfFile && !looksLikePdf(pdfFile)) errors.push('첨부한 파일이 PDF가 아닙니다. (.pdf 파일만 가능)');
  if (thumbFile && !looksLikeImage(thumbFile)) errors.push('썸네일은 JPG·PNG·WEBP 이미지 파일만 가능합니다.');

  if (body.removeThumb === '1' || body.removeThumb === true || body.removeThumb === 'true') {
    rec.thumbUrl = null;
  }

  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const oldPdfUrl = existing.pdfUrl;
  const oldThumbUrl = existing.thumbUrl;

  if (pdfFile) {
    const pdfName = pdfFileName(rec.no, rec.date);
    fs.writeFileSync(path.join(PDF_DIR, pdfName), pdfFile.buffer);
    rec.pdfUrl = `/uploads/pdfs/${pdfName}`;
  } else if (oldPdfUrl && rec.date !== existing.date) {
    // 날짜가 바뀌었고 새 PDF는 없으면 기존 파일명을 유지한다 (링크 깨짐 방지)
    rec.pdfUrl = oldPdfUrl;
  }

  if (thumbFile) {
    const ext = imageExt(thumbFile);
    const name = thumbFileName(rec.no, rec.date, ext);
    fs.writeFileSync(path.join(IMG_DIR, name), thumbFile.buffer);
    rec.thumbUrl = `/uploads/imgs/${name}`;
  }

  rec.no = no;
  issues[idx] = rec;
  saveIssues(issues);

  if (oldPdfUrl && oldPdfUrl !== rec.pdfUrl) removeUploadIfUnused(oldPdfUrl, 'pdfs', issues, no);
  if (oldThumbUrl && oldThumbUrl !== rec.thumbUrl) removeUploadIfUnused(oldThumbUrl, 'imgs', issues, no);

  return res.json(rec);
}

function looksLikePdf(file) {
  const buf = file.buffer || Buffer.alloc(0);
  const isMagic = buf.length >= 5 && buf.slice(0, 5).toString('latin1') === '%PDF-';
  const nameOk = typeof file.originalname === 'string' && /\.pdf$/i.test(file.originalname);
  return isMagic && (nameOk || file.mimetype === 'application/pdf');
}

function imageExt(file) {
  const mt = String(file.mimetype || '').toLowerCase();
  const nm = String(file.originalname || '').toLowerCase();
  if (mt === 'image/png' || nm.endsWith('.png')) return 'png';
  if (mt === 'image/webp' || nm.endsWith('.webp')) return 'webp';
  return 'jpg';
}

function looksLikeImage(file) {
  const mt = String(file.mimetype || '').toLowerCase();
  const nm = String(file.originalname || '').toLowerCase();
  return (
    ['image/jpeg', 'image/png', 'image/webp'].includes(mt) ||
    /\.(jpg|jpeg|png|webp)$/.test(nm)
  );
}

app.post('/api/admin/issues', (req, res, next) => {
  if (req.is('multipart/form-data')) {
    return uploadFields(req, res, (err) => {
      if (err) return next(err);
      try {
        return handleCreate(req, res);
      } catch (e) {
        return next(e);
      }
    });
  }
  return handleCreate(req, res);
});

app.put('/api/admin/issues/:no', (req, res, next) => {
  if (req.is('multipart/form-data')) {
    return uploadFields(req, res, (err) => {
      if (err) return next(err);
      try {
        return handleUpdate(req, res);
      } catch (e) {
        return next(e);
      }
    });
  }
  return handleUpdate(req, res);
});

app.delete('/api/admin/issues/:no', (req, res) => {
  const no = parseNo(req.params.no);
  if (!no) return res.status(400).json({ error: '호수가 올바르지 않습니다.' });
  const issues = loadIssues();
  const idx = issues.findIndex((i) => i.no === no);
  if (idx === -1) return res.status(404).json({ error: `제${no}호를 찾을 수 없습니다.` });
  const [removed] = issues.splice(idx, 1);
  saveIssues(issues);
  removeUploadIfUnused(removed.pdfUrl, 'pdfs', issues, no);
  removeUploadIfUnused(removed.thumbUrl, 'imgs', issues, no);
  res.json({ ok: true, no });
});

// API 404 (관리자/공개 공통)
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API를 찾을 수 없습니다.' });
});

// ---------------------------------------------------------------------------
// 페이지 라우팅
// ---------------------------------------------------------------------------

function sendIssuePage(req, res, noParam) {
  const no = parseNo(noParam);
  const issue = no ? loadIssues().find((i) => i.no === no && i.status === 'published') : null;
  if (!issue) {
    return res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
  }
  const htmlPath = path.join(PUBLIC_DIR, 'issue.html');
  let html = fs.readFileSync(htmlPath, 'utf8');
  const { title, lines, desc, image } = seoHead(issue);
  html = html
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(title)}</title>`)
    .replace('<!-- SSR_SEO -->', lines.join('\n  '))
    .replace(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${escapeHtml(image)}">`)
    .replace(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${escapeHtml(title)}">`)
    .replace(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${escapeHtml(desc)}">`)
    .replace(/<meta name="twitter:image" content="[^"]*">/, `<meta name="twitter:image" content="${escapeHtml(image)}">`);
  res.setHeader('Cache-Control', 'no-cache');
  return res.type('html').send(html);
}

app.get('/issues/:no', (req, res) => sendIssuePage(req, res, req.params.no));

app.get('/issue.html', (req, res) => {
  if (req.query.no !== undefined && req.query.no !== '') return sendIssuePage(req, res, req.query.no);
  return res.sendFile(path.join(PUBLIC_DIR, 'issue.html'));
});

app.get(['/admin', '/admin/'], (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});

// 정적 파일 (public/)
app.use(
  express.static(PUBLIC_DIR, {
    extensions: ['html'],
    setHeaders(res, filePath) {
      if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
    },
  })
);

// 업로드 파일 (PDF·이미지)
app.use(
  '/uploads',
  express.static(UPLOAD_DIR, {
    fallthrough: true,
    setHeaders(res, filePath) {
      if (filePath.endsWith('.pdf')) res.setHeader('Cache-Control', 'public, max-age=3600');
      else res.setHeader('Cache-Control', 'public, max-age=604800');
    },
  })
);

// 404
app.use((req, res) => {
  res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
});

// 오류 처리
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const msg =
      err.code === 'LIMIT_FILE_SIZE'
        ? '파일 크기가 너무 큽니다. (PDF 30MB 이하, 썸네일 5MB 이하)'
        : `업로드 오류: ${err.message}`;
    return res.status(413).json({ error: msg });
  }
  const status = err.status || 500;
  if (status >= 500) console.error('[error]', err);
  if (req.path.startsWith('/api/')) return res.status(status).json({ error: err.message || '서버 오류가 발생했습니다.' });
  return res.status(status).send(err.message || '서버 오류가 발생했습니다.');
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`[THE KID NEWS] v${APP_VERSION} listening on http://0.0.0.0:${PORT}`);
    console.log(`[THE KID NEWS] site url: ${SITE_URL}`);
    if (ADMIN_PASSWORD === 'CHANGE_ME') {
      console.warn('[THE KID NEWS] 경고: ADMIN_PASSWORD 가 기본값(CHANGE_ME)입니다. .env 에서 반드시 변경하세요.');
    }
  });
}

module.exports = app;
