const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require(path.join(__dirname, 'node_modules', 'jsdom'));
const html = fs.readFileSync(path.join(__dirname, '..', 'dist', 'index.html'), 'utf8');
const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://pixelwine.github.io/cs10002-review/', pretendToBeVisual: true });
const { window } = dom; const { document } = window;
if (!window.matchMedia) window.matchMedia = () => ({matches:false,addListener(){},removeListener(){},addEventListener(){},removeEventListener(){}});
let alerts=[]; window.alert=m=>alerts.push(String(m)); window.confirm=()=>true; window.scrollTo=()=>{};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const click=el=>el.dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
const key=(k,target)=> (target||document).dispatchEvent(new window.KeyboardEvent('keydown',{key:k,bubbles:true,cancelable:true}));
const byAct=a=>$$('[data-act]').find(b=>b.getAttribute('data-act')===a);
let fail=0;
function check(name,cond,extra){ console.log((cond?'PASS':'FAIL')+' '+name+(cond?'':'  '+(extra||''))); if(!cond) fail++; }
function state(){return JSON.parse(window.localStorage.getItem('cs10002-progress-v1')||'{}');}
function home(){ const b=document.getElementById('btnBack'); if(b&&b.style.display!=='none') click(b); }
setTimeout(()=>{
  try {
    const DATA=window.__CS10002_DATA__;
    // find a lecture whose first question is single
    const L=DATA.lectures.find(l=>l.questions[0]&&l.questions[0].type==='single');
    check('found lecture starting with single', !!L, L&&L.id);
    click($$('[data-act="lect"]').find(b=>+b.getAttribute('data-id')===L.id));
    const q0=L.questions[0];
    const opts=$$('#opts .opt');
    check('4 options rendered', opts.length===4, opts.length);
    check('option letters A-D', opts.map(o=>o.querySelector('.key').textContent).join('')==='ABCD');
    // press the correct letter
    const correct='ABCD'[q0.answer];
    key(correct);
    const v=$('#verdict');
    check('press '+correct+' grades immediately', v.className.includes('show')&&v.className.includes('ok'), v.className+' | '+v.textContent.slice(0,80));
    check('progress recorded', (state().q||{})[q0.id] && state().q[q0.id].lastRight===true, JSON.stringify((state().q||{})[q0.id]));
    check('options disabled after grading', $$('#opts .opt').every(o=>o.disabled));
    key(correct); // no double grading
    check('no double grading on repeat key', state().q[q0.id].right===1, JSON.stringify(state().q[q0.id]));
    // Enter -> next question
    const before=$('.qmeta').textContent;
    key('Enter');
    check('Enter advances to next question', $('.qmeta').textContent!==before, $('.qmeta').textContent.slice(0,60));
    // find single question again if next isn't single
    let guard=0;
    while ($('#opts') && $$('#opts .opt').length===2 && guard++<10) { click($('#navSkip')); }
    home();
    // second lecture / wrong option via numeric 1-4
    click($$('[data-act="lect"]').find(b=>+b.getAttribute('data-id')===L.id));
    const opts2=$$('#opts .opt');
    const wrongIdx=[0,1,2,3].find(i=>i!==q0.answer);
    key(String(wrongIdx+1));
    check('numeric '+(wrongIdx+1)+' also grades', $('#verdict').className.includes('show'), $('#verdict').className);
    check('wrong answer recorded', state().q[q0.id].lastRight===false && state().wrong.includes(q0.id));
    check('wrong option highlighted', opts2[wrongIdx].classList.contains('wrong'));
    home();
    // judge: T/F & 1/2
    const LJ=DATA.lectures.find(l=>l.questions.some(q=>q.type==='judge'));
    const jq=LJ.questions.find(q=>q.type==='judge');
    // start via mock exam? simpler: use search with unique stem substring? Instead directly call byAct('allseq') and skip until judge is too slow.
    // Use flash keyboard test
    click(byAct('flash'));
    check('flash view open', !!$('#flashCard'));
    key(' ');
    check('Space flips card', $('#flashCard').classList.contains('flipped'));
    const before2=$('.qmeta').textContent;
    key('1');
    check('1 marks know & advances', $('.qmeta').textContent!==before2, $('.qmeta').textContent.slice(0,60));
    // search input should not trigger option shortcuts
    home();
    const sb=$('#searchBox'); sb.focus();
    key('a', sb);
    check('typing A in search box does not start practice', !$('#opts'), document.getElementById('topTitle').textContent);
  } catch(e) { fail++; console.log('ERROR', e.stack); }
  console.log('KEYBOARD TEST: '+(fail?fail+' FAILURES':'ALL PASS'));
  process.exit(fail?1:0);
}, 300);
