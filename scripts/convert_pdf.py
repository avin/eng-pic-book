"""Convert the source picture dictionary PDF into page images and hotspot data."""

from __future__ import annotations

import json
import math
import re
import unicodedata
from collections import Counter
from pathlib import Path

import fitz
from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parent / "original.pdf"
PUBLIC = ROOT / "public"
PAGES_DIR = PUBLIC / "pages"
DATA_DIR = ROOT / "src" / "data"
SCALE = 2.5

IPA_MAP = {
    "\"": "ˌ", "'": "ˈ", "@": "ə", "D": "ð", "I": "ɪ", "O": "ɔ",
    "S": "ʃ", "T": "θ", "U": "ʊ", "Z": "ʒ", "{": "æ", "³": "dʒ",
    "¶": "tʃ", "¸": "ɑː", "Á": "ɒ", "Æ": "ɜ", "Î": "ŋ", "Ö": "iː",
    "ö": "ʌ", "ü": "uː", "þ": "ɔː", ":": "ː", "»": " ",
}
ENGLISH_FONTS = ("OfficinaSerifITC-Bold", "OfficinaSerifITC-Book")
ITALIC_FONTS = ("OfficinaSerifITC-BookIta",)


def clean_text(text: str) -> str:
    text = re.sub(r"([\ufb01\ufb02])\s+(?=[a-z])", r"\1", text)
    text = text.replace("\ufb01", "fi").replace("\ufb02", "fl")
    text = text.replace("сlock", "clock")
    text = text.replace("пневматичес кая", "пневматическая")
    text = re.sub(r"\s*-\s*\n\s*", "", text)
    return re.sub(r"\s+", " ", text).strip()


def decode_ipa(raw: str) -> str:
    raw = raw.strip().strip("[]")
    out = "".join(IPA_MAP.get(char, char) for char in raw)
    return re.sub(r"\s+", " ", out).strip()


def stressed_cyrillic(spans: list[dict]) -> str:
    result = ""
    for span in spans:
        value = span["text"]
        if span["font"] == "NewtonPhonetic" and value.strip() == "2":
            if result:
                result += "\u0301"
        elif span["font"] in ITALIC_FONTS:
            result += value
    return re.sub(r"\s+", " ", result).strip()


def join_spans(spans: list[dict]) -> str:
    parts = []
    previous_line = None
    previous_span = None
    for span in spans:
        line_id = span.get("_line_id")
        value = span["text"]
        if parts and line_id != previous_line and not parts[-1].endswith(("-", "\u00ad")):
            parts.append(" ")
        elif parts and previous_span and line_id == previous_line:
            gap = span["bbox"][0] - previous_span["bbox"][2]
            if gap > 1.2 and not parts[-1].endswith((" ", "-", "\u00ad")):
                parts.append(" ")
        parts.append(value)
        previous_line = line_id
        previous_span = span
    return clean_text("".join(parts))


def rect_for(spans: list[dict], pad: float = 0.6) -> fitz.Rect | None:
    if not spans:
        return None
    rect = fitz.Rect(spans[0]["bbox"])
    for span in spans[1:]:
        rect |= fitz.Rect(span["bbox"])
    rect.x0 = max(0, rect.x0 - pad)
    rect.y0 = max(0, rect.y0 - pad)
    rect.x1 += pad
    rect.y1 += pad
    return rect


def slug(value: str) -> str:
    value = unicodedata.normalize("NFKD", value.lower())
    value = "".join(char for char in value if not unicodedata.combining(char))
    value = re.sub(r"[^a-z0-9]+", "-", value).strip("-")
    return value or "word"


