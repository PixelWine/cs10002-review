import io
import sys

from pypdf import PdfReader

src = r"T:\sr\CS10002 Python\Week 13\模拟卷.pdf"
out = r"C:\Users\tyrosine\.dsh-qqbot\workspace\cs10002-review\extract\模拟卷.txt"

r = PdfReader(src)
parts = []
for i, p in enumerate(r.pages):
    parts.append(f"===== 第 {i + 1} 页 =====")
    parts.append(p.extract_text() or "")
text = "\n".join(parts)
io.open(out, "w", encoding="utf-8").write(text)
print("pages:", len(r.pages), "chars:", len(text))
