import io
import os
import re
import sys

from pptx import Presentation

SRC = r"T:\sr\CS10002 Python"
OUT = r"C:\Users\tyrosine\.dsh-qqbot\workspace\cs10002-review\extract"
os.makedirs(OUT, exist_ok=True)

pptx_files = sorted(
    [f for f in os.listdir(SRC) if f.lower().endswith(".pptx")],
    key=lambda n: (
        int(re.match(r"(\d+)", n).group(1)) if re.match(r"(\d+)", n) else 99,
        n,
    ),
)
print("pptx count:", len(pptx_files))

for name in pptx_files:
    path = os.path.join(SRC, name)
    try:
        prs = Presentation(path)
    except Exception as e:
        print("FAIL", name, e)
        continue
    lines = []
    for idx, slide in enumerate(prs.slides, 1):
        texts = []
        for shape in slide.shapes:
            if shape.has_text_frame:
                for para in shape.text_frame.paragraphs:
                    t = "".join(run.text for run in para.runs).strip()
                    if t:
                        texts.append(("  " * para.level) + t)
            if shape.has_table:
                for row in shape.table.rows:
                    cells = [c.text.strip().replace("\n", " ") for c in row.cells]
                    if any(cells):
                        texts.append("| " + " | ".join(cells) + " |")
        if texts:
            lines.append(f"\n### 第 {idx} 页\n" + "\n".join(texts))
    out_name = os.path.splitext(name)[0].replace("-", "_") + ".md"
    with io.open(os.path.join(OUT, out_name), "w", encoding="utf-8") as fp:
        fp.write(f"# 课件：{name}\n" + "\n".join(lines))
    print(f"{name}: slides={len(prs.slides)} chars={sum(len(l) for l in lines)}")
