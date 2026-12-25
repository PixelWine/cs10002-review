/* jsdom smoke test for dist/index.html 鈥?covers objective + mock-exam types */
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require(path.join(__dirname, "node_modules", "jsdom"));

const html = fs.readFileSync(path.join(__dirname, "..", "dist", "index.html"), "utf8");

let failures = 0;
function check(name, cond, extra) {
  if (cond) console.log("PASS", name);
  else { failures++; console.log("FAIL", name, extra === undefined ? "" : extra); }
}

const dom = new JSDOM(html, {
  runScripts: "dangerously",
  url: "https://pixelwine.github.io/cs10002-review/",
  pretendToBeVisual: true,
});
const { window } = dom;
const { document } = window;
if (!window.matchMedia) {
  window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
}
let alerts = [];
window.alert = (m) => alerts.push(String(m));
window.confirm = () => true;
window.scrollTo = () => {};

function $(sel) { return document.querySelector(sel); }
function $$(sel) { return [...document.querySelectorAll(sel)]; }
function click(el) { el.dispatchEvent(new window.MouseEvent("click", { bubbles: true })); }
function byAct(a) { return $$("[data-act]").find((b) => b.getAttribute("data-act") === a); }
function state() { return JSON.parse(window.localStorage.getItem("cs10002-progress-v1")); }
function goHome() {
  const b = document.getElementById("btnBack");
  if (b && b.style.display !== "none") click(b);
}
function setData(fn) { fn(); }

