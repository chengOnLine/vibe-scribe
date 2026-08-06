from __future__ import annotations

import re
from datetime import date
from html.parser import HTMLParser
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = ROOT / "docs" / "deliverables"
ASSET_DIR = ROOT / ".tmp" / "product_requirements_docx"
OUTPUT = OUTPUT_DIR / "灵感创伴-Vibe-Scribe-产品需求规格说明书-v1.0.0-rc.6.docx"
ACCEPTANCE_HTML = ROOT / "docs" / "prototypes" / "v1" / "acceptance.html"

FONT_CN = "Microsoft YaHei"
FONT_LATIN = "Calibri"
FONT_PATH = Path("C:/Windows/Fonts/msyh.ttc")
FONT_BOLD_PATH = Path("C:/Windows/Fonts/msyhbd.ttc")

BLUE = "2E74B5"
DARK_BLUE = "1F4D78"
INK = "23302A"
MUTED = "66736C"
LIGHT_BLUE = "E8EEF5"
LIGHT_GRAY = "F2F4F7"
LIGHT_GREEN = "E5F0E8"
GREEN = "244E3D"
AMBER = "FFF2DD"
RED = "9B1C1C"
WHITE = "FFFFFF"
BLACK = "000000"

CONTENT_WIDTH_DXA = 9360
TABLE_INDENT_DXA = 120
CELL_MARGIN_DXA = {"top": 80, "bottom": 80, "start": 120, "end": 120}


class RequirementTableParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.in_tr = False
        self.in_td = False
        self.current_cell: list[str] = []
        self.current_row: list[str] = []
        self.rows: list[list[str]] = []

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.in_tr = True
            self.current_row = []
        elif tag in {"td", "th"} and self.in_tr:
            self.in_td = True
            self.current_cell = []
        elif tag == "br" and self.in_td:
            self.current_cell.append(" ")

    def handle_data(self, data):
        if self.in_td:
            self.current_cell.append(data)

    def handle_endtag(self, tag):
        if tag in {"td", "th"} and self.in_td:
            text = " ".join("".join(self.current_cell).split())
            self.current_row.append(text)
            self.in_td = False
        elif tag == "tr" and self.in_tr:
            if self.current_row:
                self.rows.append(self.current_row)
            self.in_tr = False


def parse_requirements() -> list[tuple[str, str, str, str]]:
    parser = RequirementTableParser()
    parser.feed(ACCEPTANCE_HTML.read_text(encoding="utf-8"))
    expanded: list[tuple[str, str, str, str]] = []
    seen: set[str] = set()
    for row in parser.rows:
        joined = " ".join(row)
        ids = re.findall(r"REQ-[A-Z-]+-\d+", joined)
        if not ids:
            continue
        if len(row) >= 4:
            if row[0].startswith("REQ-"):
                obj, criteria, location = row[1], row[2], row[3]
            else:
                obj, criteria, location = row[0], row[2], row[3]
        else:
            obj, criteria, location = "配置中心", joined, "配置中心"
        for req_id in ids:
            if req_id not in seen:
                expanded.append((req_id, obj, criteria, location))
                seen.add(req_id)
    return sorted(expanded, key=lambda item: item[0])


def set_cell_shading(cell, fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, **kwargs) -> None:
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for margin in ["top", "start", "bottom", "end"]:
        value = kwargs.get(margin, CELL_MARGIN_DXA[margin])
        node = tc_mar.find(qn(f"w:{margin}"))
        if node is None:
            node = OxmlElement(f"w:{margin}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_repeat_table_header(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def prevent_row_split(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    cant_split = OxmlElement("w:cantSplit")
    tr_pr.append(cant_split)


def set_table_geometry(table, widths_dxa: list[int], indent_dxa: int = TABLE_INDENT_DXA) -> None:
    if sum(widths_dxa) != CONTENT_WIDTH_DXA:
        raise ValueError(f"table widths must total {CONTENT_WIDTH_DXA}: {widths_dxa}")
    table.alignment = WD_TABLE_ALIGNMENT.LEFT
    table.autofit = False
    tbl_pr = table._tbl.tblPr
    tbl_w = tbl_pr.find(qn("w:tblW"))
    if tbl_w is None:
        tbl_w = OxmlElement("w:tblW")
        tbl_pr.append(tbl_w)
    tbl_w.set(qn("w:w"), str(CONTENT_WIDTH_DXA))
    tbl_w.set(qn("w:type"), "dxa")
    tbl_ind = tbl_pr.find(qn("w:tblInd"))
    if tbl_ind is None:
        tbl_ind = OxmlElement("w:tblInd")
        tbl_pr.append(tbl_ind)
    tbl_ind.set(qn("w:w"), str(indent_dxa))
    tbl_ind.set(qn("w:type"), "dxa")
    grid = table._tbl.tblGrid
    for child in list(grid):
        grid.remove(child)
    for width in widths_dxa:
        col = OxmlElement("w:gridCol")
        col.set(qn("w:w"), str(width))
        grid.append(col)
    for row in table.rows:
        for idx, cell in enumerate(row.cells):
            tc_pr = cell._tc.get_or_add_tcPr()
            tc_w = tc_pr.find(qn("w:tcW"))
            if tc_w is None:
                tc_w = OxmlElement("w:tcW")
                tc_pr.append(tc_w)
            tc_w.set(qn("w:w"), str(widths_dxa[idx]))
            tc_w.set(qn("w:type"), "dxa")
            set_cell_margins(cell)
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            prevent_row_split(row)


def set_run_font(run, size=None, bold=None, color=None, italic=None) -> None:
    run.font.name = FONT_LATIN
    run._element.get_or_add_rPr().rFonts.set(qn("w:ascii"), FONT_LATIN)
    run._element.get_or_add_rPr().rFonts.set(qn("w:hAnsi"), FONT_LATIN)
    run._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), FONT_CN)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    if color is not None:
        run.font.color.rgb = RGBColor.from_string(color)


def set_paragraph_keep(paragraph, keep_with_next=False, keep_together=False) -> None:
    p_pr = paragraph._p.get_or_add_pPr()
    if keep_with_next:
        p_pr.append(OxmlElement("w:keepNext"))
    if keep_together:
        p_pr.append(OxmlElement("w:keepLines"))


def add_page_field(paragraph) -> None:
    paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    run = paragraph.add_run("第 ")
    set_run_font(run, size=9, color=MUTED)
    fld_char1 = OxmlElement("w:fldChar")
    fld_char1.set(qn("w:fldCharType"), "begin")
    instr_text = OxmlElement("w:instrText")
    instr_text.set(qn("xml:space"), "preserve")
    instr_text.text = " PAGE "
    fld_char2 = OxmlElement("w:fldChar")
    fld_char2.set(qn("w:fldCharType"), "end")
    run._r.extend([fld_char1, instr_text, fld_char2])
    end = paragraph.add_run(" 页")
    set_run_font(end, size=9, color=MUTED)


def add_hyperlink(paragraph, text: str, url: str) -> None:
    part = paragraph.part
    rel_id = part.relate_to(url, "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", is_external=True)
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), rel_id)
    run = OxmlElement("w:r")
    r_pr = OxmlElement("w:rPr")
    color = OxmlElement("w:color")
    color.set(qn("w:val"), BLUE)
    underline = OxmlElement("w:u")
    underline.set(qn("w:val"), "single")
    r_pr.extend([color, underline])
    text_node = OxmlElement("w:t")
    text_node.text = text
    run.extend([r_pr, text_node])
    hyperlink.append(run)
    paragraph._p.append(hyperlink)


