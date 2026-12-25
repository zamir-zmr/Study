const USE_AI = true; // false = check answers on the device only
const ANIMALS = [['cat','बिल्ली','🐱','म्याऊँ'],['dog','कुत्ता','🐶','भौं भौं'],['cow','गाय','🐮','माँ'],['lion','शेर','🦁','दहाड़'],['goat','बकरी','🐐','में में']]
  .map(([id,name,emoji,noise]) => ({ id, name, emoji, noise, soundPath: `/assets/sounds/${id}.mp3` }));
const ALIASES = {
  cat: ['cat','कैट','केट','बिल्ली','बिल्ले','बिलाव','billi'],
  dog: ['dog','डॉग','डाग','डोग','कुत्ता','कुत्ते','कुत्ती','पपी','kutta'],
  cow: ['cow','काउ','काऊ','गाय','गाये','गाए','गइया','गैया','गऊ','गौ','gay','gaay'],
  lion: ['lion','लायन','लाइन','शेर','सिंह','sher'],
  goat: ['goat','गोट','बकरी','बकरा','बकरे','bakri','bakra']
};
const QUESTION = 'यह किस जानवर की आवाज़ है?';
const $ = id => document.getElementById(id);
let keyIndex = 1;
try { const saved = Number(localStorage.getItem('geminiKey')); if (saved >= 1 && saved <= 10) keyIndex = saved; } catch {}
$('keyBtn').textContent = `🔑 ${keyIndex}`;
for (let n = 1; n <= 10; n++) {
  const item = document.createElement('button');
  item.textContent = `Gemini ${n}`;
  item.className = n === keyIndex ? 'on' : '';
  item.onclick = () => {
    keyIndex = n; $('keyBtn').textContent = `🔑 ${n}`; $('menu').open = false;
    try { localStorage.setItem('geminiKey', n); location.reload(); } catch {}
  };
  $('keys').append(item);
}
document.addEventListener('click', e => { if (!$('menu').contains(e.target)) $('menu').open = false; });
const audio = new Audio(), blobs = {};
const live = { ready: false };
let i = Math.floor(Math.random() * ANIMALS.length), stars = 0, busy = false, solved = false, rec = null;

ANIMALS.forEach(async a => {
  try { const r = await fetch(a.soundPath); if (r.ok) blobs[a.id] = URL.createObjectURL(await r.blob()); } catch {}
});

