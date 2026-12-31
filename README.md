# THE KID NEWS

> 매일 아침 아이와 함께 읽는 어린이 신문 — **https://kidnews.l-lab.io**

관리자가 A4 PDF를 업로드해 새 호를 올리면, 웹페이지에는 어린이 뉴스 · 오늘의 어휘 · 한국사 인물 · 오늘의 필사 문장 · 8급 한자 코너가 구조화된 글로 정리되고, 같은 내용을 A4 PDF로 미리 보고 다운로드·인쇄할 수 있는 어린이 신문 웹사이트입니다.

- 프론트엔드: 정적 HTML/CSS/JS (빌드 단계 없음, 모바일 우선 반응형)
- 백엔드: Node.js + Express + multer, 데이터는 `data/issues.json`, 파일은 `uploads/`
- SEO/광고: `sitemap.xml` · `rss.xml` · 호별 메타태그/JSON-LD · AdSense 광고 슬롯 준비

---

## 폴더 구조

```
the-kid-news/
├── server.js                  # Express 서버 (공개 API · 관리자 API · 페이지 라우팅)
├── package.json / package-lock.json
├── .env.example               # 환경변수 예시 (실제 .env 는 커밋하지 않음)
├── deploy.sh                  # 맥미니 → 192.168.0.115 배포 스크립트
├── deploy/
│   └── nginx-kidnews.l-lab.io.conf   # kidnews.l-lab.io Nginx vhost
├── data/
│   └── issues.json            # 호별 메타데이터 (시드 No.1~4 포함)
├── uploads/
│   ├── pdfs/                  # A4 PDF (시드: No.01~04)
│   └── imgs/                  # 업로드 썸네일
├── public/
│   ├── index.html / app.js    # 홈 (이번 호 · 검색 · 보관함)
│   ├── issue.html / issue.js  # 호 상세 (본문 + PDF 미리보기 + 인쇄/복사)
│   ├── admin.html             # 관리자 (로그인 · PDF 업로드 · JSON 자동 채우기 · 목록)
│   ├── styles.css
│   ├── about.html / privacy.html / terms.html / contact.html / 404.html
│   ├── robots.txt / ads.txt / favicon.svg
│   └── images/
│       ├── og-kidnews.png     # 브랜드 OG 이미지 (1200×630, "Kid news")
│       ├── apple-touch-icon.png
│       └── issues/            # 시드 호 삽화 (4컷 만화 · 뉴스 그림)
├── scripts/
│   ├── make_public_pdf.py     # 공개판 A4 3장 PDF 생성기
│   ├── episodes_public.json   # 비식별화된 시드 원문 (No.1~4)
│   └── Jua-Regular.ttf        # 제목용 한글 폰트
├── CHANGELOG.md
└── README.md
```

---

## 로컬 실행

Node.js 18 이상 (권장 20)이 필요합니다.

```bash
npm install
cp .env.example .env      # ADMIN_PASSWORD 를 원하는 비밀번호로 바꾸세요
npm start                 # http://localhost:3090
```

| 주소 | 설명 |
|---|---|
| `http://localhost:3090/` | 홈 (이번 호 · 검색 · 지난 호 보관함) |
| `http://localhost:3090/issue.html?no=3` 또는 `/issues/3` | 제3호 상세 |
| `http://localhost:3090/admin` | 관리자 페이지 |
| `http://localhost:3090/api/issues` | 공개 API (발행된 호, `?q=` 검색) |
| `http://localhost:3090/sitemap.xml` · `/rss.xml` | 사이트맵 · RSS |

### 환경변수 (`.env`)

| 이름 | 기본값 | 설명 |
|---|---|---|
| `PORT` | `3090` | 서버 포트 |
| `ADMIN_PASSWORD` | `CHANGE_ME` | 관리자 로그인 비밀번호 (반드시 변경) |
| `SITE_URL` | `https://kidnews.l-lab.io` | canonical · sitemap · RSS 에 쓰는 공개 주소 |

---

## 관리자 페이지 (`/admin`)

