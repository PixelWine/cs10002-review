"""Build cs10002-review single-file page.

Reads banks/*.json, validates, merges into template, writes dist/index.html.
"""
import glob
import io
import json
import os
import re
import sys
from datetime import datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BANKS = os.path.join(ROOT, "banks")
BANKS2 = os.path.join(ROOT, "banks2")
TEMPLATE = os.path.join(ROOT, "app", "template.html")
DIST = os.path.join(ROOT, "dist")

errors = []
warnings = []


def check_q(lect_id, i, q):
    tag = f"L{lect_id}#{i}"
    if not isinstance(q, dict):
        errors.append(f"{tag}: not an object")
        return None
    t = q.get("type")
    if t not in ("single", "judge", "fill", "output", "fillcode", "debug", "short", "program"):
        errors.append(f"{tag}: bad type {t!r}")
        return None
    if not q.get("stem") or not isinstance(q["stem"], str):
        errors.append(f"{tag}: missing stem")
        return None
    if t == "single":
        opts = q.get("options")
        if not isinstance(opts, list) or len(opts) != 4 or not all(isinstance(o, str) and o.strip() for o in opts):
            errors.append(f"{tag}: options must be 4 non-empty strings")
            return None
        if not isinstance(q.get("answer"), int) or isinstance(q.get("answer"), bool) or not (0 <= q["answer"] <= 3):
            errors.append(f"{tag}: single answer must be int 0-3, got {q.get('answer')!r}")
            return None
    elif t == "judge":
        if not isinstance(q.get("answer"), bool):
            errors.append(f"{tag}: judge answer must be bool, got {q.get('answer')!r}")
            return None
    elif t == "fill":
        if not isinstance(q.get("answer"), str) or not q["answer"].strip():
            errors.append(f"{tag}: fill answer must be non-empty string")
            return None
        alts = q.get("alts", [])
        if not isinstance(alts, list) or not all(isinstance(a, str) for a in alts):
            warnings.append(f"{tag}: alts should be list[str]; dropped")
            q["alts"] = []
    elif t == "output":
        if not isinstance(q.get("code"), str) or not q["code"].strip():
            errors.append(f"{tag}: output needs non-empty code")
            return None
        if not isinstance(q.get("answer"), str) or not q["answer"].strip():
            errors.append(f"{tag}: output needs non-empty answer")
            return None
        alts = q.get("alts", [])
        if not isinstance(alts, list) or not all(isinstance(a, str) for a in alts):
            q["alts"] = []
    elif t == "fillcode":
        if not isinstance(q.get("code"), str) or not q["code"].strip():
            errors.append(f"{tag}: fillcode needs non-empty code")
            return None
        blanks = q.get("blanks")
        if not isinstance(blanks, list) or not blanks:
            errors.append(f"{tag}: fillcode needs non-empty blanks")
            return None
        for bi, b in enumerate(blanks):
            if not isinstance(b, dict) or not isinstance(b.get("answers"), list) or not b["answers"] \
                    or not all(isinstance(a, str) and a.strip() for a in b["answers"]):
                errors.append(f"{tag}: blank {bi + 1} needs answers: list[str]")
                return None
    elif t == "debug":
        if not isinstance(q.get("code"), str) or not q["code"].strip():
            errors.append(f"{tag}: debug needs non-empty code")
            return None
        answers = q.get("answers")
        if not isinstance(answers, list) or not answers:
            errors.append(f"{tag}: debug needs non-empty answers")
            return None
        for a in answers:
            if not isinstance(a, dict) or not isinstance(a.get("line"), int) or a["line"] < 1 \
                    or not isinstance(a.get("fix"), str) or not a["fix"].strip():
                errors.append(f"{tag}: debug answers need {{line:int>=1, fix:str}}")
                return None
        nums = set()
        for line in q["code"].split("\n"):
            m = re.search(r"#\s*(\d+)\s*$", line)
            if m:
                nums.add(int(m.group(1)))
        for a in answers:
            if a["line"] not in nums:
                errors.append(f"{tag}: debug answer line {a['line']} has no '# n' annotation in code")
                return None
    elif t == "short":
        if not isinstance(q.get("reference"), str) or not q["reference"].strip():
            errors.append(f"{tag}: short needs non-empty reference")
            return None
    elif t == "program":
        for field in ("skeleton", "tests", "reference"):
            if not isinstance(q.get(field), str) or not q[field].strip():
                errors.append(f"{tag}: program needs non-empty {field}")
                return None
    if q.get("difficulty") not in (1, 2, 3):
        if isinstance(q.get("difficulty"), int) and not isinstance(q.get("difficulty"), bool) and q["difficulty"] > 3:
            warnings.append(f"{tag}: difficulty {q['difficulty']} clamped -> 3")
            q["difficulty"] = 3
        else:
            warnings.append(f"{tag}: difficulty {q.get('difficulty')!r} -> 2")
            q["difficulty"] = 2
    tags = q.get("tags")
    if not isinstance(tags, list) or not tags:
        q["tags"] = []
    else:
        q["tags"] = [str(x) for x in tags][:4]
    if not q.get("explain"):
        q["explain"] = ""
    keep = {"type", "stem", "options", "answer", "alts", "explain", "difficulty", "tags",
            "code", "blanks", "answers", "reference", "scoring", "skeleton", "tests"}
    return {k: v for k, v in q.items() if k in keep}


