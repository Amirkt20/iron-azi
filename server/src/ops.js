// A second port for the platform only: health checks and metrics never face the internet.
import http from 'node:http';
export function opsServer({ port, host, metrics, ready }) {
  const s = http.createServer(async (req, res) => {
    try {
      if (req.url === '/livez') return res.end('ok');
      if (req.url === '/readyz') { const why = await ready(); res.statusCode = why ? 503 : 200; return res.end(why || 'ready'); }
      if (req.url === '/metrics') { res.setHeader('content-type', metrics.reg.contentType); return res.end(await metrics.reg.metrics()); }
      res.statusCode = 404; res.end();
    } catch (e) { res.statusCode = 500; res.end(e.message); }
  }); s.listen(port, host); return { close: () => new Promise(r => { s.close(r); s.closeAllConnections(); }) };
}
