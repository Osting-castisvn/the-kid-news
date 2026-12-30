# Changelog

## v1.1.1 — 2026-12-30

### 4컷 만화 UI 개편 (`public/issue.js`, `public/styles.css`)
- 기존 통이미지 + 하단 분리된 줄거리·대사 말풍선 구조를 **2×2 4컷 그리드(`.comic-grid-4`)**로 통합
- 각 컷 이미지(1/4 크롭) 바로 아래에 해당 컷의 번호 배지(`1~4`), 좌/우 대사 말풍선, 줄거리 설명을 한 카드로 묶어 배치

## v1.1.0 — 2026-12-30

### 제4호 (2026-12-30) 시드·공개 PDF
- `scripts/episodes_public.json`에 제4호 원문 추가 (비식별화: 지율이 → 해솔이, 3곳)
- `public/images/issues/day4_news1.jpg`·`day4_news2.jpg`·`day4_comic.jpg`·`day4_history.jpg` 4장 추가
- `uploads/pdfs/THE-KID-NEWS_No-04_2026-12-30.pdf` 생성 (914,588B, A4 3장)
  - 1장: AI와 함께 찾아낸 왜소행성 후보 · 제주 바다 남방큰돌고래 166마리
  - 2장: 속담 `천 리 길도 한 걸음부터` 4컷 만화 + 장수왕
  - 3장: 필사 `올 한 해 정말 수고했어요. 내일의 나를 응원해요.` + 8급 한자 七·八

### `scripts/make_public_pdf.py` (미니앱 12-29 개편 반영)
- A4 인쇄 여백 20pt → 28pt
- 3장 필사: `1. 흐린 글자 따라 쓰기` + `2. 빈 칸에 혼자 써 보기` 10열 원고지 두 세트 (문장 길이에 맞춰 2~4행)
- `핵심 단어` 줄 자동 맞춤 글자 하한 7.5pt → 6.2pt, 구분점 간격 축소
- 8급 한자 따라 쓰기 칸: 10열 폭에 맞춰 칸 크기·간격 자동 계산 (24pt)
- `THE KID NEWS 제N호` 배지·헤더는 그대로 유지

## v1.0.0 — 2026-12-29

### 공개 사이트 (`public/`)
- **홈 (`index.html` + `app.js`)**: 마스트헤드(`THE KID NEWS` · "매일 아침 아이와 함께 읽는 어린이 신문"), 최신 호 대표 카드(호수·날짜·제목·부제·코너 배지·한 줄 요약·`신문 읽기 & PDF` / `A4 PDF 다운로드` 버튼), 검색 바(`/api/issues?q=`), 지난 호 보관함 그리드(`No. 03`, `No. 02`, `No. 01` …), 상단·중단·하단 AdSense 슬롯(주석 안내 포함), 소개·개인정보처리방침·이용약관·문의 링크 푸터
- **호 상세 (`issue.html` + `issue.js`, `/issues/:no` rewrite)**: 어린이 뉴스 1~2건, 오늘의 어휘/사자성어(한자 뜻·예문·교훈·4컷 만화 줄거리·대사), 한국사 인물 이야기와 대표 업적, 오늘의 필사 문장(원고지 칸), 8급 한자 2자, A4 PDF 미리보기(`<iframe>`)와 `🖨️ 인쇄하기` · `🔗 링크 복사` · `새 탭에서 PDF 열기` · `A4 PDF 다운로드` 버튼
- **관리자 (`admin.html`, `/admin`)**: 비밀번호 로그인, PDF 드래그 앤 드롭 업로드, 메타 입력칸(`no`, `date`, `title`, `subtitle`, `newsSummary`, `vocabTitle`, `vocabDesc`, `historyTitle`, `historyDesc`, `copywriting`, `hanja`, `status`) + **JSON 요약 붙여넣기 자동 채우기**, 썸네일 업로드, 등록된 호 목록(수정 · 발행/임시저장 전환 · 보기 · PDF · 삭제)
- **정책·SEO 페이지**: `about.html`, `privacy.html`, `terms.html`, `contact.html`, `404.html`, `robots.txt`, `ads.txt`, `favicon.svg`
- 모바일 우선 반응형 한국어 편집 디자인 (`styles.css`, 빌드 단계 없음), 인쇄용 스타일 포함

### 서버 (`server.js`, Node.js + Express + multer)
- 포트 `process.env.PORT || 3090`, `data/issues.json` 메타데이터 + `uploads/pdfs/` PDF + `uploads/imgs/` 썸네일 저장
- 공개 API: `GET /api/issues`(발행 호, 호수 내림차순, `?q=` 검색), `GET /api/issues/:no`, `GET /api/health`, `GET /sitemap.xml`, `GET /rss.xml`
- 관리자 API: `POST /api/admin/login`(세션 토큰 12시간, 로그인 실패 잠금), `POST /api/admin/logout`, `GET /api/admin/issues`, `POST /api/admin/issues`(multipart PDF + 메타데이터), `PUT /api/admin/issues/:no`(JSON/multipart), `DELETE /api/admin/issues/:no`
- 인증: `x-admin-password` 헤더 또는 `Authorization: Bearer <token>` 토큰, `ADMIN_PASSWORD` 환경변수(기본 `CHANGE_ME`, 실제 비밀번호 하드코딩 없음)
- PDF 매직바이트·크기(30MB) 검증, 파일명 자동 생성(`THE-KID-NEWS_No-{NN}_{YYYY-MM-DD}.pdf`), 삭제 시 미사용 PDF·썸네일 정리, `/issues/:no` 서버 렌더링 SEO 메타태그·JSON-LD 주입, 보안 헤더

### 시드 데이터 · 공개 PDF (No.1~3)
- 비공개 어린이 신문 원문을 비식별화(아이 이름 → 해솔, 제호 → THE KID NEWS)해 `scripts/episodes_public.json`·`public/images/issues/`·`data/issues.json` 구성
- `scripts/make_public_pdf.py`(Jua 폰트, `THE KID NEWS 제N호 | YYYY-MM-DD` 헤더, 4컷 캐시 자동 갱신)로 A4 3장 공개 PDF 생성
  - `uploads/pdfs/THE-KID-NEWS_No-01_2026-12-27.pdf`
  - `uploads/pdfs/THE-KID-NEWS_No-02_2026-12-28.pdf`
  - `uploads/pdfs/THE-KID-NEWS_No-03_2026-12-29.pdf`

### 배포
- `.env.example`, `.gitignore`, `deploy.sh` (Mac mini Antigravity → `root@192.168.0.115:/home/the-kid-news`, 코드 업로드 + `npm install --omit=dev` + 재시작 + 헬스체크, 서버 `data/issues.json`·`uploads/`·`.env` 보존)
- `deploy/nginx-kidnews.l-lab.io.conf` — `kidnews.l-lab.io` → `127.0.0.1:3090` 리버스 프록시, `client_max_body_size 30M;`, 관리자 경로 `no-store`, gzip, 숨김파일 차단
- `README.md` — 로컬 실행, 관리자 사용법·JSON 양식, API, 시드 PDF 재생성, 서버/Nginx/DNS/HTTPS 배포 절차