def main():
    lectures = []
    for path in sorted(glob.glob(os.path.join(BANKS, "*.json"))):
        with io.open(path, encoding="utf-8") as fp:
            try:
                data = json.load(fp)
            except Exception as e:
                errors.append(f"{os.path.basename(path)}: JSON parse error: {e}")
                continue
        for L in data.get("lectures", []):
            lid = L.get("id")
            qs = []
            for i, q in enumerate(L.get("questions", [])):
                cq = check_q(lid, i, q)
                if cq:
                    qs.append(cq)
            cards = [
                {"term": str(c.get("term", "")).strip(), "def": str(c.get("def", "")).strip()}
                for c in L.get("flashcards", [])
                if str(c.get("term", "")).strip()
            ]
            pits = [str(p).strip() for p in L.get("pitfalls", []) if str(p).strip()]
            lectures.append({
                "id": int(lid),
                "title": str(L.get("title", f"第 {lid} 讲")),
                "questions": qs,
                "flashcards": cards,
                "pitfalls": pits,
            })
        print(f"{os.path.basename(path)}: ok")

    # merge duplicate lecture ids (shouldn't happen)
    by_id = {}
    for L in lectures:
        if L["id"] in by_id:
            warnings.append(f"duplicate lecture id {L['id']}, merging")
            prev = by_id[L["id"]]
            prev["questions"] += L["questions"]
            prev["flashcards"] += L["flashcards"]
            prev["pitfalls"] += L["pitfalls"]
        else:
            by_id[L["id"]] = L
    lectures = [by_id[k] for k in sorted(by_id)]

    # ---- banks2: 真题题型主观题（output / fillcode / debug），按讲合并 ----
    subj_count = 0
    for path in sorted(glob.glob(os.path.join(BANKS2, "subj*.json"))):
        with io.open(path, encoding="utf-8") as fp:
            try:
                data = json.load(fp)
            except Exception as e:
                errors.append(f"{os.path.basename(path)}: JSON parse error: {e}")
                continue
        for L in data.get("lectures", []):
            lid = int(L.get("id"))
            target = by_id.get(lid)
            if target is None:
                errors.append(f"{os.path.basename(path)}: lecture {lid} not found in objective banks")
                continue
            n0 = len(target["questions"])
            for i, q in enumerate(L.get("questions", [])):
                cq = check_q(lid, n0 + i, q)
                if cq:
                    target["questions"].append(cq)
                    subj_count += 1
        print(f"{os.path.basename(path)}: ok")

    # ---- banks2/pool.json: 跨讲简答与编程题池 ----
    pool = {"short": [], "program": []}
    pool_path = os.path.join(BANKS2, "pool.json")
    if os.path.exists(pool_path):
        with io.open(pool_path, encoding="utf-8") as fp:
            try:
                data = json.load(fp)
            except Exception as e:
                errors.append(f"pool.json: JSON parse error: {e}")
                data = {}
        src = (data or {}).get("pool", {})
        for i, q in enumerate(src.get("short", [])):
            cq = check_q("pool-short", i, q)
            if cq:
                pool["short"].append(cq)
        for i, q in enumerate(src.get("program", [])):
            cq = check_q("pool-program", i, q)
            if cq:
                pool["program"].append(cq)
        print(f"pool.json: ok (short={len(pool['short'])}, program={len(pool['program'])})")

    total_q = sum(len(L["questions"]) for L in lectures)
    total_f = sum(len(L["flashcards"]) for L in lectures)
    total_p = sum(len(L["pitfalls"]) for L in lectures)
    print(f"lectures={len(lectures)} questions={total_q} (subjective={subj_count}) flashcards={total_f} pitfalls={total_p} pool: short={len(pool['short'])} program={len(pool['program'])}")
    for L in lectures:
        kinds = {}
        for q in L["questions"]:
            kinds[q["type"]] = kinds.get(q["type"], 0) + 1
        print(f"  L{L['id']:02d} {L['title']}: {len(L['questions'])} q {kinds} / {len(L['flashcards'])} cards / {len(L['pitfalls'])} pitfalls")

    if warnings:
        print("\nWARNINGS:")
        for w in warnings[:40]:
            print(" -", w)
    if errors:
        print("\nERRORS:")
        for e in errors[:60]:
            print(" -", e)
        sys.exit(1)

    payload = {
        "meta": {"built": datetime.now().strftime("%Y-%m-%d %H:%M"), "course": "CS10002 Python 程序设计"},
        "lectures": lectures,
        "pool": pool,
    }
    with io.open(TEMPLATE, encoding="utf-8") as fp:
        tpl = fp.read()
    marker = "/*__DATA__*/"
    if marker not in tpl:
        print("template marker missing")
        sys.exit(1)
    injected = "window.__CS10002_DATA__ = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";"
    out = tpl.replace(marker, injected)
    os.makedirs(DIST, exist_ok=True)
    dest = os.path.join(DIST, "index.html")
    with io.open(dest, "w", encoding="utf-8") as fp:
        fp.write(out)
    print(f"\nwrote {dest} ({os.path.getsize(dest)} bytes)")

    sw = """/* cs10002-review offline shell */
var CACHE = 'cs10002-v1';
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(['./', './index.html']);
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  e.respondWith(
    fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        return hit || caches.match('./index.html');
      });
    })
  );
});
"""
    sw_dest = os.path.join(DIST, "sw.js")
    with io.open(sw_dest, "w", encoding="utf-8") as fp:
        fp.write(sw)
    print(f"wrote {sw_dest}")


if __name__ == "__main__":
    main()
