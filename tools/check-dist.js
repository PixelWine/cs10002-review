const fs = require("node:fs");
const path = "C:\\Users\\tyrosine\\.dsh-qqbot\\workspace\\cs10002-review\\dist\\index.html";
const html = fs.readFileSync(path, "utf8");

// extract all inline scripts
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
console.log("inline scripts:", scripts.length);
scripts.forEach((s, i) => {
  const f = `C:\\Users\\tyrosine\\.dsh-qqbot\\workspace\\cs10002-review\\dist\\_script${i}.js`;
  fs.writeFileSync(f, s);
});

// data integrity: parse injected payload
const m = html.match(/window\.__CS10002_DATA__ = ([\s\S]*?);\s*\n<\/script>/);
if (!m) { console.log("DATA MARKER MISSING"); process.exit(1); }
const d = JSON.parse(m[1]);
let qs = 0, cards = 0, pits = 0;
const ids = new Set();
let dup = 0, badRef = 0;
for (const L of d.lectures) {
  qs += L.questions.length; cards += L.flashcards.length; pits += L.pitfalls.length;
  for (const q of L.questions) {
    if (q.type === "single" && (!Array.isArray(q.options) || q.options.length !== 4 || !(q.answer >= 0 && q.answer <= 3))) badRef++;
    if (q.type === "judge" && typeof q.answer !== "boolean") badRef++;
    if (q.type === "fill" && (typeof q.answer !== "string" || !q.answer)) badRef++;
  }
}
console.log("lectures:", d.lectures.length, "questions:", qs, "cards:", cards, "pitfalls:", pits, "badRefs:", badRef);
console.log("ids:", d.lectures.map((l) => l.id).join(","));
