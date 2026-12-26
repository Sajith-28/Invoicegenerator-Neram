// Asks for a password before anything on the Vercel site is served, including the sheet reader.
// The password is the SITE_PASSWORD environment variable in Vercel. It is never stored in this repository.
const DAYS = 30;

const digest = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(b => b.toString(16).padStart(2, '0')).join('');
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };

const page = note => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Sign in</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#001a3a;color:#fff;font:16px/1.5 system-ui,sans-serif}form{width:min(340px,90vw)}h1{font-size:28px;margin:0 0 20px}input,button{width:100%;font:inherit;padding:11px;border:1px solid #fff;border-radius:6px;margin-top:6px}button{margin-top:14px;background:#fff;color:#001a3a;font-weight:700;cursor:pointer}p{color:#ffc9c4}:focus-visible{outline:3px solid #4b8fdc;outline-offset:2px}</style></head>
<body><form method="post" action="/login"><h1>Invoice generator</h1><label>Password<input type="password" name="password" autocomplete="current-password" required autofocus></label><button>Open</button>${note ? `<p role="alert">${note}</p>` : ''}</form></body></html>`;
const html = (status, note) => new Response(page(note), { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });

export default async function middleware(request) {
  const password = process.env.SITE_PASSWORD, path = new URL(request.url).pathname;
  if (!password) return html(503, 'The site password is not set in Vercel yet.');
  const token = await digest('invoice-generator:' + password);

  if (path === '/login' && request.method === 'POST') {
    const given = String((await request.formData()).get('password') || '').trim();
    if (!same(await digest('invoice-generator:' + given), token)) return html(401, 'That password is not right.');
    return new Response(null, { status: 303, headers: { Location: '/', 'Cache-Control': 'no-store', 'Set-Cookie': `invoice_key=${token}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax` } });
  }
  const cookie = (request.headers.get('cookie') || '').match(/(?:^|;\s*)invoice_key=([0-9a-f]+)/)?.[1] || '';
  if (!same(cookie, token)) return path.startsWith('/api/') ? new Response('Sign in first', { status: 401, headers: { 'Cache-Control': 'no-store' } }) : html(401);
  if (path === '/login') return new Response(null, { status: 303, headers: { Location: '/' } });
  // Returning nothing lets the request through.
}
