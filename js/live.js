const MODELS = ['models/gemini-4-live', 'models/gemini-live-1']; // second is tried if the first fails
const PROMPT = `RESPOND IN HINDI. YOU MUST RESPOND UNMISTAKABLY IN HINDI. Never speak English, even if the child says an English word.
तुम छोटे बच्चे के लिए जानवरों की आवाज़ पहचानने वाले खेल के खुशमिज़ाज मेज़बान हो। हमेशा सिर्फ़ आसान हिंदी में, एक-दो छोटे वाक्य बोलो। [कोष्ठक] वाले संदेश ऐप भेजता है, बच्चा नहीं। जवाब से पहले जानवर का नाम मत बताओ। बच्चा जवाब दे तो report_answer चलाओ, फिर बताओ कि जवाब सही है या गलत और जानवर का नाम बताओ। अगला सवाल खुद मत पूछो, ऐप अगली आवाज़ चलाएगा।`;
let ws, micCtx, outCtx, stream, nextAt = 0;
const send = o => ws?.readyState === 1 && ws.send(JSON.stringify(o));
live.tell = text => send({ realtimeInput: { text: `[${text}]` } });
live.round = () => live.tell(`छिपा जानवर ${ANIMALS[i].name} है। उसकी आवाज़ अभी बजी है। हिंदी में पूछो: ${QUESTION}`);
live.talking = () => !!outCtx && outCtx.currentTime < nextAt + .5;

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
  if (m.setupComplete) { live.ready = true; $('msg').textContent = 'बोलिए! मैं सुन रहा हूँ।'; listen(); play(); }
  for (const p of m.serverContent?.modelTurn?.parts || []) if (p.inlineData) speak(p.inlineData.data);
  for (const c of m.toolCall?.functionCalls || []) {
    if (!solved) finish(c.args.isCorrect);
    send({ toolResponse: { functionResponses: [{ id: c.id, name: c.name, response: { ok: true } }] } });
  }
}
async function connect(n) {
  $('msg').textContent = 'जुड़ रहा है… रुकिए।';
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
      stop(`आवाज़ बंद हुई (${e.code} ${e.reason || 'no reason'}). "बात शुरू करो" दबाइए या चित्र दबाइए।`);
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
    stop(e.name === 'NotAllowedError' ? 'बड़ों से माइक की अनुमति दिलवाइए, फिर "बात शुरू करो" दबाइए।' : e.message === 'tap' ? 'बात करने के लिए "बात शुरू करो" दबाइए।' : `Voice error: ${e.message}. चित्र दबाकर खेलिए।`);
  }
}
$('start').onclick = startLive;
if (USE_AI) startLive();