def add_numbering_definition(doc: Document, kind: str) -> int:
    numbering = doc.part.numbering_part.element
    abstract_ids = [int(el.get(qn("w:abstractNumId"))) for el in numbering.findall(qn("w:abstractNum"))]
    num_ids = [int(el.get(qn("w:numId"))) for el in numbering.findall(qn("w:num"))]
    abstract_id = max(abstract_ids or [0]) + 1
    num_id = max(num_ids or [0]) + 1

    abstract = OxmlElement("w:abstractNum")
    abstract.set(qn("w:abstractNumId"), str(abstract_id))
    multi = OxmlElement("w:multiLevelType")
    multi.set(qn("w:val"), "singleLevel")
    abstract.append(multi)
    lvl = OxmlElement("w:lvl")
    lvl.set(qn("w:ilvl"), "0")
    start = OxmlElement("w:start")
    start.set(qn("w:val"), "1")
    num_fmt = OxmlElement("w:numFmt")
    num_fmt.set(qn("w:val"), "bullet" if kind == "bullet" else "decimal")
    lvl_text = OxmlElement("w:lvlText")
    lvl_text.set(qn("w:val"), "•" if kind == "bullet" else "%1.")
    lvl_jc = OxmlElement("w:lvlJc")
    lvl_jc.set(qn("w:val"), "left")
    p_pr = OxmlElement("w:pPr")
    tabs = OxmlElement("w:tabs")
    tab = OxmlElement("w:tab")
    tab.set(qn("w:val"), "num")
    tab.set(qn("w:pos"), "540")
    tabs.append(tab)
    ind = OxmlElement("w:ind")
    ind.set(qn("w:left"), "540")
    ind.set(qn("w:hanging"), "270")
    spacing = OxmlElement("w:spacing")
    spacing.set(qn("w:after"), "80")
    spacing.set(qn("w:line"), "300")
    spacing.set(qn("w:lineRule"), "auto")
    p_pr.extend([tabs, ind, spacing])
    lvl.extend([start, num_fmt, lvl_text, lvl_jc, p_pr])
    abstract.append(lvl)
    numbering.append(abstract)

    num = OxmlElement("w:num")
    num.set(qn("w:numId"), str(num_id))
    abs_id = OxmlElement("w:abstractNumId")
    abs_id.set(qn("w:val"), str(abstract_id))
    num.append(abs_id)
    numbering.append(num)
    return num_id


def apply_num(paragraph, num_id: int) -> None:
    p_pr = paragraph._p.get_or_add_pPr()
    num_pr = OxmlElement("w:numPr")
    ilvl = OxmlElement("w:ilvl")
    ilvl.set(qn("w:val"), "0")
    num_id_node = OxmlElement("w:numId")
    num_id_node.set(qn("w:val"), str(num_id))
    num_pr.extend([ilvl, num_id_node])
    p_pr.append(num_pr)


def configure_styles(doc: Document) -> None:
    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = FONT_LATIN
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), FONT_CN)
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = RGBColor.from_string(INK)
    normal.paragraph_format.space_before = Pt(0)
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.25

    settings = [
        ("Title", 28, GREEN, 0, 6),
        ("Subtitle", 13, MUTED, 0, 16),
        ("Heading 1", 16, BLUE, 18, 10),
        ("Heading 2", 13, BLUE, 14, 7),
        ("Heading 3", 12, DARK_BLUE, 10, 5),
    ]
    for name, size, color, before, after in settings:
        style = styles[name]
        style.font.name = FONT_LATIN
        style._element.rPr.rFonts.set(qn("w:eastAsia"), FONT_CN)
        style.font.size = Pt(size)
        style.font.color.rgb = RGBColor.from_string(color)
        style.font.bold = name != "Subtitle"
        style.paragraph_format.space_before = Pt(before)
        style.paragraph_format.space_after = Pt(after)
        style.paragraph_format.keep_with_next = True
        style.paragraph_format.keep_together = True

    for style_name in ["Caption"]:
        style = styles[style_name]
        style.font.name = FONT_LATIN
        style._element.rPr.rFonts.set(qn("w:eastAsia"), FONT_CN)
        style.font.size = Pt(9)
        style.font.color.rgb = RGBColor.from_string(MUTED)
        style.paragraph_format.space_before = Pt(4)
        style.paragraph_format.space_after = Pt(8)
        style.paragraph_format.keep_with_next = True

    if "Requirement ID" not in styles:
        req_style = styles.add_style("Requirement ID", WD_STYLE_TYPE.PARAGRAPH)
    else:
        req_style = styles["Requirement ID"]
    req_style.font.name = "Consolas"
    req_style.font.size = Pt(8)
    req_style.font.color.rgb = RGBColor.from_string(DARK_BLUE)
    req_style.paragraph_format.space_after = Pt(0)


def add_paragraph(doc, text: str = "", *, bold_prefix: str | None = None, style=None, color=None, italic=False):
    p = doc.add_paragraph(style=style)
    if bold_prefix and text.startswith(bold_prefix):
        first = p.add_run(bold_prefix)
        set_run_font(first, bold=True)
        rest = p.add_run(text[len(bold_prefix):])
        set_run_font(rest, color=color, italic=italic)
    else:
        run = p.add_run(text)
        set_run_font(run, color=color, italic=italic)
    return p


def add_bullets(doc, items: list[str], bullet_num_id: int):
    for item in items:
        p = doc.add_paragraph()
        apply_num(p, bullet_num_id)
        r = p.add_run(item)
        set_run_font(r)


def add_steps(doc, items: list[str], decimal_num_id: int):
    for item in items:
        p = doc.add_paragraph()
        apply_num(p, decimal_num_id)
        r = p.add_run(item)
        set_run_font(r)


def add_callout(doc, title: str, body: str, fill=LIGHT_GREEN):
    table = doc.add_table(rows=1, cols=1)
    set_table_geometry(table, [CONTENT_WIDTH_DXA])
    cell = table.cell(0, 0)
    set_cell_shading(cell, fill)
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(title)
    set_run_font(r, bold=True, color=GREEN)
    p2 = cell.add_paragraph()
    p2.paragraph_format.space_after = Pt(0)
    r2 = p2.add_run(body)
    set_run_font(r2, size=10)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)


def add_table(doc, headers: list[str], rows: list[list[str]], widths_dxa: list[int], header_fill=LIGHT_BLUE, font_size=9):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    for idx, header in enumerate(headers):
        cell = table.rows[0].cells[idx]
        set_cell_shading(cell, header_fill)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(header)
        set_run_font(r, size=font_size, bold=True, color=DARK_BLUE)
    set_repeat_table_header(table.rows[0])
    for row_data in rows:
        row = table.add_row()
        for idx, text in enumerate(row_data):
            cell = row.cells[idx]
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if idx == 0 and len(text) < 18 else WD_ALIGN_PARAGRAPH.LEFT
            r = p.add_run(str(text))
            set_run_font(r, size=font_size)
    set_table_geometry(table, widths_dxa)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return table


