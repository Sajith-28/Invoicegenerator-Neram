// Fetches the .xlsx export of a link-shared Google Sheet. Runs as a Vercel function, and inside server.js on localhost.
const google = process.env.SHEETS_BASE || 'https://docs.google.com';

module.exports = async (req, res) => {
  const end = (code, body = '') => {
    res.writeHead(code, { 'Content-Type': code === 200 ? 'application/octet-stream' : 'text/plain', 'Cache-Control': 'no-store' });
    res.end(body);
  };
  const id = new URL(req.url, 'http://localhost').searchParams.get('id') || '';
  if (!/^[\w-]{20,}$/.test(id)) return end(400);
  try {
    const r = await fetch(`${google}/spreadsheets/d/${id}/export?format=xlsx`, { signal: AbortSignal.timeout(25000), cache: 'no-store' });
    if ([401, 403].includes(r.status)) return end(403);
    if (!r.ok) return end(502);
    const body = Buffer.from(await r.arrayBuffer());
    // A private sheet comes back as Google's sign-in page instead of a workbook.
    return body.subarray(0, 2).toString() === 'PK' ? end(200, body) : end(403);
  } catch { return end(502); }
};
