// npm run demo: 시험용 DB를 켜고 화면이 부르는 함수를 그대로 실행한다. 끄면 모두 지워진다
import { ID, makeDb, rpc } from './db.js';

export default function demo() {
  return { name: 'demo', apply: 'serve', async configureServer(server) {
    const db = await makeDb(), files = {};
    server.middlewares.use('/__demo', (req, res) => { const L = []; req.on('data', (c) => L.push(c)).on('end', async () => {
      const [, kind, ...rest] = req.url.split('?')[0].split('/'), key = rest.join('/'), body = Buffer.concat(L), send = (code, o) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
      if (kind === 'file' && req.method === 'GET') { if (!files[key]) return send(404, {}); res.setHeader('content-type', 'image/jpeg'); return res.end(files[key]); }
      if (kind === 'file') { files[key] = body; return send(200, { r: true }); }
      if (!/^web_[a-z_]+$/.test(key)) return send(404, { message: '없는 함수', code: '404' });
      try { send(200, { r: await rpc(db, ID[req.headers['x-user']], key, JSON.parse(body.toString() || '{}')) }); } catch (e) { send(400, { message: e.message, code: e.code }); }
    }); });
  } };
}
