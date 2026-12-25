const USE_AI = true; // false = check answers on the device only
const ANIMALS = [['cat','Cat','🐱','Meow'],['dog','Dog','🐶','Woof woof'],['cow','Cow','🐮','Moo'],['lion','Lion','🦁','Roar'],['duck','Duck','🦆','Quack quack']]
  .map(([id,name,emoji,noise]) => ({ id, name, emoji, noise, soundPath: `/assets/sounds/${id}.mp3` }));
const $ = id => document.getElementById(id);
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
  u.lang = 'en-US'; u.pitch = 1.3; u.rate = .9;
  speechSynthesis.speak(u);
}
const bounce = on => $('stage').classList.toggle('playing', on);
function play() {
  rec?.abort(); speechSynthesis?.cancel();
  const a = ANIMALS[i];
  const fallback = () => { bounce(false); say(a.noise, true); };
  audio.onended = () => bounce(false);
  audio.src = blobs[a.id] || a.soundPath;
  bounce(true);
  audio.play().catch(fallback);
}
function localCheck(text) {
  const right = text.toLowerCase().split(/\W+/).includes(ANIMALS[i].id);
  return { isCorrect: right, encouragement: right ? 'Yay! You got it!' : 'Good try!', hint: right ? '' : 'Listen to the sound once more.' };
}
async function check(text) {
  if (busy || solved || !text.trim()) return;
  if (live.ready) {
    const out = localCheck(text);
    $('msg').textContent = out.encouragement;
    if (out.isCorrect) win();
    return live.tell(`The child tapped "${text}". That is ${out.isCorrect ? 'correct' : 'wrong'}. Respond without calling any tool.`);
  }
  busy = true; audio.pause(); bounce(false);
  $('msg').textContent = 'Thinking… 🤔';
  let out = localCheck(text);
  // exact matches need no AI call
  if (USE_AI && !out.isCorrect && navigator.onLine) {
    try {
      const r = await fetch('/api/gemini', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedAnimal: ANIMALS[i].id, spokenText: text.slice(0, 100), language: 'en-US' }),
        signal: AbortSignal.timeout(10000) });
      if (r.ok) out = await r.json();
    } catch {}
  }
  const line = `${out.encouragement} ${out.isCorrect ? '' : out.hint}`;
  $('msg').textContent = line; say(line);
  if (out.isCorrect) win();
  busy = false;
}
function win() {
  solved = true;
  $('stars').textContent = ++stars;
  $('face').textContent = ANIMALS[i].emoji;
  $('next').hidden = false;
  for (let n = 0; n < 24; n++) {
    const s = document.createElement('span');
    s.className = 'confetti'; s.textContent = n % 2 ? '⭐' : '🎉';
    s.style.left = Math.random() * 95 + 'vw';
    s.style.animationDelay = Math.random() * .5 + 's';
    document.body.append(s); setTimeout(() => s.remove(), 2500);
  }
}
function round() {
  solved = false; $('face').textContent = '❓'; $('next').hidden = true;
  $('msg').textContent = 'Who makes this sound?';
}
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
$('mic').onclick = () => {
  if (live.ready) return $('msg').textContent = 'I am listening. Just speak!';
  if (rec) return rec.stop();
  if (!SR) return $('msg').textContent = 'No microphone here. Tap a picture!';
  audio.pause(); bounce(false); speechSynthesis?.cancel();
  rec = new SR(); rec.lang = 'en-US';
  rec.onresult = e => check(e.results[0][0].transcript);
  rec.onerror = () => $('msg').textContent = "I didn't hear you. Try again or tap a picture.";
  rec.onend = () => { $('mic').classList.remove('listening'); rec = null; };
  $('mic').classList.add('listening'); $('msg').textContent = 'Listening…';
  rec.start();
};
ANIMALS.forEach(a => {
  const b = document.createElement('button');
  b.textContent = a.emoji; b.setAttribute('aria-label', a.name);
  b.onclick = () => check(a.id);
  $('choices').append(b);
});
$('play').onclick = play;
$('next').onclick = () => { if (busy) return; i = (i + 1 + Math.floor(Math.random() * (ANIMALS.length - 1))) % ANIMALS.length; round(); play(); if (live.ready) live.round(); };
$('typed').onkeydown = e => { if (e.key === 'Enter') { check(e.target.value); e.target.value = ''; } };
round();
