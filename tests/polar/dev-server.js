'use strict';
// Local stand-in for `vercel dev`: serves the static site and routes /api/polar/* to the real handlers,
// with Polar replaced by mock-polar.js. Usage: node tests/polar/dev-server.js [port]
const http = require('http'), fs = require('fs'), path = require('path');
const mock = require('./mock-polar');
const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/json', '.json': 'application/json', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.css': 'text/css' };
const handlers = { claim: require('../../api/polar/claim'), verify: require('../../api/polar/verify'), webhook: require('../../api/polar/webhook') };

async function main(port) {
  const m = await mock.start(0);
  process.env.POLAR_API_BASE = 'http://127.0.0.1:' + m.port;
  process.env.POLAR_ACCESS_TOKEN = process.env.POLAR_ACCESS_TOKEN || 'polar_oat_test';
  process.env.PASS_SIGNING_SECRET = process.env.PASS_SIGNING_SECRET || 'local-test-signing-secret-0123456789';
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    const m2 = u.pathname.match(/^\/api\/polar\/(claim|verify|webhook)$/);
    if (m2) return handlers[m2[1]](req, res);
    let p = path.join(ROOT, decodeURIComponent(u.pathname));
    if (!p.startsWith(ROOT)) { res.statusCode = 403; return res.end(); }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { res.statusCode = 404; return res.end('not found'); }
    res.setHeader('Content-Type', MIME[path.extname(p)] || 'application/octet-stream');
    fs.createReadStream(p).pipe(res);
  });
  srv.listen(port, '127.0.0.1', () => console.log('dev server http://127.0.0.1:' + srv.address().port, 'mock polar on', m.port));
}
if (require.main === module) main(Number(process.argv[2]) || 3111);
module.exports = { main };
