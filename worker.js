// Cloudflare Worker: guest AI for the Budget app (2 free questions per device per day).
// Bindings needed (Worker > Settings > Bindings):
//   AI      -> Workers AI
//   LIMITS  -> a KV namespace
const ORIGINS = ['https://rakib-creative.github.io'];   // add your own domain if any
const PER_DEVICE = 2, PER_IP = 30;                       // IP cap is high because many phones share one IP
const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';

const day = () => new Date(Date.now() + 6 * 36e5).toISOString().slice(0, 10); // Bangladesh day

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const okOrigin = ORIGINS.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': okOrigin ? origin : ORIGINS[0],
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Vary': 'Origin',
    };
    const out = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return out({ error: 'POST only' }, 405);
    if (!okOrigin) return out({ error: 'forbidden' }, 403);

    let b;
    try { b = await req.json(); } catch { return out({ error: 'bad json' }, 400); }
    const did = String(b.did || '').slice(0, 80);
    if (did.length < 6) return out({ error: 'bad device' }, 400);

    const ip = req.headers.get('CF-Connecting-IP') || 'ip';
    const d = day();
    const kD = `d:${d}:${did}`, kI = `i:${d}:${ip}`;
    const [nD, nI] = await Promise.all([env.LIMITS.get(kD), env.LIMITS.get(kI)]).then(a => a.map(x => +x || 0));
    if (nD >= PER_DEVICE || nI >= PER_IP) return out({ error: 'limit', left: 0 }, 429);

    const system = String(b.system || '').slice(0, 14000);
    const msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-7)
      .map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 3000) }))
      .filter(m => m.content);
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return out({ error: 'bad messages' }, 400);

    // count first so repeated failures cannot be used to hammer the model
    await Promise.all([
      env.LIMITS.put(kD, String(nD + 1), { expirationTtl: 172800 }),
      env.LIMITS.put(kI, String(nI + 1), { expirationTtl: 172800 }),
    ]);

    try {
      const r = await env.AI.run(MODEL, { messages: [{ role: 'system', content: system }, ...msgs], max_tokens: 1200, temperature: 0.65 });
      const reply = String((r && (r.response || r.result || '')) || '').trim();
      if (!reply) throw new Error('empty');
      return out({ reply, left: Math.max(0, PER_DEVICE - (nD + 1)) });
    } catch (e) {
      // give the question back when the AI itself failed
      await env.LIMITS.put(kD, String(nD), { expirationTtl: 172800 });
      return out({ error: 'ai' }, 502);
    }
  },
};
