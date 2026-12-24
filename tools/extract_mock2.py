import io
import os

from pptx import Presentation
from pypdf import PdfReader

OUT = r"C:\Users\tyrosine\.dsh-qqbot\workspace\cs10002-review\extract"

# 1) mock exam answer key
src = r"T:\sr\CS10002 Python\Week 13\模拟卷答案.pdf"
r = PdfReader(src)
parts = []
for i, p in enumerate(r.pages):
    parts.append(f"===== 第 {i + 1} 页 =====")
    parts.append(p.extract_text() or "")
text = "\n".join(parts)
io.open(os.path.join(OUT, "模拟卷答案.txt"), "w", encoding="utf-8").write(text)
print("answer key pages:", len(r.pages), "chars:", len(text))

# 2) lecture 12 pptx (found under Week 13)
src2 = r"T:\sr\CS10002 Python\Week 13\12-文件与交互.pptx"
prs = Presentation(src2)
lines = []
for idx, slide in enumerate(prs.slides, 1):
    texts = []
    for shape in slide.shapes:
        if shape.has_text_frame:
            for para in shape.text_frame.paragraphs:
                t = "".join(run.text for run in para.runs).strip()
                if t:
                    texts.append(("  " * para.level) + t)
        if getattr(shape, "has_table", False) and shape.has_table:
            for row in shape.table.rows:
                cells = [c.text.strip().replace("\n", " ") for c in row.cells]
                if any(cells):
                    texts.append("| " + " | ".join(cells) + " |")
    if texts:
        lines.append(f"\n### 第 {idx} 页\n" + "\n".join(texts))
out2 = os.path.join(OUT, "12_文件与交互.md")
io.open(out2, "w", encoding="utf-8").write("# 课件：12-文件与交互.pptx\n" + "\n".join(lines))
print("lecture12 slides:", len(prs.slides), "chars:", sum(len(l) for l in lines))
