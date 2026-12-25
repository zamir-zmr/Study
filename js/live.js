const MODELS = ['models/gemini-4-live', 'models/gemini-live-1']; // second is tried if the first fails
const PROMPT = `You are a cheerful host of an animal sound guessing game for a small child. Speak simple English, one or two short sentences. Messages in [brackets] come from the app, not the child. Never say the animal's name before it is guessed. When the child guesses, call report_answer, then praise a right answer or gently correct a wrong one with a playful hint.`;
let ws, micCtx, outCtx, stream, nextAt = 0;
const send = o => ws?.readyState === 1 && ws.send(JSON.stringify(o));
live.tell = text => send({ realtimeInput: { text: `[${text}]` } });
live.round = () => live.tell(`New round. The hidden animal is ${ANIMALS[i].id}. Its sound is playing now. Ask the child who it is.`);

function speak(b64) {
  const raw = atob(b64), n = raw.length / 2, buf = outCtx.createBuffer(1, n, 24000), out = buf.getChannelData(0);
  for (let k = 0; k < n; k++) {
    const v = raw.charCodeAt(2 * k) | (raw.charCodeAt(2 * k + 1) << 8);
    out[k] = (v > 32767 ? v - 65536 : v) / 32768;
  }
  const src = outCtx.createBufferSource();
  src.buffer = buf; src.connect(outCtx.destination);
  nextAt = Math.max(nextAt, outCtx.currentTime);
  src.start(nextAt); nextAt += buf.duration;
}
function listen() {
  const node = micCtx.createScriptProcessor(4096, 1, 1);
  node.onaudioprocess = e => {
    // don't let the app hear its own sounds
    if (!live.ready || !audio.paused || outCtx.currentTime < nextAt + .3) return;
    const f = e.inputBuffer.getChannelData(0), pcm = new Int16Array(f.length);
    f.forEach((v, k) => pcm[k] = Math.max(-1, Math.min(1, v)) * 32767);
    send({ realtimeInput: { audio: { data: btoa(String.fromCharCode(...new Uint8Array(pcm.buffer))), mimeType: 'audio/pcm;rate=16000' } } });
  };
  micCtx.createMediaStreamSource(stream).connect(node);
  node.connect(micCtx.destination);
}
function stop(message) {
  live.ready = false; ws = null;
  stream?.getTracks().forEach(t => t.stop());
  micCtx?.close(); outCtx?.close(); micCtx = outCtx = null;
  $('msg').textContent = message;
  $('start').hidden = false;
}
function onMessage(m) {
  if (m.setupComplete) { live.ready = true; $('msg').textContent = 'Speak now! I am listening.'; listen(); play(); live.round(); }
  for (const p of m.serverContent?.modelTurn?.parts || []) if (p.inlineData) speak(p.inlineData.data);
  for (const c of m.toolCall?.functionCalls || []) {
    if (c.args.isCorrect && !solved) win();
    send({ toolResponse: { functionResponses: [{ id: c.id, name: c.name, response: { ok: true } }] } });
  }
}
async function connect(n) {
  $('msg').textContent = 'Connecting… please wait.';
    const r = await fetch('/api/token', { method: 'POST' });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`token ${r.status}: ${data.detail || data.error || 'no detail'}`);
    const { token } = data;
    const sock = ws = new WebSocket(`wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${token}`);
    sock.binaryType = 'arraybuffer';
    sock.onopen = () => send({ setup: {
      model: MODELS[n],
      realtimeInputConfig: { automaticActivityDetection: { silenceDurationMs: 2000 } }, generationConfig: { responseModalities: ['AUDIO'] },
      systemInstruction: { parts: [{ text: PROMPT }] },
      tools: [{ functionDeclarations: [{ name: 'report_answer', description: "Record the child's guess",
        parameters: { type: 'OBJECT', properties: { isCorrect: { type: 'BOOLEAN' } }, required: ['isCorrect'] } }] }]
    } });
    sock.onmessage = e => onMessage(JSON.parse(typeof e.data === 'string' ? e.data : new TextDecoder().decode(e.data)));
    sock.onclose = e => {
      if (ws !== sock) return;
      if (!live.ready && n + 1 < MODELS.length) return connect(n + 1).catch(x => stop(`Voice error: ${x.message}`));
      stop(`Voice stopped (${e.code} ${e.reason || 'no reason'}). Tap Start, or tap a picture.`);
    };
}
async function startLive() {
  $('start').hidden = true;
  try {
    micCtx = new AudioContext({ sampleRate: 16000 }); outCtx = new AudioContext();
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    await Promise.race([Promise.all([micCtx.resume(), outCtx.resume()]), new Promise((_, no) => setTimeout(() => no(new Error('tap')), 800))]);
    await connect(0);
  } catch (e) {
    stop(e.name === 'NotAllowedError' ? 'Ask a grown-up to allow the microphone, then tap Start.' : e.message === 'tap' ? 'Tap Start to talk.' : `Voice error: ${e.message}. Tap a picture to play.`);
  }
}
$('start').onclick = startLive;
if (USE_AI) startLive();