1. 비밀번호(`ADMIN_PASSWORD`)로 로그인합니다. (토큰 12시간 유효, 10회 실패 시 10분 잠금)
2. **새 호 등록**
   - **A4 PDF**: 파일을 끌어다 놓거나 클릭해서 선택 (30MB 이하 `.pdf`). 파일명은 자동으로 `THE-KID-NEWS_No-{NN}_{YYYY-MM-DD}.pdf` 로 저장됩니다.
   - **JSON 요약 붙여넣기 자동 채우기**: 아래 형식의 JSON을 붙여넣고 `✨ 자동 채우기`를 누르면 모든 입력칸과 상세 코너 데이터가 한 번에 채워집니다.
   - 폼 칸 직접 입력만으로도 저장할 수 있습니다(요약 카드 + 간단 코너 표시).
   - 상태: `draft`(발행예정) / `published`(발행완료). `published`만 홈·API·sitemap에 노출됩니다.
3. **등록된 호 목록**: `✏️ 수정` · `📄 PDF` · `👀 보기` · `▶ 발행/⏸ 임시저장` · `🗑 삭제`.

### JSON 붙여넣기 형식

```json
{
  "no": 4,
  "date": "2026-12-30",
  "title": "오늘의 신문 제목",
  "subtitle": "한 줄 부제",
  "status": "draft",
  "newsSummary": "이번 호 한 줄 소개",
  "vocabTitle": "칠전팔기 (七顚八起)",
  "vocabDesc": "일곱 번 넘어져도 여덟 번 일어난다는 뜻이에요.",
  "historyTitle": "장수왕",
  "historyDesc": "평양으로 도읍을 옮긴 고구려의 임금",
  "copywriting": "넘어져도 다시 일어나!",
  "hanja": "七 · 八",
  "tags": ["어린이 뉴스", "어휘", "한국사", "필사", "8급 한자"],
  "news": [
    {
      "category": "과학 · 우주",
      "title": "뉴스 제목",
      "subtitle": "뉴스 부제",
      "body": "본문 …",
      "image": "/images/issues/파일명.jpg",
      "keywords": ["낱말: 설명"],
      "question": "생각해 볼 질문?"
    }
  ],
  "vocabs": [
    {
      "type": "사자성어",
      "title": "칠전팔기 (七顚八起)",
      "subtitle": "부제",
      "meaning": "뜻 설명",
      "breakdownTitle": "한자 뜻",
      "breakdown": [{ "ch": "七", "sound": "칠", "desc": "일곱 칠" }],
      "panels": ["1컷 설명", "2컷 설명", "3컷 설명", "4컷 설명"],
      "speeches": [{ "left": "대사", "right": "대사" }],
      "example": "예문",
      "lesson": "교훈",
      "summary": "오늘의 한 줄 정리",
      "image": "/images/issues/파일명.jpg"
    }
  ],
  "history": {
    "title": "장수왕",
    "subtitle": "부제",
    "era": "삼국시대 · 고구려",
    "story": "이야기 본문",
    "achievements": ["업적 1", "업적 2"],
    "point": "꼭 기억할 포인트",
    "summary": "오늘의 한 줄 정리",
    "image": "/images/issues/파일명.jpg"
  },
  "copywritingDetail": {
    "title": "오늘의 필사 문장",
    "subtitle": "따뜻한 마음을 담아 천천히 따라 써 보세요",
    "items": [{ "label": "오늘의 문장", "text": "넘어져도 다시 일어나!" }]
  },
  "hanjaDetail": [
    { "char": "七", "reading": "일곱 칠", "strokes": 2, "tip": "팁", "words": "칠월(七月)" }
  ]
}
```

> 평평한 요약 필드(`no`·`date`·`title`·`subtitle`·`newsSummary`·`vocabTitle`·`vocabDesc`·`historyTitle`·`historyDesc`·`copywriting`·`hanja`·`status`)만 있어도 저장됩니다. `news`/`vocabs`/`history`/`copywritingDetail`/`hanjaDetail`/`tags`가 있으면 호 상세 페이지에 풀 구성으로 표시됩니다.
> `vocabs` 대신 단일 `vocab`(+`vocabType`), `sajaseongeo`/`proverb`/`idiom`/`economy` 같은 예전 코너 키도 자동으로 `vocabs`로 변환됩니다.

---

## API

### 공개

