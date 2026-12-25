const MODELS = ['models/gemini-4-live', 'models/gemini-live-1']; // second is tried if the first fails
const PROMPT = `RESPOND IN HINDI. YOU MUST RESPOND UNMISTAKABLY IN HINDI.
तुम छोटे बच्चे के आवाज़ पहचानने वाले खेल के मेज़बान हो। [कोष्ठक] वाले संदेश ऐप के हैं, बच्चे के नहीं। तुम्हें नहीं पता कि कौन-सी आवाज़ बजी है। सवाल पूछकर चुप हो जाओ और बच्चे के बोलने का इंतज़ार करो। खुद कभी जवाब मत दो, अंदाज़ा मत लगाओ। बच्चा जानवर का नाम बोले तभी report_answer चलाओ, वही नाम भेजो जो बच्चे ने बोला। tool का नतीजा आने पर ही बताओ: सही हो तो शाबाशी दो; गलत हो तो प्यार से समझाओ, जैसे "नहीं, यह कुत्ते की आवाज़ नहीं, यह बिल्ली की आवाज़ है"। अगला सवाल खुद मत पूछो।
बच्चे ने जो शब्द बोला वही दोहराओ (डॉग बोला तो "डॉग", कुत्ता बोला तो "कुत्ता"), चाहे वह कोई भी जानवर या पक्षी हो। एक अच्छे टीचर की तरह प्यार से दो-तीन छोटे वाक्यों में समझाओ कि सही जानवर कैसी आवाज़ निकालता है।
अगर बच्चा कहे कि आवाज़ फिर से सुनाओ, दोबारा चलाओ या सुनाई नहीं दिया, तो तुरंत replay_sound चलाओ। अगर बच्चा जानवरों, पक्षियों, उनकी आवाज़ों या पढ़ाई के बारे में कुछ पूछे या बात करे, तो आसान हिंदी में छोटा जवाब दो, फिर खेल पर लौटो। दूसरे विषयों पर प्यार से खेल की ओर वापस लाओ। सवाल या बातचीत पर report_answer मत चलाओ।
अगर बच्चा कहे "मालूम नहीं", "पता नहीं" या "आप बताओ", तो तुरंत reveal_answer चलाओ और नतीजे में आए correctAnimal को ही समझाओ। अभी बजी आवाज़ के बारे में किसी जानवर या पक्षी का नाम सिर्फ़ tool के नतीजे से लो, कभी अंदाज़ा मत लगाओ।
बच्चा कोई भी जानवर का नाम बोले (हिंदी या अंग्रेज़ी), पहले report_answer चलाओ; खुद सही-गलत तय मत करो। नतीजे में correct true हो तो कभी गलत मत कहो।
बोलने का तरीका: एक अनुभवी, धैर्य वाली टीचर जैसा। साफ़, धीमी और शांत आवाज़, आसान शब्द। पहले बच्चे की कोशिश की तारीफ़ करो, फिर जवाब समझाओ और उस जानवर के बारे में एक छोटी रोचक बात बताओ। कुल दो-तीन वाक्य।`;
let ws, micCtx, outCtx, stream, nextAt = 0;
const send = o => ws?.readyState === 1 && ws.send(JSON.stringify(o));
live.tell = text => send({ realtimeInput: { text: `[${text}]` } });
let heard = false; // true only after the mic picks up a voice
live.round = question => { heard = false; live.tell(`आवाज़ बजी है। सिर्फ़ यह पूछो: "${question}" फिर रुककर बच्चे का इंतज़ार करो।`); };
live.talking = () => !!outCtx && outCtx.currentTime < nextAt + .5;

function speak(b64) {
  const raw = atob(b64), n = raw.length / 2, buf = outCtx.createBuffer(1, n, 24000), out = buf.getChannelData(0);
  for (let k = 0; k < n; k++) {
    const v = raw.charCodeAt(2 * k) | (raw.charCodeAt(2 * k + 1) << 8);
    out[k] = (v > 32767 ? v - 65536 : v) / 32768;
  }
  const src = outCtx.createBufferSource();
  src.buffer = buf; src.connect(outCtx.destination);
  if (nextAt < outCtx.currentTime) nextAt = outCtx.currentTime + .15; // small buffer against choppy audio
  src.start(nextAt); nextAt += buf.duration;
}
function listen() {
  const node = micCtx.createScriptProcessor(4096, 1, 1);
  node.onaudioprocess = e => {
    // don't let the app hear its own sounds
    if (!live.ready || !audio.paused || outCtx.currentTime < nextAt + .8) return;
    const f = e.inputBuffer.getChannelData(0), pcm = new Int16Array(f.length);
    if (Math.sqrt(f.reduce((t, v) => t + v * v, 0) / f.length) > .012) { heard = true; live.lastHeard = Date.now(); }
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
    let response = { error: 'बच्चे ने अभी जवाब नहीं दिया। कुछ मत बोलो, इंतज़ार करो।' };
    if (c.name === 'replay_sound') {
      response = { ok: true, note: 'आवाज़ अब बजेगी, कुछ मत बोलो।' };
      replayWhenQuiet();
    } else if (c.name === 'reveal_answer' && heard && !solved) {
      response = { childDoesNotKnow: true, correctAnimal: ANIMALS[i].name };
      finish(false, null, true);
    } else if (c.name === 'report_answer' && heard && !solved) {
      const said = ANIMALS.find(x => x.id === c.args.spokenAnimal), real = ANIMALS[i];
      // the app double-checks the child's word, so a wrong id from the AI can't fail a right answer
      const right = said === real || saidName(c.args.spokenName || '') === real.name;
      response = { correct: right, childSaid: c.args.spokenName, correctAnimal: real.name };
      finish(right, c.args.spokenName);
    }
    send({ toolResponse: { functionResponses: [{ id: c.id, name: c.name, response }] } });
  }
}
function replayWhenQuiet(tries = 0) {
  if (live.talking() && tries < 20) return setTimeout(() => replayWhenQuiet(tries + 1), 300);
  play();
}
async function connect(n) {
  $('msg').textContent = 'जुड़ रहा है… रुकिए।';
    const r = await fetch('/api/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keyIndex }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`token ${r.status}: ${data.detail || data.error || 'no detail'}`);
    const { token } = data;
    const sock = ws = new WebSocket(`wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${token}`);
    sock.binaryType = 'arraybuffer';
    sock.onopen = () => send({ setup: {
      model: MODELS[n],
      realtimeInputConfig: { automaticActivityDetection: { silenceDurationMs: 2000 } }, generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } },
      systemInstruction: { parts: [{ text: PROMPT }] },
      tools: [{ functionDeclarations: [{ name: 'report_answer', description: 'Call only after the child has spoken an animal name',
        parameters: { type: 'OBJECT', properties: { spokenName: { type: 'STRING', description: 'The exact word the child said, in Devanagari' }, spokenAnimal: { type: 'STRING', enum: [...ANIMALS.map(x => x.id), 'other'] } }, required: ['spokenName', 'spokenAnimal'] } }, { name: 'replay_sound', description: 'Play the current animal sound again when the child asks' }, { name: 'reveal_answer', description: 'Get the correct animal when the child says they do not know' }] }]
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