def add_requirement_tags(doc, ids: list[str]):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(2)
    p.paragraph_format.space_after = Pt(8)
    label = p.add_run("关联需求：")
    set_run_font(label, size=8.5, bold=True, color=MUTED)
    for idx, req_id in enumerate(ids):
        run = p.add_run(req_id + ("  " if idx < len(ids) - 1 else ""))
        set_run_font(run, size=8.5, color=DARK_BLUE)


def draw_flow(title: str, rows: list[list[tuple[str, str]]], output: Path, feedback: str | None = None):
    width = 1800
    lane_height = 190
    top = 120
    height = top + len(rows) * lane_height + (120 if feedback else 40)
    image = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(image)
    title_font = ImageFont.truetype(str(FONT_BOLD_PATH), 44)
    node_title_font = ImageFont.truetype(str(FONT_BOLD_PATH), 27)
    body_font = ImageFont.truetype(str(FONT_PATH), 21)
    small_font = ImageFont.truetype(str(FONT_PATH), 19)
    draw.text((55, 35), title, fill=(36, 78, 61), font=title_font)
    colors = [(229, 240, 232), (232, 238, 245), (255, 242, 221), (235, 238, 235)]
    for row_index, nodes in enumerate(rows):
        y = top + row_index * lane_height
        count = len(nodes)
        gap = 55
        box_width = (width - 110 - gap * (count - 1)) // count
        for index, (node_title, body) in enumerate(nodes):
            x = 55 + index * (box_width + gap)
            box = (x, y, x + box_width, y + 120)
            draw.rounded_rectangle(box, radius=18, fill=colors[row_index % len(colors)], outline=(171, 190, 177), width=3)
            title_box = draw.textbbox((0, 0), node_title, font=node_title_font)
            title_width = title_box[2] - title_box[0]
            draw.text((x + (box_width - title_width) / 2, y + 20), node_title, fill=(35, 48, 42), font=node_title_font)
            body_box = draw.textbbox((0, 0), body, font=body_font)
            body_width = body_box[2] - body_box[0]
            draw.text((x + max(14, (box_width - body_width) / 2), y + 70), body, fill=(96, 110, 102), font=body_font)
            if index < count - 1:
                ax = x + box_width + 10
                ay = y + 60
                draw.line((ax, ay, ax + gap - 20, ay), fill=(85, 107, 94), width=5)
                draw.polygon([(ax + gap - 20, ay), (ax + gap - 36, ay - 10), (ax + gap - 36, ay + 10)], fill=(85, 107, 94))
    if feedback:
        y = top + len(rows) * lane_height - 15
        draw.rounded_rectangle((55, y, width - 55, y + 70), radius=14, fill=(255, 247, 236), outline=(213, 171, 117), width=2)
        draw.text((80, y + 22), feedback, fill=(116, 79, 43), font=small_font)
    image.save(output, quality=95)


def make_diagrams():
    ASSET_DIR.mkdir(parents=True, exist_ok=True)
    draw_flow(
        "产品核心闭环",
        [
            [("捕获", "文字 / 语音 / 链接"), ("研究", "热点与可信证据"), ("创作", "AI 陪伴与草稿")],
            [("交付", "卡片 / 日历 / 发布包"), ("复盘", "数据快照与分析"), ("优化", "确认后更新策略")],
        ],
        ASSET_DIR / "core-loop.png",
        "反馈只影响未来推荐与新草稿；历史草稿、发布内容和复盘数据保持原策略。",
    )
    draw_flow(
        "灵感收件箱状态流",
        [[("待整理", "已保存，未确认用途"), ("已归类", "用途已确认，未建草稿"), ("已转草稿", "已创建草稿并保留引用")]],
        ASSET_DIR / "inbox-state.png",
        "归档与回收站是独立生命周期，不替代上述业务状态。",
    )
    draw_flow(
        "灵感收件箱与草稿模块交互",
        [
            [("原始灵感", "保留原文与附件"), ("用户确认分类", "选题 / 热点 / 素材 / 资料"), ("创建草稿", "复制必要上下文并建立引用")],
            [("草稿断点续作", "自动保存与版本"), ("回看来源", "可返回原始灵感"), ("原灵感保留", "展示目标草稿与状态")],
        ],
        ASSET_DIR / "inbox-draft.png",
        "转草稿不是移动或删除：原始灵感与草稿是两个独立对象，通过稳定 ID 关联。",
    )
    draw_flow(
        "草稿到发布与复盘",
        [
            [("草稿箱", "选题与资料"), ("AI 创作工作台", "采访 / 结构 / 正文"), ("图片处理", "视觉与隐私检查")],
            [("内容日历", "排期与发布登记"), ("平台发布", "用户最终确认"), ("数据复盘", "同步 / 截图 / 手工录入")],
        ],
        ASSET_DIR / "draft-publish-review.png",
        "外部平台或模型失败不得删除草稿、证据、素材或已经完成的结果。",
    )


def add_figure(doc, path: Path, caption: str):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.keep_with_next = True
    run = p.add_run()
    run.add_picture(str(path), width=Inches(6.35))
    cap = doc.add_paragraph(caption, style="Caption")
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER


def set_document_properties(doc: Document):
    props = doc.core_properties
    props.title = "灵感创伴 / Vibe Scribe 产品需求规格说明书"
    props.subject = "热点雷达与 AI 辅助内容创作系统完整产品需求"
    props.author = "Vibe Scribe Product"
    props.keywords = "PRD, SRS, 热点雷达, AI创作, 小红书, 内容运营"
    props.comments = "基于 v1.0.0-rc.6 静态原型与已确认规格生成"


def add_running_header_footer(doc: Document):
    section = doc.sections[0]
    header = section.header
    p = header.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run("灵感创伴 / Vibe Scribe  ·  产品需求规格说明书")
    set_run_font(r, size=8.5, color=MUTED)
    footer = section.footer
    add_page_field(footer.paragraphs[0])


def add_cover(doc: Document):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(24)
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run("PRODUCT REQUIREMENTS SPECIFICATION")
    set_run_font(r, size=9, bold=True, color=BLUE)
    title = doc.add_paragraph(style="Title")
    title.paragraph_format.space_before = Pt(12)
    r = title.add_run("灵感创伴")
    set_run_font(r, size=28, bold=True, color=GREEN)
    subtitle = doc.add_paragraph(style="Subtitle")
    r = subtitle.add_run("Vibe Scribe · 产品需求规格说明书")
    set_run_font(r, size=14, color=MUTED)
    add_callout(
        doc,
        "产品定位",
        "面向个人内容创作者的 AI 内容运营教练：发现值得写的机会，建立可信证据，陪伴用户完成创作，并用真实发布数据优化下一轮推荐。",
    )
    metadata = [
        ["文档版本", "v1.0.0-rc.6"],
        ["状态", "候选基线 / 待最终确认"],
        ["适用范围", "第一版产品、静态原型、开发与验收"],
        ["首发场景", "小红书 · AI 办公 / 职场效率"],
        ["产品名称", "灵感创伴 / Vibe Scribe"],
        ["编制日期", date.today().isoformat()],
    ]
    add_table(doc, ["项目", "内容"], metadata, [2700, 6660], header_fill=LIGHT_GRAY, font_size=9.5)
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(18)
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    r = p.add_run("品牌短句")
    set_run_font(r, size=10, bold=True, color=BLUE)
    p2 = doc.add_paragraph()
    p2.paragraph_format.space_after = Pt(0)
    r2 = p2.add_run("发现值得写的，陪你写成自己的。")
    set_run_font(r2, size=15, bold=True, color=GREEN)
    doc.add_page_break()


