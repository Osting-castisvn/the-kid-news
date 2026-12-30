#!/usr/bin/env python3
"""THE KID NEWS 공개판 A4 3장 PDF 생성기.

mini-apps/jiyul-cartoon-hanja/make_pdf.py 를 공개 사이트용으로 개조한 스크립트.
- 데이터: scripts/episodes_public.json (비식별화: 아이 이름 → 해솔, 제호 → THE KID NEWS)
- 이미지: public/images/issues/
- 출력(기본): uploads/pdfs/THE-KID-NEWS_No-{NN}_{YYYY-MM-DD}.pdf

사용법:
    python3 scripts/make_public_pdf.py --no 3
    python3 scripts/make_public_pdf.py --no 3 --out /tmp/test.pdf
"""
import argparse
import json
import os
from PIL import Image as PILImage
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

FONT_SANS = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
FONT_SERIF = "/usr/share/fonts/pickle-hwp/NotoSerifCJKkr-Regular.ttf"
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_DIR = os.path.dirname(SCRIPT_DIR)
FONT_JUA = os.path.join(SCRIPT_DIR, "Jua-Regular.ttf")
pdfmetrics.registerFont(TTFont("NotoSansKR", FONT_SANS))
pdfmetrics.registerFont(TTFont("NotoSerifKR", FONT_SERIF))
HAS_JUA = os.path.isfile(FONT_JUA)
if HAS_JUA:
    pdfmetrics.registerFont(TTFont("JuaKR", FONT_JUA))

EP_FILE = os.path.join(SCRIPT_DIR, "episodes_public.json")
IMG_DIR = os.path.join(REPO_DIR, "public", "images", "issues")
CACHE_DIR = os.path.join(SCRIPT_DIR, ".crop_cache")

W, H = A4  # 595.27 x 841.89 pt


def wrap_text(c, text, font_name, font_size, max_w):
    if not text:
        return []
    lines = []
    cur = ""
    for ch in str(text):
        if ch == "\n":
            lines.append(cur)
            cur = ""
            continue
        test = cur + ch
        if c.stringWidth(test, font_name, font_size) <= max_w:
            cur = test
        else:
            if cur:
                lines.append(cur)
            cur = ch
    if cur:
        lines.append(cur)
    return lines


def draw_wrapped(c, text, x, y, font_name, font_size, max_w, leading=None, color=colors.HexColor("#221E1A")):
    if leading is None:
        leading = font_size * 1.32
    c.setFont(font_name, font_size)
    c.setFillColor(color)
    for ln in wrap_text(c, text, font_name, font_size, max_w):
        c.drawString(x, y, ln)
        y -= leading
    return y