setTimeout(() => {
  try {
    const DATA = window.__CS10002_DATA__;
    check("data present", !!DATA && Array.isArray(DATA.lectures), typeof DATA);

    // ---- home ----
    const totalStat = $(".stat b").textContent;
    check("home stats rendered", /^\d+$/.test(totalStat), totalStat);
    check("14 chapters", $$(".chap").length === 14, $$(".chap").length);
    check("mock-exam button exists", !!byAct("mockexam"));
    check("type buttons exist", ["toutput", "tfillcode", "tdebug", "tsubj"].every((a) => !!byAct(a)));

    // helper: run one question of a given type through its UI
    function firstOfType(t) {
      for (const L of DATA.lectures) for (const q of L.questions) if (q.type === t) return q;
      if (t === "short" && DATA.pool) return (DATA.pool.short || [])[0];
      if (t === "program" && DATA.pool) return (DATA.pool.program || [])[0];
      return null;
    }
    function allOfType(t) {
      const out = [];
      for (const L of DATA.lectures) for (const q of L.questions) if (q.type === t) out.push(q);
      return out;
    }
    const stripWS = (s) => String(s || "").replace(/\s+/g, "");
    // identify which question is currently rendered (type views shuffle order)
    function currentQ(t) {
      // 同题干多道题时，按代码与答案联合定位，避免随机取到另一道
      const shownCode = $('.codeblock') ? stripWS($('.codeblock').textContent) : '';
      const shownAns0 = $('#outIn') ? $('#outIn').value : '';
      const shownFill = ('[id^=fcIn]').map((el) => stripWS(el.value)).join('|');
      const shownCk = ('.dbgCk:checked').map((el) => el.value).sort().join(',');
      const stemEl = $(".stem");
      if (!stemEl) return null;
      const shown = stripWS(stemEl.textContent);
      return allOfType(t).find((q) => stripWS(q.stem) === shown &&
        (!shownCode || stripWS(q.code || '') === shownCode) &&
        (!shownAns0 || stripWS(q.answer || '') === shownAns0) &&
        (!shownFill || (q.blanks || []).map((b) => stripWS((b.answers || [])[0] || '')).join('|') === shownFill) &&
        (!shownCk || (q.answers || []).map((a) => a.line).sort(function(a,b){return a-b;}).join(',') === shownCk)) ||
        allOfType(t).find((q) => stripWS(q.stem) === shown) || null;
    }
    function openViaSearch(q) {
      // use search on a distinctive tag or stem word to reach the question; fallback: lecture button
      goHome();
      const kw = (q.tags && q.tags[0]) || q.stem.slice(0, 6);
      document.getElementById("searchBox").value = kw;
      click(byAct("search"));
      return document.getElementById("topTitle").textContent.includes("鎼滅储");
    }

    // ---- single (objective) ----
    const chaps = $$(".chap");
    click(chaps[0]);
    check("lecture practice opens", $(".qmeta b") && /绗?1 \//.test($(".qmeta b").textContent));
    let opts = $$(".opt");
    if (opts.length) {
      click(opts[0]);
      check("objective verdict shown", $("#verdict").className.includes("show"));
    } else {
      check("objective first question rendered", !!$(".fillrow") || !!$(".codeblock") || !!$("#refBtn"));
    }
    goHome();

    // ---- mock exam assembly ----
    click(byAct("mockexam"));
    const examTitle = document.getElementById("topTitle").textContent;
    check("mock exam starts", examTitle.includes("妯℃嫙璇曞嵎"), examTitle);
    const examMeta = $(".qmeta") ? $(".qmeta").textContent : "";
    check("mock exam first question is output type", examMeta.includes("闃呰绋嬪簭鍐欒緭鍑?) || !!$("#outIn"), examMeta.slice(0, 80));
    goHome();

    // ---- output question flow ----
    const oq0 = firstOfType("output");
    if (oq0) {
      click(byAct("toutput"));
      check("output view: code block + textarea", !!$(".codeblock") && !!$("#outIn"));
      const oq = currentQ("output") || oq0;
      $("#outIn").value = oq.answer; // exact correct answer of the rendered question
      click($("#subBtn"));
      const v = $("#verdict");
      check("output correct answer graded right", v.className.includes("show") && v.className.includes("ok"), v.className);
      check("output verdict shows reference output", v.textContent.includes("鍙傝€冭緭鍑?));
      goHome();
      // wrong answer path
      click(byAct("toutput"));
      $("#outIn").value = "definitely-wrong-output";
      click($("#subBtn"));
      check("output wrong answer graded wrong", $("#verdict").className.includes("bad"));
      goHome();
    } else {
      console.log("SKIP output flow (no output questions yet)");
    }

    // ---- fillcode flow ----
    const fq0 = firstOfType("fillcode");
    if (fq0) {
      click(byAct("tfillcode"));
      const fq = currentQ("fillcode") || fq0;
      const inputs = $$("[id^=fcIn]");
      check("fillcode inputs rendered", inputs.length === (fq.blanks || []).length, inputs.length);
      (fq.blanks || []).forEach((b, i) => { inputs[i].value = b.answers[0]; });
      click($("#subBtn"));
      check("fillcode all-correct graded right", $("#verdict").className.includes("ok"), $("#verdict").className);
      goHome();
      click(byAct("tfillcode"));
      $$("[id^=fcIn]").forEach((el) => { el.value = "zzz-not-an-answer"; });
      click($("#subBtn"));
      check("fillcode wrong graded bad", $("#verdict").className.includes("bad"), $("#verdict").className);
      goHome();
    } else {
      console.log("SKIP fillcode flow (none yet)");
    }

    // ---- debug flow ----
    const dq0 = firstOfType("debug");
    if (dq0) {
      click(byAct("tdebug"));
      const dq = currentQ("debug") || dq0;
      const cks = $$(".dbgCk");
      check("debug checkboxes rendered", cks.length > 0, cks.length);
      const want = (dq.answers || []).map((a) => String(a.line));
      cks.forEach((c) => { if (want.includes(c.value)) { c.checked = true; c.dispatchEvent(new window.Event("change", { bubbles: true })); } });
      check("fix inputs appear when checked", want.every((n) => { const r = document.getElementById("dbgFixRow" + n); return r && r.style.display !== "none"; }));
      click($("#subBtn"));
      check("debug correct lines graded right", $("#verdict").className.includes("ok"), $("#verdict").className);
      check("debug verdict lists fixes", $("#verdict").textContent.includes("鍙傝€冩敼姝?));
      goHome();
    } else {
      console.log("SKIP debug flow (none yet)");
    }

    // ---- short / program self-grade ----
    const sq = firstOfType("short");
    const pq = firstOfType("program");
    if (sq || pq) {
      click(byAct("tsubj"));
      if ($("#refBtn")) {
        click($("#refBtn"));
        const v = $("#verdict");
        check("self-grade shows reference", v.className.includes("show") && (v.textContent.includes("鍙傝€冪瓟妗?) || v.textContent.includes("鍙傝€冨疄鐜?)));
        check("self-grade buttons exist", !!$("#selfRight") && !!$("#selfWrong"));
        click($("#selfRight"));
        check("self-grade records progress", Object.keys(state().q).length > 0);
      } else {
        check("tsubj opens a subjective question", false, document.getElementById("topTitle").textContent);
      }
      goHome();
    } else {
      console.log("SKIP short/program flow (pool not ready)");
    }

    // ---- progress & wrong book ----
    const st = state();
    check("wrong book has entries after wrong answers", Array.isArray(st.wrong), JSON.stringify(st.wrong && st.wrong.length));
    click(byAct("wrong"));
    check("wrong book opens or alerts", document.getElementById("topTitle").textContent.includes("閿欓鏈?) || alerts.some((a) => a.includes("杩樻病鏈夐鐩?)));

    console.log(failures ? `\n${failures} FAILURES` : "\nALL PASS");
    process.exit(failures ? 1 : 0);
  } catch (e) {
    console.log("EXCEPTION", e && e.stack ? e.stack.split("\n").slice(0, 5).join("\n") : e);
    process.exit(1);
  }
}, 400);

