import io
import os
import re

SRC = r"T:\sr\CS10002 Python\2026秋_CS10002_期末复习提纲.html"
OUT = r"C:\Users\tyrosine\.dsh-qqbot\workspace\cs10002-review\extract\复习提纲.md"

with io.open(SRC, encoding="utf-8") as fp:
    html = fp.read()

# drop script/style, then keep headings and list items as markdown-ish text
html = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", "", html)
html = re.sub(r"(?i)<br\s*/?>", "\n", html)
html = re.sub(r"(?i)</(p|li|h1|h2|h3|h4|tr|div)>", "\n", html)
html = re.sub(r"(?i)<h1[^>]*>", "\n# ", html)
html = re.sub(r"(?i)<h2[^>]*>", "\n## ", html)
html = re.sub(r"(?i)<h3[^>]*>", "\n### ", html)
html = re.sub(r"(?i)<li[^>]*>", "- ", html)
html = re.sub(r"(?i)<td[^>]*>", " | ", html)
html = re.sub(r"<[^>]+>", "", html)
text = (
    html.replace("&nbsp;", " ")
    .replace("&lt;", "<")
    .replace("&gt;", ">")
    .replace("&amp;", "&")
    .replace("&quot;", '"')
    .replace("&#39;", "'")
)
lines = [ln.rstrip() for ln in text.splitlines()]
out = []
blank = 0
for ln in lines:
    if ln.strip() == "":
        blank += 1
        if blank > 1:
            continue
    else:
        blank = 0
    out.append(ln)
result = "\n".join(out).strip()

with io.open(OUT, "w", encoding="utf-8") as fp:
    fp.write(result + "\n")

print("chars:", len(result))
print("headings:", len(re.findall(r"(?m)^#{1,3} ", result)))