def ensure_crop(filename, idx):
    safe = os.path.basename(filename or "")
    if not safe:
        return None
    src = os.path.join(IMG_DIR, safe)
    if not os.path.isfile(src):
        return None
    os.makedirs(CACHE_DIR, exist_ok=True)
    out = os.path.join(CACHE_DIR, f"{os.path.splitext(safe)[0]}_p{idx}.jpg")
    if not os.path.isfile(out) or os.path.getmtime(out) < os.path.getmtime(src):
        im = PILImage.open(src).convert("RGB")
        w, h = im.size
        hw, hh = w // 2, h // 2
        px, py = int(w * 0.03), int(h * 0.03)
        boxes = [
            (px, py, hw - px // 2, hh - py // 2),
            (hw + px // 2, py, w - px, hh - py // 2),
            (px, hh + py // 2, hw - px // 2, h - py),
            (hw + px // 2, hh + py // 2, w - px, h - py),
        ]
        im.crop(boxes[idx]).save(out, format="JPEG", quality=85)
    return out


def draw_poster_half(c, ep, cat_label, d, fallback_img, px, py, pw, ph, is_first_card=False):
    # Outer poster card
    c.setFillColor(colors.HexColor("#FFFDF8"))
    c.setStrokeColor(colors.HexColor("#221E1A"))
    c.setLineWidth(1.6)
    c.roundRect(px, py, pw, ph, 10, fill=1, stroke=1)

    # Header
    top_y = py + ph - 10
    c.setFillColor(colors.HexColor("#1E293B"))
    c.roundRect(px + 10, top_y - 26, 96, 26, 5, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("NotoSansKR", 7.2)
    c.drawCentredString(px + 58, top_y - 10, f"THE KID NEWS 제{ep.get('day')}호")
    c.setFillColor(colors.HexColor("#FACC15"))
    c.setFont("NotoSansKR", 8.8)
    c.drawCentredString(px + 58, top_y - 21, cat_label)

    title = str(d.get("title") or "-")
    sub = str(d.get("subtitle") or "")

    if is_first_card:
        # Clean single-line Jua masthead inside top-right of first card on Page 1
        c.setFillColor(colors.HexColor("#1E293B"))
        c.setFont("JuaKR" if HAS_JUA else "NotoSansKR", 12)
        c.drawRightString(px + pw - 12, top_y - 17, f"THE KID NEWS 제{ep.get('day')}호 | {ep.get('date')}")
        title_cx = px + pw * 0.44
        head_h = 32
    else:
        c.setFillColor(colors.HexColor("#5B5248"))
        c.setFont("NotoSansKR", 8)
        c.drawRightString(px + pw - 10, top_y - 10, str(ep.get("date") or ""))
        title_cx = px + pw / 2 + 24
        head_h = 32

    c.setFillColor(colors.HexColor("#B45309"))
    c.setFont("NotoSansKR", 8)
    c.drawCentredString(title_cx, top_y - 9, sub)
    c.setFillColor(colors.HexColor("#7F1D1D"))
    c.setFont("NotoSansKR", 13.5)
    c.drawCentredString(title_cx, top_y - 24, title)

    # Meaning bar
    m_y = top_y - head_h
    meaning = str(d.get("meaning") or "")
    m_lines = wrap_text(c, f"뜻: {meaning}", "NotoSansKR", 8.5, pw - 32)[:2]
    m_h = max(20, len(m_lines) * 11 + 7)
    c.setFillColor(colors.HexColor("#FFF3D6"))
    c.setStrokeColor(colors.HexColor("#F59E0B"))
    c.setLineWidth(1)
    c.roundRect(px + 10, m_y - m_h, pw - 20, m_h, 6, fill=1, stroke=1)
    draw_wrapped(c, "\n".join(m_lines), px + 16, m_y - 12, "NotoSansKR", 8.5, pw - 32, leading=11)

    # Bottom summary (centered horizontally & vertically, slightly larger font)
    sum_text = f"오늘의 한 줄 정리!  {d.get('summary') or meaning}"
    sum_fs = 10.0
    while sum_fs > 7.5 and c.stringWidth(sum_text, "NotoSansKR", sum_fs) > pw - 36:
        sum_fs -= 0.4
    sum_h = 24
    c.setFillColor(colors.HexColor("#FEF3C7"))
    c.setStrokeColor(colors.HexColor("#D97706"))
    c.setLineWidth(1)
    c.roundRect(px + 10, py + 8, pw - 20, sum_h, 6, fill=1, stroke=1)
    c.setFillColor(colors.HexColor("#78350F"))
    c.setFont("NotoSansKR", sum_fs)
    c.drawCentredString(px + pw / 2, py + 8 + (sum_h - sum_fs) / 2 + 1.5, sum_text)

    # Body area
    body_top = m_y - m_h - 8
    body_bot = py + 8 + sum_h + 8
    body_h = body_top - body_bot

    side_w = 158
    gap = 10
    side_x = px + 10
    grid_x = side_x + side_w + gap
    grid_w = pw - 20 - side_w - gap

    # Sidebar
    cur_y = body_top
    bd_title = str(d.get("breakdownTitle") or "핵심 풀이")
    bd_items = []
    for it in (d.get("breakdown") or []):
        if isinstance(it, dict):
            bd_items.append(f"{it.get('ch','')} ({it.get('sound','')}) {it.get('desc','')}")
        else:
            bd_items.append(f"• {it}")

    def draw_side_box(title_txt, lines_list, top):
        nonlocal cur_y
        wrapped = []
        for ln in lines_list:
            wrapped.extend(wrap_text(c, ln, "NotoSansKR", 8, side_w - 14))
        box_h = 18 + len(wrapped) * 10.5 + 6
        if top - box_h < body_bot:
            return
        c.setFillColor(colors.HexColor("#FFF9EC"))
        c.setStrokeColor(colors.HexColor("#E5D4B3"))
        c.setLineWidth(0.9)
        c.roundRect(side_x, top - box_h, side_w, box_h, 6, fill=1, stroke=1)
        c.setFillColor(colors.HexColor("#9A3412"))
        c.setFont("NotoSansKR", 8.5)
        c.drawString(side_x + 7, top - 12, title_txt)
        y0 = top - 23
        c.setFillColor(colors.HexColor("#221E1A"))
        c.setFont("NotoSansKR", 8)
        for ln in wrapped:
            c.drawString(side_x + 7, y0, ln)
            y0 -= 10.5
        cur_y = top - box_h - 6

    if bd_items:
        draw_side_box(bd_title, bd_items, cur_y)
    if d.get("example"):
        draw_side_box("예문 · 예시", [str(d["example"])], cur_y)
    if d.get("lesson"):
        draw_side_box("교훈 · 포인트", [str(d["lesson"])], cur_y)

    # 2x2 Comic Grid (compact square-ish panels)
    cell_gap = 6
    cell_w = (grid_w - cell_gap) / 2
    cell_h = (body_h - cell_gap) / 2
    img_file = (d.get("image") or fallback_img or "").replace("api/img/", "")
    panels = d.get("panels") or []
    speeches = d.get("speeches") or []

    for i in range(4):
        col = i % 2
        row = i // 2
        cx = grid_x + col * (cell_w + cell_gap)
        cy = body_top - (row + 1) * cell_h - row * cell_gap

        c.setFillColor(colors.white)
        c.setStrokeColor(colors.HexColor("#221E1A"))
        c.setLineWidth(1.2)
        c.roundRect(cx, cy, cell_w, cell_h, 6, fill=1, stroke=1)

        p_txt = f"{i+1}. {panels[i] if i < len(panels) else ''}"
        p_lines = wrap_text(c, p_txt, "NotoSansKR", 7.2, cell_w - 10)[:2]
        cap_h = max(21, len(p_lines) * 9.5 + 5)
        c.setFillColor(colors.HexColor("#FAF6ED"))
        c.rect(cx + 1, cy + cell_h - cap_h, cell_w - 2, cap_h - 1, fill=1, stroke=0)
        draw_wrapped(c, "\n".join(p_lines), cx + 5, cy + cell_h - 10, "NotoSansKR", 7.2, cell_w - 10, leading=9.5)

        art_h = cell_h - cap_h - 2
        crop_path = ensure_crop(img_file, i)
        if crop_path and art_h > 15:
            c.drawImage(ImageReader(crop_path), cx + 2, cy + 2, width=cell_w - 4, height=art_h - 2, preserveAspectRatio=True, anchor="c")

        sp = speeches[i] if i < len(speeches) and isinstance(speeches[i], dict) else {}
        left = str(sp.get("left") or "")
        right = str(sp.get("right") or "")
        by = cy + cell_h - cap_h - 3

        def draw_bubble(txt, is_right):
            if not txt:
                return
            fs = 6.8
            max_bw = cell_w * (0.48 if (left and right) else 0.85)
            while fs > 5.0 and c.stringWidth(txt, "NotoSansKR", fs) + 7 > max_bw:
                fs -= 0.4
            bw = min(max_bw, c.stringWidth(txt, "NotoSansKR", fs) + 7)
            bx = (cx + cell_w - bw - 3) if is_right else (cx + 3)
            c.setFillColor(colors.Color(1, 1, 1, alpha=0.93))
            c.setStrokeColor(colors.HexColor("#221E1A"))
            c.setLineWidth(0.7)
            c.roundRect(bx, by - 12, bw, 11.5, 3, fill=1, stroke=1)
            c.setFillColor(colors.HexColor("#111111"))
            c.setFont("NotoSansKR", fs)
            c.drawString(bx + 3.5, by - 8.5, txt)

        draw_bubble(left, False)
        draw_bubble(right, True)


def draw_hanja_half(c, ep, px, py, pw, ph):
    hanja_list = ep.get("hanja") or []
    c.setFillColor(colors.white)
    c.setStrokeColor(colors.HexColor("#221E1A"))
    c.setLineWidth(1.6)
    c.roundRect(px, py, pw, ph, 10, fill=1, stroke=1)

    c.setFillColor(colors.HexColor("#221E1A"))
    c.setFont("NotoSansKR", 13)
    c.drawString(px + 14, py + ph - 24, f"오늘의 8급 한자 2자 (전통 한자체 · 따라 쓰기) — 제{ep.get('day')}호")

    box_w = (pw - 40) / 2
    box_h = 178
    top_y = py + ph - 36

    for idx, h in enumerate(hanja_list[:2]):
        bx = px + 14 + idx * (box_w + 12)
        by = top_y - box_h
        c.setFillColor(colors.HexColor("#FFF9EC"))
        c.setStrokeColor(colors.HexColor("#E4D8BE"))
        c.setLineWidth(1.1)
        c.roundRect(bx, by, box_w, box_h, 8, fill=1, stroke=1)

        ch = str(h.get("char") or "")
        c.setFillColor(colors.white)
        c.setStrokeColor(colors.HexColor("#221E1A"))
        c.roundRect(bx + 18, by + box_h - 76, 66, 66, 8, fill=1, stroke=1)
        c.setFillColor(colors.HexColor("#111111"))
        c.setFont("NotoSerifKR", 42)
        c.drawCentredString(bx + 51, by + box_h - 58, ch)

        c.setDash(3, 3)
        c.setFillColor(colors.white)
        c.setStrokeColor(colors.HexColor("#C2B59B"))
        c.roundRect(bx + box_w - 84, by + box_h - 76, 66, 66, 8, fill=1, stroke=1)
        c.setDash()
        c.setFillColor(colors.Color(0.13, 0.12, 0.1, alpha=0.14))
        c.setFont("NotoSerifKR", 42)
        c.drawCentredString(bx + box_w - 51, by + box_h - 58, ch)

        c.setFillColor(colors.HexColor("#E85D3F"))
        c.setFont("NotoSansKR", 12)
        c.drawCentredString(bx + box_w / 2, by + box_h - 96, f"{h.get('reading','')} ({h.get('strokes','')}획)")

        draw_wrapped(c, f"팁: {h.get('tip','')}", bx + 12, by + box_h - 116, "NotoSansKR", 9.5, box_w - 24, leading=13)
        draw_wrapped(c, f"단어: {h.get('words','')}", bx + 12, by + box_h - 148, "NotoSansKR", 9.5, box_w - 24, leading=13, color=colors.HexColor("#16A34A"))

    # Practice squares at bottom of half-page
    grid_top = top_y - box_h - 14
    c.setFillColor(colors.HexColor("#5B5248"))
    c.setFont("NotoSansKR", 9.5)
    c.drawString(px + 14, grid_top, "따라 쓰기 연습 칸")
    sq = min(40, (pw - 28 - 9 * 8) / 10)
    sq_gap = (pw - 28 - 10 * sq) / 9
    for r in range(2):
        ch = str(hanja_list[r].get("char") or "") if r < len(hanja_list) else ""
        for col in range(10):
            sx = px + 14 + col * (sq + sq_gap)
            sy = grid_top - 10 - (r + 1) * sq - r * 8
            c.setFillColor(colors.white)
            c.setStrokeColor(colors.HexColor("#C2B59B"))
            c.setDash(3, 3)
            c.rect(sx, sy, sq, sq, fill=1, stroke=1)
            c.setDash()
            if col < 2 and ch:
                c.setFillColor(colors.Color(0.13, 0.12, 0.1, alpha=0.18))
                c.setFont("NotoSerifKR", 24)
                c.drawCentredString(sx + sq / 2, sy + 9, ch)


def draw_news_card(c, ep, n, px, py, pw, ph, is_first_card=False):
    c.setFillColor(colors.HexColor("#FFFDF8"))
    c.setStrokeColor(colors.HexColor("#221E1A"))
    c.setLineWidth(1.6)
    c.roundRect(px, py, pw, ph, 10, fill=1, stroke=1)

    top_y = py + ph - 10
    c.setFillColor(colors.HexColor("#1E293B"))
    c.roundRect(px + 10, top_y - 26, 96, 26, 5, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("NotoSansKR", 7.2)
    c.drawCentredString(px + 58, top_y - 10, f"THE KID NEWS 제{ep.get('day')}호")
    c.setFillColor(colors.HexColor("#FACC15"))
    c.setFont("NotoSansKR", 8.5)
    c.drawCentredString(px + 58, top_y - 21, str(n.get("category") or "어린이 뉴스"))

    if is_first_card:
        c.setFillColor(colors.HexColor("#1E293B"))
        c.setFont("JuaKR" if HAS_JUA else "NotoSansKR", 12)
        c.drawRightString(px + pw - 12, top_y - 17, f"THE KID NEWS 제{ep.get('day')}호 | {ep.get('date')}")
    else:
        c.setFillColor(colors.HexColor("#5B5248"))
        c.setFont("NotoSansKR", 8)
        c.drawRightString(px + pw - 10, top_y - 10, str(ep.get("date") or ""))

    # Headline + subtitle
    head_y = top_y - 38
    c.setFillColor(colors.HexColor("#B45309"))
    c.setFont("NotoSansKR", 9.5)
    c.drawString(px + 14, head_y, str(n.get("subtitle") or ""))
    c.setFillColor(colors.HexColor("#1E293B"))
    c.setFont("NotoSansKR", 15.5)
    title_lines = wrap_text(c, str(n.get("title") or ""), "NotoSansKR", 15.5, pw - 28)[:2]
    ty = head_y - 19
    for ln in title_lines:
        c.drawString(px + 14, ty, ln)
        ty -= 19

    c.setStrokeColor(colors.HexColor("#E5D4B3"))
    c.setLineWidth(1)
    c.line(px + 14, ty + 7, px + pw - 14, ty + 7)

    # Bottom question box
    q_txt = f"생각 톡톡!  {n.get('question') or ''}"
    q_fs = 10.5
    while q_fs > 8.0 and c.stringWidth(q_txt, "NotoSansKR", q_fs) > pw - 36:
        q_fs -= 0.4
    q_h = 28
    c.setFillColor(colors.HexColor("#FEF3C7"))
    c.setStrokeColor(colors.HexColor("#D97706"))
    c.setLineWidth(1)
    c.roundRect(px + 12, py + 10, pw - 24, q_h, 6, fill=1, stroke=1)
    c.setFillColor(colors.HexColor("#78350F"))
    c.setFont("NotoSansKR", q_fs)
    c.drawCentredString(px + pw / 2, py + 10 + (q_h - q_fs) / 2 + 1.5, q_txt)

    # Keywords bar above question
    kws = n.get("keywords") or []
    kw_h = 25 if kws else 0
    if kws:
        kw_y = py + 10 + q_h + 7
        c.setFillColor(colors.HexColor("#FFF9EC"))
        c.setStrokeColor(colors.HexColor("#E5D4B3"))
        c.roundRect(px + 12, kw_y, pw - 24, kw_h, 6, fill=1, stroke=1)
        kw_str = "핵심 단어  |  " + "  ·  ".join(str(k) for k in kws)
        kw_fs = 9.5
        while kw_fs > 6.2 and c.stringWidth(kw_str, "NotoSansKR", kw_fs) > pw - 40:
            kw_fs -= 0.3
        c.setFillColor(colors.HexColor("#9A3412"))
        c.setFont("NotoSansKR", kw_fs)
        c.drawString(px + 20, kw_y + (kw_h - kw_fs) / 2 + 1.5, kw_str)

    # Body + optional illustration (proportional sizing + larger kid-friendly font)
    body_top = ty - 4
    body_bot = py + 10 + q_h + (kw_h + 14 if kws else 8)
    avail_h = max(80, body_top - body_bot)
    img_name = os.path.basename(str(n.get("image") or "").replace("api/img/", ""))
    img_path = os.path.join(IMG_DIR, img_name) if img_name else ""
    has_img = bool(img_path and os.path.isfile(img_path))
    img_h = min(avail_h - 4, 210) if has_img else 0
    img_w = img_h if has_img else 0
    text_w = pw - 28 - (img_w + 14 if has_img else 0)

    if has_img:
        img_y = body_bot + (avail_h - img_h) / 2
        c.setFillColor(colors.white)
        c.setStrokeColor(colors.HexColor("#221E1A"))
        c.roundRect(px + pw - 14 - img_w, img_y, img_w, img_h, 8, fill=1, stroke=1)
        c.drawImage(ImageReader(img_path), px + pw - 12 - img_w, img_y + 2, width=img_w - 4, height=img_h - 4, preserveAspectRatio=True, anchor="c")

    body_txt = str(n.get("body") or "")
    body_fs = 11.5
    body_lead = 18.2
    while body_fs > 9.5:
        lines = wrap_text(c, body_txt, "NotoSansKR", body_fs, text_w)
        if len(lines) * body_lead <= avail_h - 4:
            break
        body_fs -= 0.4
        body_lead = body_fs * 1.56
    draw_wrapped(c, body_txt, px + 14, body_top - 6, "NotoSansKR", body_fs, text_w, leading=body_lead)


def draw_copywriting_half(c, ep, px, py, pw, ph):
    cw = ep.get("copywriting") or {}
    items = cw.get("items") or []
    c.setFillColor(colors.HexColor("#FFFDF8"))
    c.setStrokeColor(colors.HexColor("#221E1A"))
    c.setLineWidth(1.6)
    c.roundRect(px, py, pw, ph, 10, fill=1, stroke=1)

    c.setFillColor(colors.HexColor("#1E293B"))
    c.setFont("NotoSerifKR", 16)
    c.drawCentredString(px + pw / 2, py + ph - 26, str(cw.get("title") or "오늘의 필사 문장"))
    c.setFillColor(colors.HexColor("#EADBC8"))
    c.roundRect(px + 90, py + ph - 48, pw - 180, 16, 8, fill=1, stroke=0)
    c.setFillColor(colors.HexColor("#5B5248"))
    c.setFont("NotoSerifKR", 9.5)
    c.drawCentredString(px + pw / 2, py + ph - 43, str(cw.get("subtitle") or "따뜻한 마음을 담아 천천히 따라 써 보세요"))

    row_top = py + ph - 66
    n_items = max(1, min(3, len(items)))
    cols, rows_n = 10, 4

    if n_items == 1:
        it = items[0]
        txt = str(it.get("text") or "")
        # Top quote banner across full width
        q_box_h = 42
        q_box_y = row_top - q_box_h + 6
        c.setFillColor(colors.HexColor("#FFF9EC"))
        c.setStrokeColor(colors.HexColor("#E5D4B3"))
        c.setLineWidth(1)
        c.roundRect(px + 20, q_box_y, pw - 40, q_box_h, 8, fill=1, stroke=1)
        c.setFillColor(colors.HexColor("#9A3412"))
        c.setFont("NotoSansKR", 9.5)
        c.drawString(px + 32, q_box_y + q_box_h - 14, str(it.get("label") or "오늘의 문장"))
        c.setFillColor(colors.HexColor("#1E293B"))
        c.setFont("NotoSerifKR", 12.5)
        c.drawString(px + 32, q_box_y + 9, txt)

        # Split remaining space into: (1) Trace guide grid + (2) Blank self-writing grid
        chars = list(txt)
        need_rows = max(2, min(4, (len(chars) + cols - 1) // cols))
        avail_h = q_box_y - (py + 12)
        # 2 sections with labels (14pt each) + gap (10pt)
        cell = min(35, (pw - 56) / cols, (avail_h - 38) / (need_rows * 2))
        grid_x = px + (pw - cell * cols) / 2

        # 1) Trace guide grid
        t_label_y = q_box_y - 14
        c.setFillColor(colors.HexColor("#5B5248"))
        c.setFont("NotoSansKR", 9.0)
        c.drawString(grid_x, t_label_y, "1. 흐린 글자 따라 쓰기")
        t_top = t_label_y - 5
        for r in range(need_rows):
            for col in range(cols):
                cx = grid_x + col * cell
                cy = t_top - (r + 1) * cell
                c.setFillColor(colors.white)
                c.setStrokeColor(colors.HexColor("#D6CFC2"))
                c.setLineWidth(0.8)
                c.rect(cx, cy, cell, cell, fill=1, stroke=1)
                ch_i = r * cols + col
                if ch_i < len(chars) and chars[ch_i] != " ":
                    c.setFillColor(colors.Color(0.25, 0.22, 0.18, alpha=0.22))
                    c.setFont("NotoSerifKR", cell * 0.54)
                    c.drawCentredString(cx + cell / 2, cy + cell * 0.26, chars[ch_i])

        # 2) Blank self-writing grid
        b_label_y = t_top - need_rows * cell - 15
        c.setFillColor(colors.HexColor("#9A3412"))
        c.setFont("NotoSansKR", 9.0)
        c.drawString(grid_x, b_label_y, "2. 빈 칸에 혼자 써 보기")
        b_top = b_label_y - 5
        for r in range(need_rows):
            for col in range(cols):
                cx = grid_x + col * cell
                cy = b_top - (r + 1) * cell
                c.setFillColor(colors.white)
                c.setStrokeColor(colors.HexColor("#C2B59B"))
                c.setLineWidth(0.8)
                c.rect(cx, cy, cell, cell, fill=1, stroke=1)
    else:
        row_h = (ph - 84) / n_items
        left_w = 195
        grid_x = px + 16 + left_w + 14
        cell = min(28, (pw - 32 - left_w - 14) / cols, (row_h - 14) / rows_n)

        for idx, it in enumerate(items[:3]):
            ry = row_top - idx * row_h
            c.setFillColor(colors.HexColor("#1E293B"))
            c.setFont("NotoSansKR", 10.5)
            c.drawString(px + 16, ry - 4, str(it.get("label") or f"문장 {idx+1}"))
            txt = str(it.get("text") or "")
            draw_wrapped(c, txt, px + 16, ry - 22, "NotoSansKR", 9.8, left_w, leading=14.5, color=colors.HexColor("#374151"))

            # 10x4 원고지 grid with faint gray guide text
            chars = list(txt)
            for r in range(rows_n):
                for col in range(cols):
                    cx = grid_x + col * cell
                    cy = ry + 6 - (r + 1) * cell
                    c.setFillColor(colors.white)
                    c.setStrokeColor(colors.HexColor("#D6CFC2"))
                    c.setLineWidth(0.7)
                    c.rect(cx, cy, cell, cell, fill=1, stroke=1)
                    ch_i = r * cols + col
                    if ch_i < len(chars) and chars[ch_i] != " ":
                        c.setFillColor(colors.Color(0.25, 0.22, 0.18, alpha=0.22))
                        c.setFont("NotoSerifKR", cell * 0.54)
                        c.drawCentredString(cx + cell / 2, cy + cell * 0.26, chars[ch_i])


def draw_history_article_half(c, ep, d, px, py, pw, ph):
    c.setFillColor(colors.HexColor("#FFFDF8"))
    c.setStrokeColor(colors.HexColor("#221E1A"))
    c.setLineWidth(1.6)
    c.roundRect(px, py, pw, ph, 10, fill=1, stroke=1)

    top_y = py + ph - 10
    c.setFillColor(colors.HexColor("#1E293B"))
    c.roundRect(px + 10, top_y - 26, 96, 26, 5, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("NotoSansKR", 7.2)
    c.drawCentredString(px + 58, top_y - 10, f"THE KID NEWS 제{ep.get('day')}호")
    c.setFillColor(colors.HexColor("#FACC15"))
    c.setFont("NotoSansKR", 8.5)
    c.drawCentredString(px + 58, top_y - 21, "한국사 인물")

    c.setFillColor(colors.HexColor("#5B5248"))
    c.setFont("NotoSansKR", 8)
    c.drawRightString(px + pw - 10, top_y - 10, str(ep.get("date") or ""))

    title = str(d.get("title") or "-")
    sub = str(d.get("subtitle") or "")
    title_cx = px + pw / 2 + 24
    c.setFillColor(colors.HexColor("#B45309"))
    c.setFont("NotoSansKR", 8)
    c.drawCentredString(title_cx, top_y - 9, sub)
    c.setFillColor(colors.HexColor("#7F1D1D"))
    c.setFont("NotoSansKR", 13.5)
    c.drawCentredString(title_cx, top_y - 24, title)

    # Era / core summary bar
    era_txt = str(d.get("era") or d.get("meaning") or "")
    m_y = top_y - 32
    m_lines = wrap_text(c, era_txt, "NotoSansKR", 8.5, pw - 32)[:2]
    m_h = max(20, len(m_lines) * 11 + 7)
    c.setFillColor(colors.HexColor("#FFF3D6"))
    c.setStrokeColor(colors.HexColor("#F59E0B"))
    c.setLineWidth(1)
    c.roundRect(px + 10, m_y - m_h, pw - 20, m_h, 6, fill=1, stroke=1)
    draw_wrapped(c, "\n".join(m_lines), px + 16, m_y - 12, "NotoSansKR", 8.5, pw - 32, leading=11)

    # Bottom summary (centered)
    sum_text = f"오늘의 한 줄 정리!  {d.get('summary') or ''}"
    sum_fs = 10.0
    while sum_fs > 7.5 and c.stringWidth(sum_text, "NotoSansKR", sum_fs) > pw - 36:
        sum_fs -= 0.4
    sum_h = 24
    c.setFillColor(colors.HexColor("#FEF3C7"))
    c.setStrokeColor(colors.HexColor("#D97706"))
    c.setLineWidth(1)
    c.roundRect(px + 10, py + 8, pw - 20, sum_h, 6, fill=1, stroke=1)
    c.setFillColor(colors.HexColor("#78350F"))
    c.setFont("NotoSansKR", sum_fs)
    c.drawCentredString(px + pw / 2, py + 8 + (sum_h - sum_fs) / 2 + 1.5, sum_text)

    body_top = m_y - m_h - 10
    body_bot = py + 8 + sum_h + 10

    # Left: representative portrait/illustration + point box
    img_w = 168
    img_h = 168
    img_x = px + 14
    img_name = os.path.basename(str(d.get("image") or "").replace("api/img/", ""))
    img_path = os.path.join(IMG_DIR, img_name) if img_name else ""
    c.setFillColor(colors.white)
    c.setStrokeColor(colors.HexColor("#221E1A"))
    c.setLineWidth(1.2)
    c.roundRect(img_x, body_top - img_h, img_w, img_h, 8, fill=1, stroke=1)
    if img_path and os.path.isfile(img_path):
        c.drawImage(ImageReader(img_path), img_x + 3, body_top - img_h + 3, width=img_w - 6, height=img_h - 6, preserveAspectRatio=True, anchor="c")

    if d.get("point"):
        pt_top = body_top - img_h - 8
        pt_h = max(38, pt_top - body_bot)
        c.setFillColor(colors.HexColor("#FFF9EC"))
        c.setStrokeColor(colors.HexColor("#E5D4B3"))
        c.roundRect(img_x, pt_top - pt_h, img_w, pt_h, 6, fill=1, stroke=1)
        c.setFillColor(colors.HexColor("#9A3412"))
        c.setFont("NotoSansKR", 9.2)
        c.drawString(img_x + 8, pt_top - 13, "꼭 기억할 포인트")
        draw_wrapped(c, str(d["point"]), img_x + 8, pt_top - 27, "NotoSansKR", 9.0, img_w - 16, leading=12.5)

    # Right: child-friendly story + key achievements box
    rx = img_x + img_w + 14
    rw = pw - 28 - img_w - 14
    cur_y = draw_wrapped(c, str(d.get("story") or ""), rx, body_top - 4, "NotoSansKR", 10.5, rw, leading=15.8)
    cur_y -= 8

    achs = d.get("achievements") or d.get("breakdown") or []
    if achs and cur_y - 30 > body_bot:
        box_h = max(48, cur_y - body_bot)
        c.setFillColor(colors.HexColor("#FFF9EC"))
        c.setStrokeColor(colors.HexColor("#E5D4B3"))
        c.roundRect(rx, cur_y - box_h, rw, box_h, 6, fill=1, stroke=1)
        c.setFillColor(colors.HexColor("#9A3412"))
        c.setFont("NotoSansKR", 10.0)
        c.drawString(rx + 10, cur_y - 16, "대표 업적과 주요 내용")
        ay = cur_y - 33
        for it in achs:
            if ay < cur_y - box_h + 8:
                break
            ay = draw_wrapped(c, f"• {it}", rx + 10, ay, "NotoSansKR", 9.8, rw - 20, leading=14.5)
            ay -= 2


def start_page_bg(c):
    c.setFillColor(colors.HexColor("#FFF9F0"))
    c.rect(0, 0, W, H, fill=1, stroke=0)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--no", "--day", dest="day", type=int, required=True, help="호수 (예: 3)")
    ap.add_argument("--out", default="")
    args = ap.parse_args()

    with open(EP_FILE, "r", encoding="utf-8") as f:
        eps = json.load(f)
    ep = next((e for e in eps if e.get("day") == args.day), None)
    if not ep:
        raise SystemExit(f"Day {args.day} not found")

    out_path = args.out or os.path.join(
        REPO_DIR, "uploads", "pdfs", f"THE-KID-NEWS_No-{int(ep['day']):02d}_{ep['date']}.pdf"
    )
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    c = canvas.Canvas(out_path, pagesize=A4)
    c.setTitle(f"THE KID NEWS No-{int(ep['day']):02d} ({ep['date']})")
    c.setAuthor("THE KID NEWS")
    c.setSubject("매일 아침 아이와 함께 읽는 어린이 신문")

    margin = 28
    gap = 12
    pw = W - 2 * margin
    ph = (H - 2 * margin - gap) / 2
    top_py = margin + ph + gap
    bot_py = margin

    if isinstance(ep.get("news"), list) or ep.get("vocab") or ep.get("copywriting"):
        # New 3-page layout (Day 3+):
        # Page 1: 어린이 뉴스 (1~2건)
        start_page_bg(c)
        news_list = ep.get("news") or []
        if len(news_list) <= 1:
            draw_news_card(c, ep, news_list[0] if news_list else {}, margin, margin, pw, H - 2 * margin, is_first_card=True)
        else:
            draw_news_card(c, ep, news_list[0], margin, top_py, pw, ph, is_first_card=True)
            draw_news_card(c, ep, news_list[1], margin, bot_py, pw, ph)
        c.showPage()

        # Page 2: 어휘 (로테이션 1개) + 한국사 인물
        start_page_bg(c)
        draw_poster_half(c, ep, str(ep.get("vocabType") or "오늘의 어휘"), ep.get("vocab") or {}, ep.get("image") or "", margin, top_py, pw, ph)
        hist = ep.get("history") or {}
        if hist.get("style") == "article" or not hist.get("panels"):
            draw_history_article_half(c, ep, hist, margin, bot_py, pw, ph)
        else:
            draw_poster_half(c, ep, "한국사 인물", hist, "", margin, bot_py, pw, ph)
        c.showPage()

        # Page 3: 필사 + 8급 한자
        start_page_bg(c)
        draw_copywriting_half(c, ep, margin, top_py, pw, ph)
        draw_hanja_half(c, ep, margin, bot_py, pw, ph)
        c.showPage()
    else:
        # Legacy 3-page layout (Day 1~2)
        start_page_bg(c)
        draw_poster_half(c, ep, "사자성어", ep.get("sajaseongeo") or {}, ep.get("image") or "", margin, top_py, pw, ph, is_first_card=True)
        draw_poster_half(c, ep, "속담", ep.get("proverb") or {}, "", margin, bot_py, pw, ph)
        c.showPage()

        start_page_bg(c)
        draw_poster_half(c, ep, "관용어", ep.get("idiom") or {}, "", margin, top_py, pw, ph)
        draw_poster_half(c, ep, "경제·사회", ep.get("economy") or {}, "", margin, bot_py, pw, ph)
        c.showPage()

        start_page_bg(c)
        draw_poster_half(c, ep, "한국사 인물", ep.get("history") or {}, "", margin, top_py, pw, ph)
        draw_hanja_half(c, ep, margin, bot_py, pw, ph)
        c.showPage()

    c.save()
    print(out_path)


if __name__ == "__main__":
    main()