| 메서드 | 경로 | 설명 |
|---|---|---|
| GET | `/api/health` | 상태 확인 (`{ ok, version, site }`) |
| GET | `/api/issues?q=검색어` | 발행된 호 목록 (호수 내림차순, `q`로 제목·본문·키워드 검색, 대표 이미지 `coverUrl` 포함) |
| GET | `/api/issues/:no` | 발행된 특정 호 (`coverUrl` 포함) |
| GET | `/sitemap.xml` | 사이트맵 (홈 · 발행 호 · 정책 페이지) |
| GET | `/rss.xml` | RSS 2.0 피드 |

### 관리자 (`Authorization: Bearer <token>` 또는 `x-admin-password: <비밀번호>` 헤더)

| 메서드 | 경로 | 설명 |
|---|---|---|
| POST | `/api/admin/login` | `{ "password": "..." }` → `{ ok, token, expiresAt }` |
| POST | `/api/admin/logout` | 세션 토큰 폐기 |
| GET | `/api/admin/issues` | 전체 호 (draft 포함, 내림차순) |
| POST | `/api/admin/issues` | 새 호 등록 (multipart: `pdf`(필수) + `thumb`(선택) + 메타 필드 + `detailJson`) |
| PUT | `/api/admin/issues/:no` | 수정 (JSON 또는 multipart, `pdf`/`thumb` 선택) |
| DELETE | `/api/admin/issues/:no` | 삭제 (연결된 PDF·썸네일 파일도 함께 삭제) |

curl 예시:

```bash
curl -s -X POST http://localhost:3090/api/admin/login \
  -H 'Content-Type: application/json' -d '{"password":"YOUR_PASSWORD"}'

curl -s http://localhost:3090/api/admin/issues \
  -H "Authorization: Bearer $TOKEN"

curl -s -X POST http://localhost:3090/api/admin/issues \
  -H "Authorization: Bearer $TOKEN" \
  -F pdf=@THE-KID-NEWS_No-04_2026-12-30.pdf \
  -F no=4 -F date=2026-12-30 -F title="제4호 제목" -F status=published \
  -F detailJson='{"tags":["어린이 뉴스","어휘"]}'
```

---

## 시드 데이터 · PDF 재생성 (No.1 ~ No.6)

`data/issues.json` 과 `uploads/pdfs/THE-KID-NEWS_No-0{1,2,3,4,5,6}_*.pdf` 는 아래 원문을 공개용으로 비식별화해 만든 시드입니다.

- 원문: 어린이 신문 미니앱의 `episodes.json` + `imgs/` → `scripts/episodes_public.json`, `public/images/issues/`
- 비식별화: 원문의 아이 이름 → `해솔`, 원래 제호 → `THE KID NEWS` 로 바꿔 공개용으로 정리
- PDF 생성 (Python 3 + reportlab + Pillow 필요):

```bash
python3 -m pip install reportlab pillow
python3 scripts/make_public_pdf.py --no 1
python3 scripts/make_public_pdf.py --no 2
python3 scripts/make_public_pdf.py --no 3
python3 scripts/make_public_pdf.py --no 4
python3 scripts/make_public_pdf.py --no 5
python3 scripts/make_public_pdf.py --no 6
# → uploads/pdfs/THE-KID-NEWS_No-01_2026-12-27.pdf 등 A4 3장 PDF 생성
```

- 제1~2호: 3장 구성 `[사자성어+속담] / [관용어+경제·사회] / [한국사 인물+8급 한자]`
- 제3호: 3장 구성 `[어린이 뉴스 2건] / [어휘(사자성어)+한국사 인물] / [필사+8급 한자]`
- 제4호(2026-12-30): 3장 구성 `[어린이 뉴스 2건] / [어휘(속담)+한국사 인물(장수왕)] / [필사+8급 한자(七·八)]` — 인쇄 여백 28pt, 3장 필사는 `1. 흐린 글자 따라 쓰기` + `2. 빈 칸에 혼자 써 보기` 두 세트
- 제5호(2026-12-31): 3장 구성 `[어린이 뉴스 2건] / [어휘(관용어)+한국사 인물(진흥왕)] / [필사+8급 한자(九·十)]` — 제4호와 같은 판형(인쇄 여백 28pt, 필사 2세트)
- 제6호(2027-01-01): 3장 구성 `[어린이 뉴스 2건] / [어휘(사자성어)+한국사 인물(선덕여왕)] / [필사+8급 한자(百·千)]` — 제4호와 같은 판형(인쇄 여백 28pt, 필사 2세트)
- 첫 페이지 첫 카드 오른쪽 위에 `THE KID NEWS 제N호 | YYYY-MM-DD` 헤더가 들어가며, 4컷 만화 자르기 캐시는 `scripts/.crop_cache/`(gitignore)에 생성됩니다.

