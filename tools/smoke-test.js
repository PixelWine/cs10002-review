/* jsdom smoke test for dist/index.html */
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

// matchMedia shim (jsdom lacks it)
if (!window.matchMedia) {
  window.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
}
let alerts = [];
window.alert = (m) => alerts.push(String(m));
window.confirm = () => true;

function $(sel) { return document.querySelector(sel); }
function $$(sel) { return [...document.querySelectorAll(sel)]; }
function click(el) {
  el.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
}

// wait a tick for scripts
setTimeout(() => {
  try {
    // 1. Home renders
    check("stats total = 675", $(".stat b") && $(".stat b").textContent === "675", $(".stat b") && $(".stat b").textContent);
    const chaps = $$(".chap");
    check("14 chapter buttons", chaps.length === 14, chaps.length);
    check("toolbar buttons", $$("[data-act]").length >= 9);

    // 2. Enter lecture 5 practice
    const l5 = chaps.find((c) => c.getAttribute("data-id") === "5");
    click(l5);
    check("practice title", document.getElementById("topTitle").textContent.includes("第 5 讲"), document.getElementById("topTitle").textContent);
    let opts = $$(".opt");
    const q1type = opts.length === 2 ? "judge" : opts.length === 4 ? "single" : ($(".fillrow") ? "fill" : "unknown");
    check("first question rendered", q1type !== "unknown", q1type);

    // answer it (deliberately pick each option to find behavior)
    if (q1type === "single" || q1type === "judge") {
      click(opts[0]);
      const v = document.getElementById("verdict");
      check("verdict shown after answer", v && v.className.includes("show"), v && v.className);
      check("verdict has explain/answer text", v && v.textContent.includes("正确答案"));
      const state = JSON.parse(window.localStorage.getItem("cs10002-progress-v1"));
      const answered = Object.keys(state.q).length === 1;
      check("progress saved to localStorage", answered, JSON.stringify(Object.keys(state.q)));
      const wrongCount = state.wrong.length;
      const verdictOk = v.className.includes("ok");
      check("wrong book consistent with verdict", verdictOk ? wrongCount === 0 : wrongCount === 1, `ok=${verdictOk} wrong=${wrongCount}`);
    } else {
      const inp = document.getElementById("fillIn");
      inp.value = "___definitely_wrong___";
      click(document.getElementById("fillBtn"));
      const v = document.getElementById("verdict");
      check("fill verdict shown", v && v.className.includes("show") && v.className.includes("bad"));
    }

    // 3. Next question navigation
    click(document.getElementById("navNext"));
    check("moved to question 2", document.querySelector(".qmeta b").textContent.includes("2 /"), $(".qmeta b").textContent);

    // 4. Back home, open flashcards
    click(document.getElementById("btnBack"));
    check("back to home", $$(".chap").length === 14);
    click($$("[data-act]").find((b) => b.getAttribute("data-act") === "flash"));
    check("flash card rendered", !!$(".flash .term"), $(".flash .term") && $(".flash .term").textContent.slice(0, 30));
    click($(".flash"));
    check("flash flips", $(".flash").className.includes("flipped"));
    click(document.getElementById("fKnow"));
    const st2 = JSON.parse(window.localStorage.getItem("cs10002-progress-v1"));
    check("flash progress saved", Object.values(st2.flash).some((f) => f.know === 1), JSON.stringify(st2.flash));

    // 5. Back home, open pitfalls
    click(document.getElementById("btnBack"));
    click($$("[data-act]").find((b) => b.getAttribute("data-act") === "pit"));
    check("pitfall items rendered", $$(".pit").length === 70, $$(".pit").length);

    // 6. Search
    click(document.getElementById("btnBack"));
    document.getElementById("searchBox").value = "列表";
    click($$("[data-act]").find((b) => b.getAttribute("data-act") === "search"));
    check("search starts practice", document.getElementById("topTitle").textContent.includes("搜索"), document.getElementById("topTitle").textContent);

    // 7. Theme toggle
    click(document.getElementById("btnBack"));
    const before = document.documentElement.getAttribute("data-theme");
    click(document.getElementById("btnTheme"));
    const after = document.documentElement.getAttribute("data-theme");
    check("theme toggles", before !== after, `${before} -> ${after}`);

    // 8. Wrong-book view
    click($$("[data-act]").find((b) => b.getAttribute("data-act") === "wrong"));
    const st3 = JSON.parse(window.localStorage.getItem("cs10002-progress-v1"));
    if (st3.wrong.length) {
      check("wrong book opens", document.getElementById("topTitle").textContent.includes("错题本"));
    } else {
      check("wrong book empty -> alert", alerts.some((a) => a.includes("还没有题目")), JSON.stringify(alerts));
    }

    console.log(failures ? `\n${failures} FAILURES` : "\nALL PASS");
    process.exit(failures ? 1 : 0);
  } catch (e) {
    console.log("EXCEPTION", e && e.stack ? e.stack.split("\n").slice(0, 4).join("\n") : e);
    process.exit(1);
  }
}, 300);