def get_entries(page: fitz.Page, number: int) -> tuple[list[dict], list[fitz.Rect], list[str]]:
    blocks = page.get_text("dict")["blocks"]
    entries = []
    redact_rects: list[fitz.Rect] = []
    notes = []
    cyrillic_re = re.compile(r"[А-Яа-яЁё]")
    latin_re = re.compile(r"[A-Za-zÀ-ÿﬁﬂ]")

    def emit(en: list[dict], ipa: list[dict], pron: list[dict], ru: list[dict], angle: int | None):
        english = join_spans(en)
        raw_ipa = "".join(span["text"] for span in ipa)
        if not english or (not raw_ipa and english.lower() != "volley"):
            return
        russian = join_spans(ru)
        pron_text = (stressed_cyrillic(pron) or None)
        if pron_text:
            pron_text = pron_text.replace("a", "а")
        if not russian:
            notes.append(f"p{number}: translation not found for {english!r}")
        if not pron_text:
            notes.append(f"p{number}: Cyrillic pronunciation not found for {english!r}")

        # gloves on p65 is the sole entry whose Russian prompt is printed between
        # its English headword and phonetics; place the prompt in the last hidden row.
        moved_prompt = number == 65 and english.lower() == "gloves"
        answer_spans = [*en, *ipa] if moved_prompt else [*en, *ipa, *pron]
        bounds = rect_for(answer_spans)
        prompt_bounds = rect_for(pron if moved_prompt else ru)
        if not bounds or not prompt_bounds:
            notes.append(f"p{number}: missing hotspot geometry for {english!r}")
            return
        row_groups: dict[int, list[dict]] = {}
        for span in answer_spans:
            row_groups.setdefault(round(span["bbox"][1] * 2), []).append(span)
        for row in row_groups.values():
            row_rect = rect_for(row, 0.55)
            if row_rect:
                redact_rects.append(row_rect)
        prompt_rows: dict[int, list[dict]] = {}
        for span in ru:
            prompt_rows.setdefault(round(span["bbox"][1] * 2), []).append(span)
        for row in prompt_rows.values():
            row_rect = rect_for(row, 0.55)
            if row_rect:
                redact_rects.append(row_rect)
        entry_number = len(entries) + 1
        word_id = f"p{number:03d}-{entry_number:02d}-{slug(english)}"
        entries.append({
            "id": word_id,
            "english": english,
            "russian": russian,
            "pronunciationRu": pron_text,
            "ipa": decode_ipa(raw_ipa) if raw_ipa else "ˈvɒl.i",
            "rect": bounds & page.rect,
            "promptRect": prompt_bounds & page.rect,
            "rotation": angle,
        })

    for block in blocks:
        if "lines" not in block:
            continue
        en: list[dict] = []
        ipa: list[dict] = []
        pron: list[dict] = []
        ru: list[dict] = []
        ipa_open = False
        angle = None
        for line in block["lines"]:
            direction = line.get("dir", (1, 0))
            line_angle = round(math.degrees(math.atan2(direction[1], direction[0])))
            for source_span in line["spans"]:
                span = dict(source_span)
                span["_line_angle"] = line_angle
                span["_line_id"] = (round(line["bbox"][0], 2), round(line["bbox"][1], 2), line_angle)
                text = span["text"]
                font = span["font"]
                if ipa_open:
                    ipa.append(span)
                    if "]" in text:
                        ipa_open = False
                    continue
                if "[" in text:
                    if ipa:
                        emit(en, ipa, pron, ru, angle)
                        en, ipa, pron, ru = [], [], [], []
                    ipa_open = True
                    ipa.append(span)
                    angle = line_angle if abs(line_angle) == 90 else None
                    if "]" in text:
                        ipa_open = False
                    continue
                # First entry on a new line in a multi-entry block begins after its predecessor's IPA.
                is_source_english = (font in ENGLISH_FONTS or font == "Newton-Regular") and \
                    bool(latin_re.search(text)) and not cyrillic_re.search(text)
                if font == "MyriadPro-Bold" and re.search(r"[À-ÿ]", text) and not cyrillic_re.search(text):
                    is_source_english = True
                if "сlock" in text:
                    is_source_english = True
                if is_source_english:
                    if ipa or join_spans(en).lower() == "volley":
                        emit(en, ipa, pron, ru, angle)
                        en, ipa, pron, ru = [], [], [], []
                        angle = None
                    en.append(span)
                elif text.strip() in ("'", "’") and en:
                    en.append(span)
                elif font in ITALIC_FONTS or (font == "NewtonPhonetic" and text == "2"):
                    pron.append(span)
                elif font == "OfficinaSerifITC-Book" and cyrillic_re.search(text):
                    ru.append(span)
        emit(en, ipa, pron, ru, angle)

    # Deduplicate accidental second matches while preserving page reading order.
    unique = []
    seen = set()
    for item in entries:
        key = (item["english"].lower(), tuple(round(v, 1) for v in item["rect"]))
        if key not in seen:
            seen.add(key)
            unique.append(item)
    return unique, redact_rects, notes


def get_headings(page: fitz.Page) -> list[tuple[float, float, str]]:
    """Horizontal Russian topic headings as (y, x, text).

    The section name running vertically down the coloured sidebar (e.g. «ДОМ») is not a
    heading of the page itself, so only left-to-right lines count.
    """
    headings = []
    for block in page.get_text("dict")["blocks"]:
        for line in block.get("lines", []):
            if line["dir"] != (1.0, 0.0):
                continue
            for span in line["spans"]:
                if span["font"] in ("MyriadPro-BoldCond", "MyriadPro-Bold"):
                    text = clean_text(span["text"]).strip("• ")
                    if re.search(r"[А-ЯЁ]{2,}", text):
                        headings.append((span["bbox"][1], span["bbox"][0], text))
    return sorted(headings)


# Pages that continue the main topic rather than a small boxed subtopic just before them:
# geometry alone cannot tell the two apart.
TITLE_OVERRIDES = {
    21: "ИНСТРУМЕНТЫ",  # after the «СВЁРЛА ДЛЯ ДРЕЛИ» box on page 20
    146: "ПОЕЗД",  # after the «ТИПЫ ПОЕЗДОВ» strip on page 145
}