---

## AdSense · SEO 설정

- 광고 슬롯: `index.html`(상단/중단/하단), `issue.html`(본문 하단)에 `.ad-slot` 컨테이너와 함께 주석으로 `<ins class="adsbygoogle">` 예시가 준비되어 있습니다.
- AdSense 승인 후 할 일:
  1. 각 페이지 `<head>` 의 AdSense `<script>` 주석을 풀고 `ca-pub-XXXXXXXXXXXXXXXX` 를 본인 게시자 ID로 변경
  2. 광고 슬롯 주석 안의 `<ins>` + push 스크립트를 복사해 `.ad-slot` 안에 붙이고 `data-ad-client` / `data-ad-slot` 값 입력
  3. `public/ads.txt` 의 주석을 풀어 `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0` 입력
- SEO: `sitemap.xml` · `rss.xml` 자동 생성, `/issues/:no` 서버 렌더링 시 `<title>`·description·canonical·OG·JSON-LD(`NewsArticle`) 주입, `robots.txt` 에서 `/admin`·`/api/admin` 차단.

---

## 배포 — Mac mini Antigravity → 192.168.0.115 (vnrun.vn 서버)

`kidnews.l-lab.io` 는 **vnrun.vn 과 같은 서버(192.168.0.115, Rocky Linux 9)** 의 `/home/the-kid-news` 에서 Node 앱(포트 3090)으로 돌고, Nginx 가 80/443 에서 `127.0.0.1:3090` 으로 프록시합니다.
맥미니(안티그래비티 터미널)에서 `deploy.sh` 한 줄로 배포합니다.

### 1) 서버 사전 준비 (최초 1회)

```bash
ssh root@192.168.0.115

# 1. Node.js 20 설치 확인(없으면 설치)
node -v || (dnf module reset -y nodejs && dnf module enable -y nodejs:20 && dnf install -y nodejs)

# 2. 방화벽 (이미 80/443 이 열려 있으면 생략)
firewall-cmd --permanent --add-service=http --add-service=https && firewall-cmd --reload

# 3. 앱 디렉터리
mkdir -p /home/the-kid-news
```

> 맥미니에서 공개키 없이 접속한다면 `sshpass` 설치 후 `SSHPASS=... ./deploy.sh` 로 실행하면 됩니다. (비밀번호를 스크립트·저장소에 적지 않습니다.)
> 공개키를 쓰면 `~/.ssh/config` 에 `192.168.0.115` Host 를 두고 그냥 `./deploy.sh` 만 실행하면 됩니다.
> 맥미니에서 `No route to host` 가 나면: `시스템 설정 → 개인정보 보호 및 보안 → 로컬 네트워크` 에서 Antigravity(터미널)를 켜 주세요.

### 2) 앱 배포

```bash
cd <the-kid-news 폴더>
chmod +x deploy.sh
./deploy.sh            # 코드 업로드 → 서버 npm install --omit=dev → 앱 재시작 → /api/health 확인
```

- 서버의 `data/issues.json`, `uploads/`(PDF·썸네일), `.env` 는 **덮어쓰지 않습니다.** 처음 배포할 때 서버에 없으면 시드 데이터를 올려 줍니다.
- 서버에 `.env` 가 없으면 `ADMIN_PASSWORD` 를 무작위로 생성해 `/home/the-kid-news/.env` 에 저장합니다. 확인:

```bash
ssh root@192.168.0.115 "grep ADMIN_PASSWORD /home/the-kid-news/.env"
```

- 로그 확인: `ssh root@192.168.0.115 "tail -f /home/the-kid-news/app.log"`

### 3) Nginx vhost (`deploy/nginx-kidnews.l-lab.io.conf`)

