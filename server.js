// Local web server: node server.js (Node 18 or newer)
const http = require('http'), fs = require('fs'), path = require('path');
const page = path.join(__dirname, 'public', 'index.html');
const sheet = require('./api/sheet');
let port = +process.env.PORT || 3000, tries = 0;

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/sheet') return sheet(req, res);
  if (!['/', '/index.html'].includes(url.pathname)) { res.writeHead(404); return res.end('Not found'); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
  fs.createReadStream(page).pipe(res);
});
server.on('error', e => {
  if (e.code === 'EADDRINUSE' && !process.env.PORT && tries++ < 10) return server.listen(++port, 'localhost');
  console.error(e.message); process.exit(1);
});
server.on('listening', () => console.log(`Invoice generator is running. Open http://localhost:${port}`));
server.listen(port, process.env.HOST || 'localhost');