function say(text, force) {
  if ((live.ready && !force) || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'hi-IN'; u.pitch = 1.3; u.rate = .9;
  speechSynthesis.speak(u);
}
const bounce = on => $('stage').classList.toggle('playing', on);
function play() {
  clearTimeout(idle);
  rec?.abort(); speechSynthesis?.cancel();
  const a = ANIMALS[i];
  const ask = () => {
    if (solved) return;
    const question = late ? 'आपने अभी तक जवाब नहीं दिया। ध्यान से सुनो, यह किसकी आवाज़ है?' : QUESTION;
    late = false; $('msg').textContent = question;
    live.ready ? live.round(question) : say(question);
    waitForAnswer();
  };
  const fallback = () => { bounce(false); say(a.noise, true); setTimeout(ask, 1500); };
  audio.onended = () => { bounce(false); ask(); };
  audio.src = blobs[a.id] || a.soundPath;
  bounce(true);
  audio.play().catch(fallback);
}
function localCheck(text) {
  const words = text.toLowerCase().split(/[\s,.!?।]+/);
  return { isCorrect: ALIASES[ANIMALS[i].id].some(w => words.includes(w)) };
}
let timer, idle, late = false, reminders = 0;
// after 10 quiet seconds, replay the sound and ask again (3 times at most)
function waitForAnswer() {
  clearTimeout(idle);
  let quiet = 0;
  const tick = () => {
    if (solved || reminders >= 3) return;
    const active = !audio.paused || window.speechSynthesis?.speaking || live.talking?.() || busy || rec || Date.now() - (live.lastHeard || 0) < 4000;
    quiet = active ? 0 : quiet + 1;
    if (quiet < 10) return idle = setTimeout(tick, 1000);
    late = true; reminders++; play();
  };
  idle = setTimeout(tick, 1000);
}
function next() {
  clearTimeout(timer); late = false; reminders = 0;
  i = (i + 1 + Math.floor(Math.random() * (ANIMALS.length - 1))) % ANIMALS.length;
  round(); play();
}
const saidName = text => ANIMALS.find(a => ALIASES[a.id].some(w => text.toLowerCase().includes(w)))?.name;
function finish(right, said, unknown) {
  solved = true; clearTimeout(idle);
  const a = ANIMALS[i];
  $('face').textContent = a.emoji;
  $('next').hidden = false;
  if (right) win();
  $('msg').textContent = unknown ? `कोई बात नहीं। यह ${a.name} की आवाज़ है।` : right ? `शाबाश! सही जवाब, यह ${a.name} है।` : `नहीं, यह ${said ? said + ' नहीं, ' : ''}${a.name} की आवाज़ है।`;
  let tries = 0;
  const wait = () => {
    const talking = window.speechSynthesis?.speaking || live.talking?.() || !audio.paused;
    if (talking && ++tries < 30) timer = setTimeout(wait, 500); else next();
  };
  clearTimeout(timer); timer = setTimeout(wait, 4000);
}
async function check(text) {
  if (/फिर से|दोबारा|सुनाओ|सुनाई नहीं|again|repeat/i.test(text)) return play();
  if (busy || solved || !text.trim()) return;
  if (/मालूम नहीं|पता नहीं|नहीं पता|नहीं मालूम|don't know/i.test(text)) {
    finish(false, null, true);
    return live.ready ? live.tell(`बच्चे को मालूम नहीं। यह ${ANIMALS[i].name} की आवाज़ है, हिंदी में समझाओ। कोई tool मत चलाओ।`) : say($('msg').textContent);
  }
  if (live.ready) {
    const { isCorrect } = localCheck(text);
    finish(isCorrect, saidName(text) || text);
    return live.tell(`बच्चे ने "${text}" चुना। जवाब ${isCorrect ? 'सही' : 'गलत'} है, जानवर ${ANIMALS[i].name} था। हिंदी में बताओ। कोई tool मत चलाओ।`);
  }
  busy = true; audio.pause(); bounce(false);
  $('msg').textContent = 'सोच रहा हूँ… 🤔';
  let out = localCheck(text);
  // exact matches need no AI call
  if (USE_AI && !out.isCorrect && navigator.onLine) {
    try {
      const r = await fetch('/api/gemini', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedAnimal: ANIMALS[i].id, spokenText: text.slice(0, 100), language: 'hi-IN', keyIndex }),
        signal: AbortSignal.timeout(10000) });
      if (r.ok) out = await r.json();
    } catch {}
  }
  busy = false;
  finish(out.isCorrect, saidName(text) || text);
  say($('msg').textContent);
}
function win() {
  $('stars').textContent = ++stars;
  for (let n = 0; n < 24; n++) {
    const s = document.createElement('span');
    s.className = 'confetti'; s.textContent = n % 2 ? '⭐' : '🎉';
    s.style.left = Math.random() * 95 + 'vw';
    s.style.animationDelay = Math.random() * .5 + 's';
    document.body.append(s); setTimeout(() => s.remove(), 2500);
  }
}
function round() {
  solved = false; $('face').textContent = ANIMALS[i].emoji; $('next').hidden = true;
  $('msg').textContent = QUESTION;
}
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
$('mic').onclick = () => {
  if (live.ready) return $('msg').textContent = 'मैं सुन रहा हूँ, बोलिए!';
  if (rec) return rec.stop();
  if (!SR) return $('msg').textContent = 'यहाँ माइक नहीं है। चित्र दबाइए!';
  audio.pause(); bounce(false); speechSynthesis?.cancel();
  rec = new SR(); rec.lang = 'hi-IN';
  rec.onresult = e => check(e.results[0][0].transcript);
  rec.onerror = () => $('msg').textContent = 'सुनाई नहीं दिया। फिर बोलिए या चित्र दबाइए।';
  rec.onend = () => { $('mic').classList.remove('listening'); rec = null; };
  $('mic').classList.add('listening'); $('msg').textContent = 'सुन रहा हूँ…';
  rec.start();
};
ANIMALS.forEach(a => {
  const b = document.createElement('button');
  b.textContent = a.emoji; b.setAttribute('aria-label', a.name);
  b.onclick = () => check(a.id);
  $('choices').append(b);
});
$('play').onclick = play;
$('next').onclick = () => { if (!busy) next(); };
$('typed').onkeydown = e => { if (e.key === 'Enter') { check(e.target.value); e.target.value = ''; } };
round();
