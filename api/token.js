export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const n = Number(req.body?.keyIndex || 1);
  if (!Number.isInteger(n) || n < 1 || n > 10) return res.status(400).json({ error: 'Invalid key number' });
  const key = process.env[`GEMINI_API_KEY_${n}`] || (n === 1 ? process.env.GEMINI_API_KEY : '');
  if (!key) return res.status(500).json({ error: `GEMINI_API_KEY_${n} is not set` });
  try {
    const at = min => new Date(Date.now() + min * 60000).toISOString();
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ uses: 1, expireTime: at(10), newSessionExpireTime: at(1) }),
      signal: AbortSignal.timeout(8000)
    });
    if (!r.ok) throw new Error(`Google ${r.status} ${(await r.json().catch(() => ({}))).error?.message || ''}`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ token: (await r.json()).name });
  } catch (e) {
    console.error(e.message);
    res.status(502).json({ error: 'Voice is unavailable', detail: e.message.slice(0, 200) });
  }
}