def add_contents(doc: Document):
    doc.add_heading("文档目录", level=1)
    items = [
        "1. 产品定义与范围",
        "2. 用户、场景与成功标准",
        "3. 产品原则与核心对象",
        "4. 信息架构与端到端流程",
        "5. 内容工作台模块需求",
        "6. 配置中心模块需求",
        "7. 跨模块状态与业务规则",
        "8. AI、模型、多平台与运行机制",
        "9. 安全、隐私、错误降级与非功能要求",
        "10. 原型、验收与变更规则",
        "附录 A. 101 条需求验收索引",
        "附录 B. 术语表",
    ]
    for text in items:
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(5)
        r = p.add_run(text)
        set_run_font(r, size=10.5)
    add_callout(doc, "阅读建议", "产品评审优先阅读第 1-5 章；技术方案评审重点阅读第 6-9 章；测试与验收直接使用第 10 章和附录 A。", fill=LIGHT_BLUE)
    doc.add_page_break()


def build_document() -> Path:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    make_diagrams()
    requirements = parse_requirements()
    if len(requirements) != 101:
        raise RuntimeError(f"expected 101 requirement IDs, got {len(requirements)}")

    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(1)
    section.right_margin = Inches(1)
    section.bottom_margin = Inches(1)
    section.left_margin = Inches(1)
    section.header_distance = Inches(0.492)
    section.footer_distance = Inches(0.492)
    configure_styles(doc)
    set_document_properties(doc)
    add_running_header_footer(doc)
    bullet_num_id = add_numbering_definition(doc, "bullet")
    decimal_num_id = add_numbering_definition(doc, "decimal")

    add_cover(doc)
    add_contents(doc)

    doc.add_heading("1. 产品定义与范围", level=1)
    doc.add_heading("1.1 产品定义", level=2)
    add_paragraph(doc, "灵感创伴是一套热点雷达与 AI 辅助内容创作系统。它连接机会发现、可信研究、个性化创作、碎片化执行、平台适配和数据学习，帮助缺乏稳定创作能力、时间零碎的个人创作者持续完成高质量内容。")
    add_callout(doc, "核心价值", "系统不是替用户批量生成同质内容，而是把用户的真实经验、确认过的偏好和可信来源带入创作，并把每一步拆成用户能在碎片时间完成的任务。")
    doc.add_heading("1.2 第一版范围", level=2)
    add_bullets(doc, [
        "覆盖今日首页、灵感收件箱、热点雷达、草稿箱、AI 创作工作台、图片处理、内容日历和数据复盘。",
        "覆盖信源、知识证据、素材、策略、记忆、平台账号、模型、运行、安全数据九个配置模块。",
        "完整呈现小红书内容规格、账号授权、扫描、发布包和数据快照流程。",
        "模型协议支持 Anthropic 与 OpenAI-compatible，并按能力类型单独测试和路由。",
        "所有外部获取、模型调用、平台同步与数据清理都提供失败降级和安全边界。",
    ], bullet_num_id)
    doc.add_heading("1.3 明确不做", level=2)
    add_bullets(doc, [
        "第一版不提供自动发布，不替用户执行不可逆的平台操作。",
        "不承诺任意网站一键适配，不绕过登录、验证码、访问控制或平台限制。",
        "不建设专业图层设计器、全能社媒排期平台、团队协作或 SaaS 计费后台。",
        "不把 AI 推测、单次修改或第三方内容静默写入创作者记忆。",
        "不使用单一默认模型覆盖文本、结构化、视觉、图片等所有能力。",
    ], bullet_num_id)

    doc.add_heading("2. 用户、场景与成功标准", level=1)
    doc.add_heading("2.1 核心用户", level=2)
    add_paragraph(doc, "核心用户是有其他本职工作、内容创作时间零碎、缺少稳定选题与写作能力，但愿意提供真实经验并对 AI 结果进行确认的个人创作者。用户可能从小红书起步，未来扩展到头条号、微信公众号等平台。")
    doc.add_heading("2.2 首发场景", level=2)
    add_table(doc, ["维度", "第一版定义"], [
        ["平台", "小红书图文内容"],
        ["赛道", "AI 办公 / 职场效率"],
        ["账号人设", "面向普通职场人的 AI 实测与陪练型创作者"],
        ["主要困难", "不知道写什么、不会稳定创作、时间零碎、缺少可信证据、难以复盘"],
        ["使用方式", "随手捕获、每日推荐、分段创作、手动发布、数据回填"],
    ], [2200, 7160])
    doc.add_heading("2.3 第一个月成功标准", level=2)
    add_bullets(doc, [
        "用户能够持续完成内容，而不是只生成一次。",
        "至少建立一套可切换、可版本化的内容策略。",
        "每篇内容可追溯到灵感、热点、证据、记忆和素材。",
        "用户能够在 5-20 分钟碎片时间中推进草稿。",
        "发布后可以通过同步、截图识别或手工录入完成数据快照和复盘。",
    ], bullet_num_id)

    doc.add_heading("3. 产品原则与核心对象", level=1)
    doc.add_heading("3.1 产品原则", level=2)
    add_table(doc, ["原则", "要求"], [
        ["用户确认优先", "AI 分类、记忆、策略调整、复盘建议和发布动作都必须由用户确认后生效。"],
        ["证据可追溯", "事实、结论、素材、草稿和发布内容保留来源与引用关系。"],
        ["默认可恢复", "优先停用、归档和回收站；永久删除需要影响预览、二次确认和审计。"],
        ["失败不破坏创作", "模型、信源、平台或同步失败不得删除草稿、证据、素材和已完成结果。"],
        ["平台与赛道解耦", "核心对象带 strategy_id 和 channel_id，不写死小红书或 AI 办公。"],
        ["普通语言优先", "先解释影响与下一步，Task ID、Trace ID 和错误码默认折叠。"],
    ], [2300, 7060])
    doc.add_heading("3.2 核心对象", level=2)
    add_table(doc, ["对象", "职责", "关键关系"], [
        ["灵感记录", "保存原始文字、语音、链接、截图和用户上下文", "可归类为热点、选题、素材或资料；可转一个或多个草稿"],
        ["热点机会", "保存生命周期、热度、账号匹配、内容缺口和来源", "可创建草稿，并引用证据"],
        ["草稿", "承载可中断的创作过程、版本和下一步", "引用灵感、热点、策略、知识、素材、记忆和平台"],
        ["内容母题", "保存跨平台的核心观点、结构和证据", "派生小红书、头条号或公众号版本"],
        ["知识条目", "保存结构化事实、结论、冲突和核验状态", "被草稿和发布内容引用"],
        ["素材", "保存文件、来源、授权、隐私状态和使用位置", "可为临时素材或长期复用资产"],
        ["内容策略", "保存赛道、受众、人设、支柱、边界和节奏", "影响新推荐和新草稿，不覆盖历史数据"],
        ["数据快照", "保存某次发布在某个时间点的指标", "供内容、主题和策略三级复盘"],
    ], [1800, 3600, 3960], font_size=8.7)

    doc.add_heading("4. 信息架构与端到端流程", level=1)
    doc.add_heading("4.1 一级信息架构", level=2)
    add_bullets(doc, [
        "内容工作台：今日、灵感收件箱、热点雷达、草稿箱、内容日历、数据复盘。",
        "创作交付：AI 创作工作台、图片处理页、发布包与数据录入。",
        "内容资产：信源、知识与证据、素材。",
        "创作身份：内容策略、创作者记忆、平台与账号。",
        "系统运行：模型设置、运行中心、安全与数据。",
    ], bullet_num_id)
    add_figure(doc, ASSET_DIR / "core-loop.png", "图 1  产品核心闭环")
    doc.add_heading("4.2 端到端主流程", level=2)
    add_steps(doc, [
        "用户通过快速记录、语音、链接、截图、文件或信源采集输入信息。",
        "灵感收件箱保存原始记录；AI 仅提出候选分类，用户确认其用途。",
        "热点候选进入雷达进行来源、生命周期、账号匹配和内容缺口核验。",
        "用户创建草稿；系统带入必要的灵感、热点、证据、策略和平台上下文。",
        "AI 通过采访、结构、正文和局部改写陪伴创作；任何步骤可中断并保存。",
        "用户处理封面图、正文图片、真实截图、隐私打码和平台规格，形成发布包。",
        "用户在日历中排期并手动发布，再登记发布链接和时间。",
        "系统同步、识别截图或接收手工数据，形成快照并生成可解释复盘建议。",
        "用户确认建议后，系统才调整未来推荐、内容结构或策略版本。",
    ], decimal_num_id)

    doc.add_heading("5. 内容工作台模块需求", level=1)
    doc.add_heading("5.1 今日首页", level=2)
    add_paragraph(doc, "今日首页是低决策成本入口。首屏只突出一个最值得创作的选题，并给出值得创作指数、生命周期、时间窗口、账号匹配、来源摘要和推荐解释。")
    add_bullets(doc, [
        "提供唯一主操作“带我创作”，进入 AI 创作工作台。",
        "提供“换一个”和“查看全部候选”；切换同步刷新整组推荐数据，不删除原候选或已有草稿。",
        "允许按 5、15、30 分钟选择碎片任务，并同步展示预计成果。",
        "显示上次草稿停留阶段、下一步和预计剩余时间。",
        "顶部始终显示当前策略和平台上下文。",
    ], bullet_num_id)
    doc.add_heading("5.1.1 候选来源与切换规则", level=3)
    add_table(doc, ["候选类型", "来源对象", "首页标识与规则"], [
        ["热点驱动", "热点雷达中已完成基础核验的候选", "展示生命周期和时间窗口；来源不足时不得标记为可靠热点。"],
        ["个人灵感", "灵感收件箱中由用户确认的记录", "强调个人经历与待补证据，不伪造平台热度。"],
        ["常青选题", "内容策略与历史复盘", "明确标识长期需求或无紧迫窗口。"],
        ["日历任务", "内容日历中的待完成主题", "展示计划时间和剩余工作，不重新包装成热点。"],
    ], [1700, 3000, 4660], font_size=8.7)
    add_bullets(doc, [
        "“换一个”按当前账号、平台与策略上下文切换候选，并同步更新来源类型、指数、生命周期、窗口、账号匹配、来源摘要和推荐解释。",
        "“查看全部候选”进入由热点雷达页面承载的统一候选池，可比较热点、个人灵感、常青策略与日历任务；当前首选只代表系统排序第一。",
        "切换只改变当前展示和用户选择，不删除候选；已经创建的草稿保持独立存在。",
        "当天没有可靠热点时，系统明确推荐个人灵感、常青选题或日历任务，不得由 AI 伪造热点。",
    ], bullet_num_id)
    doc.add_heading("5.1.2 推荐数据来源", level=3)
    add_table(doc, ["字段", "主要数据来源", "生成方式与边界"], [
        ["选题", "热点雷达、灵感收件箱、内容策略、内容日历", "系统筛选候选；AI 将候选加工成适合当前账号的创作角度。"],
        ["值得创作指数", "热度、增速、账号匹配、可创作性、时效、证据、历史表现", "规则和统计程序计算；必须展示因子，AI 不直接编造总分。"],
        ["生命周期", "首次出现时间、更新频率、传播增速、近期趋势", "判断刚出现、上升、高峰、回落或长期需求。"],
        ["时间窗口", "生命周期、平台节奏、预计制作耗时", "计算建议发布时限；常青选题明确无紧迫窗口。"],
        ["账号匹配", "内容策略、受众、人设、内容支柱、禁写主题、历史复盘", "先执行硬性规则，再进行语义匹配；切换账号后重新计算。"],
        ["来源摘要", "原始信源、采集记录、知识与证据库", "AI 仅基于可追溯记录摘要，并标注样本和证据边界。"],
        ["推荐解释", "评分因子、账号策略、内容缺口", "AI 将计算与判断转为易懂说明，不改变底层事实。"],
    ], [1600, 3300, 4460], font_size=8.25)
    add_callout(doc, "评分模型", "第一版 100 分：热点强度 20%、热度增速 15%、账号匹配 25%、可创作性 15%、时效机会 10%、证据完整度 10%、历史表现预测 5%。非热点选题不伪造热度与增速，对应权重转入账号匹配、用户价值和历史表现，并明确来源类型。")
    add_callout(doc, "AI 与规则分工", "规则与统计负责采集时间、来源数量、趋势、生命周期、硬性匹配和计分；AI 负责语义匹配、选题加工、来源摘要和推荐解释。事实、因子与计算过程必须可追溯。", fill=LIGHT_BLUE)
    add_requirement_tags(doc, ["REQ-TODAY-01", "REQ-TODAY-02", "REQ-TODAY-03", "REQ-TODAY-04", "REQ-TODAY-05", "REQ-TODAY-06", "REQ-TODAY-07", "REQ-GLOBAL-01"])

    doc.add_heading("5.2 灵感收件箱", level=2)
    add_callout(doc, "关键定义", "收件箱状态描述的是记录在业务流程中的处理程度，不是文件夹位置。原始记录始终是独立对象；转成草稿后不会被移动或删除。")
    doc.add_heading("5.2.1 三种核心状态", level=3)
    add_table(doc, ["状态", "定义", "进入条件", "允许操作"], [
        ["待整理", "原始灵感已安全保存，但用途、分类和去向尚未由用户确认。", "新建快速记录、语音、链接或截图后默认进入。", "编辑原文、查看 AI 候选、确认分类、删除到回收站。"],
        ["已归类", "用户已确认记录属于某种业务类型，但还没有创建独立草稿。", "用户确认选题、热点候选、素材、知识资料或待办分类。", "改分类、进入雷达核验、保存素材/知识、创建草稿。"],
        ["已转草稿", "至少创建一个独立草稿并建立双向引用；原始灵感继续保留。", "用户确认“转为草稿”且草稿创建成功。", "打开目标草稿、继续创建其他草稿、查看引用、归档原记录。"],
    ], [1500, 3000, 2500, 2360], font_size=8.5)
    add_figure(doc, ASSET_DIR / "inbox-state.png", "图 2  灵感收件箱状态流")
    doc.add_heading("5.2.2 分类类型", level=3)
    add_table(doc, ["分类", "后续去向", "业务规则"], [
        ["选题灵感", "草稿箱", "可直接创建草稿；系统保留原始语境。"],
        ["热点候选", "热点雷达", "先核验来源与窗口，不直接标记为可创作热点。"],
        ["素材", "临时素材 / 素材库", "用户主动保存后才成为长期复用素材。"],
        ["知识资料", "知识与证据库", "提取结构化结论和必要引用，不长期保存完整第三方文章。"],
        ["待办或提醒", "今日 / 日历", "形成碎片任务，不自动生成内容。"],
    ], [1800, 2300, 5260], font_size=8.7)
    doc.add_heading("5.2.3 与草稿模块的交互", level=3)
    add_figure(doc, ASSET_DIR / "inbox-draft.png", "图 3  灵感收件箱与草稿模块交互")
    add_steps(doc, [
        "用户在待整理或已归类记录上选择“转为草稿”。",
        "系统展示将带入草稿的标题候选、原始内容、附件、分类、策略和平台。",
        "用户确认后创建新的 draft_id，并在草稿中保存 source_inbox_id。",
        "收件箱记录更新为已转草稿，并保存目标草稿列表；原文、附件和创建时间保持不变。",
        "草稿修改、归档或删除不会级联修改原始灵感；删除灵感前必须展示草稿引用。",
        "同一灵感可派生多个草稿，例如不同角度或不同平台版本。",
    ], decimal_num_id)
    doc.add_heading("5.2.4 边界与异常", level=3)
    add_bullets(doc, [
        "AI 候选分类不改变状态；只有用户确认后才进入已归类。",
        "创建草稿失败时保持原状态，并保留用户输入；不得出现“已转草稿但无草稿”的孤立状态。",
        "草稿被移入回收站时，灵感仍显示引用状态和恢复入口。",
        "归档与回收站属于独立生命周期；已转草稿记录仍可被归档。",
        "重复链接或相似文本只做提示，不自动合并或覆盖。",
    ], bullet_num_id)
    add_requirement_tags(doc, ["REQ-INBOX-01", "REQ-INBOX-02", "REQ-INBOX-03", "REQ-INBOX-04"])

    doc.add_heading("5.3 热点雷达", level=2)
    add_paragraph(doc, "热点雷达把外部信号转成可解释的创作机会，而不是只显示热度榜单。每个机会同时展示生命周期、窗口、账号匹配、来源、内容缺口、风险和推荐角度。")
    add_bullets(doc, [
        "支持关键词、生命周期、来源和状态的组合筛选。",
        "值得创作指数由热度趋势、账号匹配、内容缺口、证据质量、时间窗口和风险共同组成。",
        "来源不足的候选进入核验，不得直接标记为可创作热点。",
        "用户可标记不感兴趣，降低类似推荐权重，但不改变历史记录。",
        "小红书扫描只使用用户授权的本地会话，遇到验证立即停止。",
        "开始创作时把热点和证据上下文带入草稿。",
    ], bullet_num_id)
    add_requirement_tags(doc, [f"REQ-RADAR-0{i}" for i in range(1, 7)])

    doc.add_heading("5.4 草稿箱与 AI 创作工作台", level=2)
    add_paragraph(doc, "草稿是可中断创作的中心对象。草稿箱负责状态、版本、下一步和恢复；创作工作台负责采访、结构、正文和局部改写。")
    add_table(doc, ["能力", "需求"], [
        ["自动保存", "用户输入立即进入本地状态，稳定后生成版本；模型失败、断网和页面关闭不丢内容。"],
        ["断点续作", "显示上次停留阶段、下一步、预计时间和已完成内容。"],
        ["碎片任务", "把采访回答、标题选择、证据补充、段落修改等拆成 5-30 分钟任务。"],
        ["证据面板", "显示本次使用的来源、知识条目和待核验结论。"],
        ["记忆透明度", "显示本次使用了哪些创作者记忆，允许临时关闭。"],
        ["过期决策", "热点过期后允许继续、转常青、换角度或归档，不自动删除。"],
        ["AI 控制", "用户可重试、切换模型、局部改写或保留原文；每次生成可追溯实际模型。"],
    ], [2000, 7360])
    add_requirement_tags(doc, ["REQ-DRAFT-01", "REQ-DRAFT-02", "REQ-DRAFT-03", "REQ-DRAFT-06", "REQ-CREATE-01", "REQ-CREATE-02", "REQ-CREATE-03", "REQ-CREATE-04", "REQ-CREATE-05", "REQ-EVIDENCE-01", "REQ-MEMORY-01", "REQ-MEMORY-02"])

    doc.add_heading("5.5 图片处理与素材", level=2)
    add_bullets(doc, [
        "从草稿结构生成卡片页，可切换页面、主题和平台比例。",
        "支持真实截图上传、基础打码、裁剪、压缩、比例转换和标注。",
        "区分临时素材与长期素材；临时素材只有主动保存后才进入素材库。",
        "展示来源、授权范围、隐私状态、使用位置和发布记录。",
        "发布或仍被引用的素材不得自动删除。",
        "发布包检查标题、正文、标签、图片数量、尺寸、安全区和隐私风险。",
    ], bullet_num_id)
    add_requirement_tags(doc, [f"REQ-MEDIA-0{i}" for i in range(1, 7)] + [f"REQ-MATERIAL-0{i}" for i in range(1, 6)] + ["REQ-EXPORT-01"])

    doc.add_heading("5.6 内容日历", level=2)
    add_bullets(doc, [
        "支持周视图与月视图，显示草稿、计划、发布、过期和数据待回填状态。",
        "热点窗口覆盖排期，冲突时提示风险但不自动移动内容。",
        "内容条目可拆成适合碎片时间的下一步任务。",
        "支持拖动改期，并保留原排期与变更记录。",
        "发布登记保存平台、账号、时间、链接和发布包版本。",
        "日历项可进入草稿、发布包或复盘，不复制完整对象。",
    ], bullet_num_id)
    add_requirement_tags(doc, [f"REQ-CALENDAR-0{i}" for i in range(1, 7)])

    doc.add_heading("5.7 数据复盘", level=2)
    add_paragraph(doc, "复盘使用不可变数据快照，不以当前平台值覆盖历史。系统支持平台同步、截图识别和手工录入三种方式，并明确数据来源。")
    add_table(doc, ["层级", "分析重点", "输出"], [
        ["单篇内容", "曝光、点击、互动、收藏、评论质量和转化线索", "现象、证据、可能解释、下一次实验"],
        ["主题 / 内容支柱", "不同主题、形式、标题和发布时间的相对表现", "结构与选题建议"],
        ["内容策略", "受众、节奏、支柱组合和平台匹配", "候选策略调整，用户确认后创建新版本"],
    ], [1700, 3860, 3800])
    add_bullets(doc, [
        "截图识别结果必须与原图并排展示，用户确认后才保存。",
        "同步失败可降级为截图或手工录入。",
        "建议不得把相关性表述为因果。",
        "评论中发现的问题可由用户确认后转入灵感收件箱。",
        "任何学习结果只有经用户确认才影响未来推荐。",
    ], bullet_num_id)
    add_requirement_tags(doc, [f"REQ-REVIEW-0{i}" for i in range(1, 8)])
    add_figure(doc, ASSET_DIR / "draft-publish-review.png", "图 4  草稿到发布与复盘流程")

    doc.add_heading("6. 配置中心模块需求", level=1)
    add_paragraph(doc, "配置中心采用专业后台结构，九个模块可直接进入，不设置引导首页。每个模块顶部必须展示作用、对象数、异常数、最近重要变更、主要新增操作、搜索、状态筛选和归档入口。")
    config_modules = [
        ("信源中心", "管理获取方式、适配能力、更新频率与健康状态；不保存最终事实结论。", "添加、预览、测试、启用；连续失败降权但保留历史。", "REQ-SOURCE-01—05"),
        ("知识与证据库", "保存结构化事实、结论、来源、冲突、时效和使用记录。", "冲突并存、到期复核、引用追踪、必要审计关系。", "REQ-KNOWLEDGE-01—05"),
        ("素材库", "管理临时素材、长期资产、来源授权、隐私状态和使用位置。", "上传、搜索、标签、基础处理、引用保护和清理。", "REQ-MATERIAL-01—05"),
        ("内容策略", "保存赛道、受众、人设、目标、内容支柱、禁写主题和节奏。", "创建、复制、切换、版本、恢复和归档；AI 建议需确认。", "REQ-STRATEGY-01—05"),
        ("创作者记忆", "保存用户确认的表达偏好、真实经历、禁用表达和术语偏好。", "来源透明、范围隔离、停用、编辑、删除、恢复和使用追踪。", "REQ-MEMORY-03—07"),
        ("平台与账号", "管理内容规格、账号授权、发布包能力和指标映射。", "小红书完整呈现；头条号和公众号明确未接入。", "REQ-CHANNEL-01—05"),
        ("模型设置", "管理供应商、模型、能力、路由、预算、超时、重试和降级。", "Anthropic 与 OpenAI-compatible；各能力单独测试。", "REQ-MODEL-01—05"),
        ("运行中心", "展示后台任务状态、影响、处理建议和折叠技术详情。", "安全任务可重试；高风险任务回原业务页重新确认。", "REQ-RUNTIME-01—05"),
        ("安全与数据", "管理脱敏凭据、导出、保留、回收站、永久删除和审计。", "默认排除凭据；永久删除需影响预览与二次确认。", "REQ-SECURITY-01—05"),
    ]
    add_table(doc, ["模块", "唯一职责", "关键能力", "需求"], [list(row) for row in config_modules], [1600, 3000, 3560, 1200], font_size=8.2)
    doc.add_heading("6.1 统一配置状态", level=2)
    add_table(doc, ["状态", "含义", "主要操作"], [
        ["未配置", "必要字段或授权未完成", "编辑、测试、删除草稿配置"],
        ["正常", "已测试且当前可用", "编辑、测试、停用、查看使用情况"],
        ["需要注意", "仍可用但存在时效、频度或质量风险", "查看问题、修复、暂时忽略"],
        ["已停用", "不再参与新任务，历史引用保留", "重新启用、归档"],
        ["连接失败", "测试或运行无法连接外部服务", "重试、修改、切换降级方式"],
        ["待重新授权", "授权过期或被撤销", "重新授权、停用连接"],
        ["已归档", "不参与正常列表和新任务", "恢复、申请永久删除"],
    ], [1700, 4700, 2960], font_size=8.7)
    doc.add_heading("6.2 统一变更规则", level=2)
    add_bullets(doc, [
        "外部连接、平台账号和模型必须测试通过后才能启用；测试结果只证明被测能力。",
        "策略、记忆、解析规则、模型路由、平台规格和保留策略保存版本历史；恢复旧版本会创建新版本。",
        "删除前展示策略、草稿、发布内容和后台任务引用；有引用对象默认只能停用或归档。",
        "永久删除需要无有效引用或完成替换、展示不可恢复范围、二次确认并写入安全审计。",
        "批量操作先展示目标数量、影响、可恢复性和预计时间；完成后生成成功、失败和跳过报告。",
        "凭据保存后不再显示全文，不进入普通日志或导出。",
    ], bullet_num_id)
    add_requirement_tags(doc, [f"REQ-CONFIG-GLOBAL-0{i}" for i in range(1, 7)])

    doc.add_heading("7. 跨模块状态与业务规则", level=1)
    doc.add_heading("7.1 引用而不复制", level=2)
    add_paragraph(doc, "模块通过稳定 ID 建立引用。同一份灵感、事实、素材、策略、账号、模型配置和任务记录只由一个权威模块管理；其他模块只保存引用与必要快照。")
    add_table(doc, ["来源对象", "目标对象", "关系"], [
        ["灵感记录", "热点机会", "热点候选经用户确认后进入核验，原记录保留。"],
        ["灵感记录", "草稿", "创建新草稿并双向引用，不移动原记录。"],
        ["热点机会", "草稿", "带入选题角度、窗口、来源和风险快照。"],
        ["知识条目", "草稿 / 发布内容", "保存引用与使用版本，来源更新不自动改历史发布。"],
        ["素材", "草稿 / 图片 / 发布包", "记录使用位置、处理版本与授权范围。"],
        ["策略", "推荐 / 草稿 / 复盘", "新对象使用当前策略，历史对象保持原策略。"],
        ["创作者记忆", "生成记录", "保存本次实际使用的记忆 ID 和版本。"],
        ["发布内容", "数据快照", "一对多保存不同时间点指标。"],
    ], [1800, 2500, 5060], font_size=8.5)
    doc.add_heading("7.2 状态维度分离", level=2)
    add_bullets(doc, [
        "业务处理状态与生命周期状态分离。例如灵感可以“已转草稿且已归档”。",
        "配置对象状态与单次运行状态分离。例如正常信源的一次采集任务仍可能失败。",
        "草稿阶段、发布状态和热点生命周期分别保存，不互相覆盖。",
        "数据快照不可变；重新同步产生新快照，不覆盖旧值。",
    ], bullet_num_id)

    doc.add_heading("8. AI、模型、多平台与运行机制", level=1)
    doc.add_heading("8.1 AI 创作边界", level=2)
    add_bullets(doc, [
        "AI 可提出分类、角度、采访问题、结构、正文、标题、卡片文案、复盘解释和策略建议。",
        "AI 不得未经确认修改策略、记忆、发布状态、永久删除范围和凭据。",
        "生成时优先使用结构化证据和用户确认的真实信息；来源冲突时使用中性表述并提示复核。",
        "每次生成记录输入摘要、实际模型、使用证据、使用记忆、耗时、成本和降级情况。",
    ], bullet_num_id)
    doc.add_heading("8.2 模型网关", level=2)
    add_table(doc, ["能力", "典型任务", "要求"], [
        ["文本生成", "采访、长文、局部改写、标题", "按任务路由；保留输入和草稿。"],
        ["结构化输出", "热点字段、证据抽取、发布包", "单独测试 JSON/Schema 能力。"],
        ["视觉理解", "截图识别、素材分析", "与文本能力分开测试和预算。"],
        ["图片生成", "封面与配图候选", "失败时使用纯模板卡片降级。"],
        ["嵌入 / 相似度", "知识检索、去重、相似推荐", "不把相似性当作事实判断。"],
    ], [1800, 3000, 4560])
    doc.add_heading("8.3 多平台适配", level=2)
    add_table(doc, ["平台", "第一版状态", "能力边界"], [
        ["小红书", "完整呈现", "图文规格、账号授权、本地扫描、发布包、数据快照。"],
        ["头条号", "未接入", "展示预计图文能力和适配边界，不提供虚假连接。"],
        ["微信公众号", "未接入", "展示长文、封面摘要和素材包边界，不提供虚假连接。"],
    ], [1700, 1800, 5860])
    doc.add_heading("8.4 运行中心与日志", level=2)
    add_bullets(doc, [
        "普通视图展示任务名称、关联对象、阶段、时间、状态、用户影响和处理建议。",
        "技术详情折叠展示 Task ID、Trace ID、阶段时间线、重试、错误码、脱敏请求摘要、实际连接和成本。",
        "信源采集、模型生成、图片生成、数据同步、截图识别和发布包导出可安全重试并保留历史。",
        "自动发布、永久删除、凭据撤销和数据覆盖不得从日志页直接重放。",
    ], bullet_num_id)

    doc.add_heading("9. 安全、隐私、错误降级与非功能要求", level=1)
    doc.add_heading("9.1 安全与隐私", level=2)
    add_bullets(doc, [
        "不保存平台密码；本地浏览器授权不向服务端上传完整 Cookie。",
        "Token 和 API Key 保存后只显示状态、末尾字符和更新时间。",
        "凭据不进入浏览器可复制文本、普通日志和数据导出。",
        "数据导出默认排除凭据，并在执行前展示范围、预计大小和敏感字段处理。",
        "停用、归档、回收站和永久删除含义明确；本地删除不等于删除平台已发布内容。",
        "凭据变更、平台授权、个人数据导出、保留策略、永久删除和敏感版本恢复写入安全审计。",
    ], bullet_num_id)
    doc.add_heading("9.2 错误与降级", level=2)
    add_table(doc, ["场景", "系统行为"], [
        ["公开信源失败", "保留最近成功数据，展示更新时间和新鲜度。"],
        ["信源连续失败", "降低推荐权重，可暂停或改为手动导入。"],
        ["小红书扫描受限", "立即停止，改用粘贴链接或手动导入。"],
        ["模型超时", "保留输入和草稿，允许重试或切换模型。"],
        ["模型结构错误", "自动修复一次，仍失败则保留原始输出和日志。"],
        ["图片模型不可用", "保留原图并提示手动裁切或打码。"],
        ["平台授权失效", "停止扫描和同步，保留本地创作与导出。"],
        ["数据同步失败", "改用截图识别或手工录入。"],
        ["知识冲突", "同时保留来源并提示人工判断。"],
        ["素材损坏", "阻止受影响导出，不删除素材记录。"],
        ["清理或删除失败", "保持原状态并记录审计，不显示成功。"],
    ], [2600, 6760], font_size=8.7)
    doc.add_heading("9.3 非功能要求", level=2)
    add_table(doc, ["类别", "要求"], [
        ["性能", "配置列表 1,000 个对象内保持可搜索和分页；普通列表不加载完整日志、响应或素材文件。"],
        ["可靠性", "外部服务故障不阻止用户打开和编辑本地草稿；自动保存和版本恢复可验证。"],
        ["可扩展性", "核心对象保留 workspace_id、user_id、strategy_id 和 channel_id；支持新增平台和模型供应商。"],
        ["安全性", "所有外部请求使用 HTTPS；高风险变更有影响预览、二次确认和审计。"],
        ["可访问性", "核心操作可键盘完成；表单具有标签；弹窗约束焦点；关键信息不只依赖颜色。"],
        ["响应式", "桌面、窄屏和移动端均无页面级横向溢出；移动端保留业务关键元数据。"],
        ["可维护性", "静态原型与需求规格构成双基线；变更先升级原型版本和需求编号。"],
    ], [1800, 7560], font_size=8.7)

    doc.add_heading("10. 原型、验收与变更规则", level=1)
    doc.add_heading("10.1 双基线", level=2)
    add_table(doc, ["基线", "约束内容"], [
        ["静态 HTML 原型", "视觉层级、界面文案、控件位置、页面跳转、操作反馈和响应式优先级。"],
        ["需求规格", "业务规则、数据结构、算法边界、安全隐私、失败降级和非功能要求。"],
    ], [2200, 7160])
    add_paragraph(doc, "两者冲突时不得由开发者自行选择。应先回到需求评审，更新规格或原型并记录版本，再继续开发。")
    doc.add_heading("10.2 当前原型基线", level=2)
    add_table(doc, ["项目", "内容"], [
        ["版本", "v1.0.0-rc.6"],
        ["入口", "docs/prototypes/v1/index.html"],
        ["验收说明", "docs/prototypes/v1/acceptance.html"],
        ["配置中心", "docs/prototypes/v1/config.html"],
        ["基线提交", "rc.5 基线 + 今日推荐来源与切换增量"],
    ], [2200, 7160])
    doc.add_heading("10.3 变更流程", level=2)
    add_steps(doc, [
        "产品确认静态原型候选版本。",
        "实施任务引用候选版本和需求编号。",
        "开发按需求编号完成页面、交互、数据与异常状态。",
        "验收同时对照 HTML 原型和本规格。",
        "若需偏离，先修改原型和规格并重新确认，不在代码中静默改变。",
    ], decimal_num_id)

    doc.add_page_break()
    doc.add_heading("附录 A. 需求验收索引", level=1)
    add_paragraph(doc, f"本附录从 rc.6 验收说明页提取 {len(requirements)} 个唯一需求编号。每个编号对应可观察的验收对象、通过条件和原型位置。")
    req_rows = [[req_id, obj, criteria, location] for req_id, obj, criteria, location in requirements]
    req_table = add_table(doc, ["需求编号", "验收对象", "通过条件", "原型位置"], req_rows, [1600, 1900, 4560, 1300], font_size=7.7)
    for row in req_table.rows[1:]:
        row.cells[0].paragraphs[0].style = doc.styles["Requirement ID"]

    doc.add_heading("附录 B. 术语表", level=1)
    glossary = [
        ["内容策略", "一套独立的赛道、受众、人设、目标、内容支柱、表达边界和运营节奏。"],
        ["平台渠道", "承载内容规格、账号授权、发布包能力和指标映射的平台适配对象。"],
        ["内容母题", "跨平台共享的核心观点、结构和证据，不等于某个平台的最终文案。"],
        ["平台草稿", "内容母题面向特定平台和账号形成的可编辑版本。"],
        ["值得创作指数", "综合热点趋势、账号匹配、内容缺口、证据、窗口和风险的可解释评分。"],
        ["数据快照", "某篇已发布内容在特定时间点的指标记录；重新同步会创建新快照。"],
        ["创作者记忆", "用户主动创建或明确确认的表达偏好、真实经历、禁用表达和术语偏好。"],
        ["信源包", "为某个策略或主题组合的一组外部信息来源。"],
        ["发布包", "包含标题、正文、标签、图片和检查结果的可导出交付物，不等于自动发布。"],
        ["运行任务", "采集、解析、模型调用、生成、同步、识别、导出或清理的一次后台执行。"],
    ]
    add_table(doc, ["术语", "定义"], glossary, [2200, 7160])
    add_callout(doc, "文档结论", "本说明书与 v1.0.0-rc.6 静态 HTML 原型共同构成灵感创伴第一版的开发和验收基线。")

    doc.save(OUTPUT)
    return OUTPUT


if __name__ == "__main__":
    print(build_document())