def get_title(page: fitz.Page, carried: str) -> tuple[str, str]:
    """Return the page title and the topic that carries over to the next page.

    `carried` is the topic in effect at the end of the previous page: a page that does
    not open with its own heading continues it.
    """
    override = TITLE_OVERRIDES.get(page.number + 1)
    if override:
        return override, override
    headings = get_headings(page)
    if not headings:
        text_lines = [line.strip() for line in page.get_text().splitlines() if line.strip()]
        if (len(text_lines) == 2 and re.search(r"[А-Яа-яЁё]", text_lines[0]) and
                re.fullmatch(r"[A-Za-z ]+", text_lines[1])):
            return text_lines[0], text_lines[0]
        return carried, carried
    top = headings[0][0]
    if top < 112:
        # Prominent heading(s) at the top of the page, left to right.
        row = sorted((x, text) for y, x, text in headings if y <= top + 18)
        parts = [text for _, text in row]
    else:
        # The page opens with the previous topic; new topics start further down.
        parts = [carried] if carried else []
        parts += [text for _, _, text in headings]
    title = " · ".join(dict.fromkeys(parts))
    return title, headings[-1][2]


HEADER_BOTTOM = 48.6
SIDEBAR_WIDTH = 54


def content_rect(page: fitz.Page) -> fitz.Rect:
    """Page area without the coloured header and section sidebar.

    The sidebar alternates sides with page parity, but blank pages dropped from the
    book break parity, so its side is read from the full-height fill drawn there.
    """
    rect = page.rect
    for drawing in page.get_drawings():
        bounds = drawing["rect"]
        if drawing.get("fill") is not None and bounds.height > rect.height * .8 and bounds.width < 80:
            if bounds.x0 < rect.x0 + 10:
                return fitz.Rect(rect.x0 + SIDEBAR_WIDTH, HEADER_BOTTOM, rect.x1, rect.y1)
            return fitz.Rect(rect.x0, HEADER_BOTTOM, rect.x1 - SIDEBAR_WIDTH, rect.y1)
    raise ValueError(f"page {page.number + 1}: section sidebar not found")


def main() -> None:
    PAGES_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    doc = fitz.open(SOURCE)
    words = {}
    pages = []
    counts = Counter()
    notes = []
    topic = ""

    for page_index, original in enumerate(doc):
        number = page_index + 1
        title, topic = get_title(original, topic)
        entries, redactions, page_notes = get_entries(original, number)
        notes.extend(page_notes)
        if not entries:
            continue
        page = doc[page_index]
        for rect in redactions:
            page.add_redact_annot(rect, fill=False, cross_out=False)
        if redactions:
            page.apply_redactions(images=0, graphics=0, text=0)
        page_rect = content_rect(original)
        for entry in entries:
            if not page_rect.contains(entry["rect"]) or not page_rect.contains(entry["promptRect"]):
                raise ValueError(f"page {number}: {entry['english']!r} lies outside the cropped area")
        pix = page.get_pixmap(matrix=fitz.Matrix(SCALE, SCALE), clip=page_rect, alpha=False)
        png = PAGES_DIR / f"{number:03d}.png"
        webp = PAGES_DIR / f"{number:03d}.webp"
        pix.save(png)
        # Pages whose captions all run bottom-to-top are turned clockwise so the text reads horizontally.
        turn = all(entry["rotation"] == -90 for entry in entries)
        with Image.open(png) as image:
            if turn:
                image = image.transpose(Image.Transpose.ROTATE_270)
            image.save(webp, "WEBP", quality=88, method=5)
        png.unlink()

        def region(rect: fitz.Rect) -> dict:
            x = (rect.x0 - page_rect.x0) / page_rect.width
            y = (rect.y0 - page_rect.y0) / page_rect.height
            width, height = rect.width / page_rect.width, rect.height / page_rect.height
            if turn:
                x, y, width, height = 1 - y - height, x, height, width
            return {key: round(value, 6) for key, value in
                    (("x", x), ("y", y), ("width", width), ("height", height))}

        labels = []
        for entry in entries:
            rect = entry.pop("rect")
            word_id = entry.pop("id")
            words[word_id] = {key: entry[key] for key in ("english", "russian", "pronunciationRu", "ipa")}
            labels.append({
                "wordId": word_id,
                **region(rect),
                "prompt": region(entry["promptRect"]) if entry["promptRect"] else None,
                **({"rotation": entry["rotation"]} if entry["rotation"] and not turn else {}),
            })
            counts["words"] += 1
            counts["ipaMissing"] += entry["ipa"] is None or entry["ipa"] == ""
            counts["pronunciationMissing"] += not entry["pronunciationRu"]
            counts["translationMissing"] += not entry["russian"]
        pages.append({
            "number": number,
            "title": title,
            "width": pix.height if turn else pix.width,
            "height": pix.width if turn else pix.height,
            "image": f"pages/{number:03d}.webp",
            "labels": labels,
        })

    (DATA_DIR / "words.json").write_text(json.dumps(words, ensure_ascii=False, indent=2), encoding="utf-8")
    (DATA_DIR / "pages.json").write_text(json.dumps(pages, ensure_ascii=False, indent=2), encoding="utf-8")
    report = {"pages": len(pages), **counts, "notes": notes}
    (ROOT / "conversion-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({key: value for key, value in report.items() if key != "notes"}, ensure_ascii=False))
    print("notes:", len(notes))
    for note in notes[:40]:
        print(note)


if __name__ == "__main__":
    main()
