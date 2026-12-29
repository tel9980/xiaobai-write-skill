#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把长篇章节做成「一键复制」HTML，供不懂技术的作者直接复制粘贴发布。

用法（在书目录外也能跑）：
    python3 mk_chapter_paste.py --book-root "/workspace/小说/<书名>" --chapters 10 11 12
    python3 mk_chapter_paste.py --book-root "/workspace/小说/<书名>" --range 13-15
    python3 mk_chapter_paste.py --book-root "/workspace/小说/<书名>" --chapters 10 11 12 --out /tmp/xxx.html

约定：
- 章节文件在 <书目录>/正文/ 下，形如 第010章_xxx.md，标题行以 # 开头，正文空行分段。
- 默认去掉正文里单独成行的 1. / 2. / 3. 数字段落标记（作者偏好：段落不编号，方便复制）；
  既写回 <书目录>/正文/ 原文件，也存一份 发布用正文/<章名>_一键复制.txt。
- HTML 放在 <书目录>/发布用正文/第NNN-MMM章_一键复制.html，单文件离线可用，
  提供「一次复制全部标题」「一次复制全部正文」「逐章复制」按钮。
"""
import argparse
import html
import re
import sys
from pathlib import Path

NUM_MARK = re.compile(r"^\d+[.、]\s*$")
CHAPTER_FILE = re.compile(r"^第(\d{3})[章_\s]")


def find_chapter(book_root: Path, num: int) -> Path:
    hits = sorted(p for p in (book_root / "正文").glob(f"第{num:03d}*.md")
                  if CHAPTER_FILE.match(p.name))
    if not hits:
        raise SystemExit(f"找不到第 {num:03d} 章文件（{book_root / '正文'}）")
    return hits[0]


def strip_numbers(text: str) -> tuple[str, list[str]]:
    removed = []
    lines = text.splitlines()
    out = []
    for ln in lines:
        if NUM_MARK.match(ln.strip()):
            removed.append(ln.strip())
            continue
        out.append(ln)
    cleaned = "\n".join(out).strip() + "\n"
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned, removed


def parse_chapter(src: Path) -> tuple[str, str, str]:
    lines = src.read_text(encoding="utf-8").splitlines()
    title = ""
    start = 0
    for i, ln in enumerate(lines):
        if ln.strip():
            s = ln.strip()
            if s.startswith("#"):
                title = s.lstrip("#").strip()
                start = i + 1
            elif re.match(r"^第\s*\d+\s*章", s):
                title = s
                start = i + 1
            break
    if not title:
        title = src.stem
    body = re.sub(r"\n{3,}", "\n\n", "\n".join(lines[start:]).strip())
    return title, body, src.stem


def esc(t: str) -> str:
    return html.escape(t, quote=True)


def build_html(chapters: list[tuple[str, str, str]]) -> str:
    titles = [t for t, _, _ in chapters]
    bodies = [b for _, b, _ in chapters]
    all_titles = "\n".join(titles)
    all_bodies = "\n\n".join(bodies)
    catalog = "\n".join(f"{i+1}. {t}" for i, t in enumerate(titles))
    sections = []
    for i, (t, b, _) in enumerate(chapters):
        sections.append(
            f'<section class="chapter"><h2>{esc(t)}</h2>'
            f'<div class="toolbar"><button type="button" data-copy="body-{i}">复制本章正文</button>'
            f'<span class="done" id="done-body-{i}"></span></div>'
            f'<pre class="body" id="body-{i}">{esc(b)}</pre></section>'
        )
    hiddens = [f'<textarea class="src" id="all-titles" readonly>{esc(all_titles)}</textarea>'
               f'<textarea class="src" id="all-bodies" readonly>{esc(all_bodies)}</textarea>']
    for i, (_, b, _) in enumerate(chapters):
        hiddens.append(f'<textarea class="src" id="body-{i}" readonly>{esc(b)}</textarea>')
    def ch_no(title: str) -> str:
        m = re.search(r"第\s*(\d+)\s*章", title)
        return m.group(1) if m else "?"
    page_title = f"第 {ch_no(chapters[0][0])}–{ch_no(chapters[-1][0])} 章 · 一键复制"
    return f"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(page_title)}</title>
<style>
*{{box-sizing:border-box}}
body{{margin:0;background:#eef1f5;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#222}}
.hint{{background:#1f5fb8;color:#fff;padding:18px 20px 16px}}
.hint h1{{margin:0 0 6px;font-size:18px}}
.hint p{{margin:4px 0 0;font-size:14px;opacity:.92}}
.wrap{{max-width:860px;margin:0 auto;padding:16px 14px 60px}}
.toolbar{{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0 12px}}
button{{border:0;border-radius:8px;background:#1f5fb8;color:#fff;font-size:15px;padding:10px 16px;cursor:pointer}}
button:hover{{background:#174d99}}
.done{{color:#18794e;font-size:14px;font-weight:600}}
.chapter{{background:#fff;border-radius:10px;padding:14px 18px 22px;margin:14px 0;box-shadow:0 1px 4px rgba(0,0,0,.06)}}
.chapter h2{{margin:4px 0 6px;font-size:19px}}
pre.body{{white-space:pre-wrap;word-break:break-word;font:inherit;font-size:16px;line-height:1.9;margin:0}}
.src{{position:absolute;left:-9999px;top:0}}
</style></head><body>
<div class="hint"><h1>一键复制 · 直接粘贴发布</h1>
<p>点「复制全部正文」，到番茄/七猫/起点编辑页长按粘贴即可；标题可单独复制，正文里没有 1、2、3 编号。</p></div>
<div class="wrap">
<div class="toolbar">
<button type="button" data-copy="all-titles">一次复制全部标题（{len(chapters)} 章）</button>
<button type="button" data-copy="all-bodies">一次复制全部正文（点这里）</button>
<span class="done" id="done-all"></span></div>
<div class="chapter"><h2>目录（只是给你看，不用复制）</h2><pre class="body">{esc(catalog)}</pre></div>
{''.join(sections)}
{''.join(hiddens)}
</div>
<script>
function flash(id, msg) {{
  var el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  setTimeout(function() {{ el.textContent = ''; }}, 2600);
}}
function fallback(ta) {{
  ta.style.position = 'fixed'; ta.style.left = '0'; ta.style.top = '0';
  ta.focus(); ta.select();
  var ok = false;
  try {{ ok = document.execCommand('copy'); }} catch (e) {{ ok = false; }}
  ta.style.position = 'absolute'; ta.style.left = '-9999px';
  return ok;
}}
function doCopy(key, doneId) {{
  var ta = document.getElementById(key);
  var text = ta ? ta.value : '';
  if (!text) return;
  function ok() {{ flash(doneId, '✓ 已复制，去编辑器粘贴'); }}
  function fail() {{ flash(doneId, '复制失败，请长按文字手动复制'); }}
  if (navigator.clipboard && navigator.clipboard.writeText) {{
    navigator.clipboard.writeText(text).then(ok).catch(function() {{ fallback(ta) ? ok() : fail(); }});
  }} else {{ fallback(ta) ? ok() : fail(); }}
}}
document.querySelectorAll('button[data-copy]').forEach(function(btn) {{
  btn.addEventListener('click', function() {{
    var key = btn.getAttribute('data-copy');
    var doneId = key === 'all-titles' || key === 'all-bodies' ? 'done-all' : 'done-' + key;
    doCopy(key, doneId);
  }});
}});
</script></body></html>
"""


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--book-root", required=True, type=Path)
    ap.add_argument("--chapters", nargs="+", type=int)
    ap.add_argument("--range", dest="chapter_range", help="如 10-12")
    ap.add_argument("--out", type=Path)
    ap.add_argument("--no-strip-numbers", action="store_true")
    args = ap.parse_args()
    nums = list(args.chapters or [])
    if args.chapter_range:
        a, b = (int(x) for x in args.chapter_range.split("-"))
        nums += list(range(a, b + 1))
    if not nums:
        ap.error("需要 --chapters 或 --range")
    nums = sorted(set(nums))
    book_root = args.book_root.resolve()
    out_dir = book_root / "发布用正文"
    out_dir.mkdir(exist_ok=True)
    chapters = []
    for n in nums:
        src = find_chapter(book_root, n)
        if not args.no_strip_numbers:
            cleaned, removed = strip_numbers(src.read_text(encoding="utf-8"))
            src.write_text(cleaned, encoding="utf-8")
            (out_dir / f"{src.stem}_一键复制.txt").write_text(cleaned, encoding="utf-8")
            print(f"第{n:03d}章 去掉 {len(removed)} 个数字标记")
        chapters.append(parse_chapter(src))
    first, last = nums[0], nums[-1]
    out = args.out or out_dir / f"第{first:03d}-{last:03d}章_一键复制.html"
    combined_txt = "\n\n".join(f"{t}\n\n{b}" for t, b, _ in chapters) + "\n"
    out.with_suffix(".txt").write_text(combined_txt, encoding="utf-8")
    out.write_text(build_html(chapters), encoding="utf-8")
    print(f"HTML: {out}")


if __name__ == "__main__":
    main()