```bash
./deploy.sh nginx      # /etc/nginx/conf.d/kidnews.l-lab.io.conf 설치 → nginx -t → systemctl reload nginx
# 또는 수동으로:
scp deploy/nginx-kidnews.l-lab.io.conf root@192.168.0.115:/etc/nginx/conf.d/kidnews.l-lab.io.conf
ssh root@192.168.0.115 "nginx -t && systemctl reload nginx"
```

vhost 요점:

- `server_name kidnews.l-lab.io;`
- `client_max_body_size 30M;` — A4 PDF 업로드(앱 multer 제한 30MB와 동일)
- 모든 요청을 `proxy_pass http://127.0.0.1:3090;` 로 전달, `/api/admin/`·`/admin` 은 `Cache-Control: no-store`
- 숨김파일(`.env`, `.git` 등) 403 차단, gzip 적용
- (선택) `location /uploads/ { alias /home/the-kid-news/uploads/; }` 주석을 풀면 PDF·이미지를 Nginx가 직접 서빙

### 4) DNS · HTTPS

- DNS: `kidnews.l-lab.io` A 레코드를 vnrun.vn 과 같은 서버 공인 IP(예: `27.72.88.40`)로 등록합니다. (Cloudflare 프록시 사용 시 SSL 모드 Full)
- HTTPS 인증서(Let's Encrypt):

```bash
ssh root@192.168.0.115 "certbot --nginx -d kidnews.l-lab.io"
```

- 확인:

```bash
curl -I https://kidnews.l-lab.io/
curl -s https://kidnews.l-lab.io/api/issues | head -c 300
curl -s https://kidnews.l-lab.io/uploads/pdfs/THE-KID-NEWS_No-03_2026-12-29.pdf -o /dev/null -w '%{http_code}\n'
```

### 🛠 문제 해결

| 증상 | 확인 |
|---|---|
| 502 Bad Gateway | 앱이 꺼져 있음 → `ssh root@192.168.0.115 "tail -n 50 /home/the-kid-news/app.log; cat /home/the-kid-news/app.pid"` |
| PDF 업로드 413 | Nginx `client_max_body_size 30M;` 확인 (30MB 초과 PDF는 거부됨) |
| 관리자 로그인 401 | 서버 `.env` 의 `ADMIN_PASSWORD` 와 입력값 확인 |
| 새 호가 홈에 안 보임 | 상태가 `published`(발행완료)인지 확인 — `draft` 는 노출되지 않음 |

---

## 문의

- 운영자: THE KID NEWS
- 카카오톡 오픈채팅: https://open.kakao.com/o/sRILQH3i

---

## v1.2.0 주요 변경

- **웹 템플릿 = A4 PDF 3장**: `1장` 어린이 뉴스 2열 카드(배지 → 제목 → 부제 → 본문 → 그림 → 핵심 단어 → 생각 톡톡!) · `2장` 어휘(`뜻` → 좌측 사이드바 + 우측 4컷 만화(줄거리 → 말풍선 → 그림) → 한 줄 정리)와 한국사(좌측 시대·본문·포인트·업적 + 우측 그림) · `3장` 필사 2세트(`1. 흐린 글자 따라 쓰기` + `2. 빈 칸에 혼자 써 보기`)와 8급 한자 2열 카드(따라 쓰기 격자)
- **본문 하단 PDF 미리보기 섹션 제거**: PDF 버튼은 상단 action-bar에만 유지
- **관리자 메뉴 숨김**: 공개 페이지의 `/admin` 링크 제거 (`/admin` 주소·`public/admin.html`은 그대로)
- **문의 채널**: 카카오톡 오픈채팅(https://open.kakao.com/o/sRILQH3i)으로 통일
- **브랜드**: 새 `public/favicon.svg` · `public/images/og-kidnews.png` · `public/images/apple-touch-icon.png` (`Kid news` 문구), 모든 페이지 `icon`·`og:image`·`twitter:image` 통일
- **대표 이미지**: `/api/issues` 응답 `coverUrl` 및 홈 히어로·보관함 카드 썸네일 자동 폴백(`thumbUrl` → `news[0]` → `vocabs[0]` → `history` → `day{no}_news1.jpg`)
