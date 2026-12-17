import { createServer } from 'node:http';
import next from 'next';

if (process.env.PRODUCT_HOSTED !== '1' || process.env.PRODUCT_DATA !== 'core' ||
    !process.env.PRODUCT_HOST || !process.env.PRODUCT_CUSTOMER) throw new Error('Missing hosted configuration');
const app = next({ dev: false, hostname: '0.0.0.0', port: 3000 });
await app.prepare();
const handle = app.getRequestHandler();

createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.removeHeader('X-Powered-By');
  const path = req.url?.split('?')[0];
  if (!path?.startsWith('/') || path.includes('//') || path.includes('\\') ||
      req.headers.host !== process.env.PRODUCT_HOST ||
      !req.headers['cf-access-jwt-assertion'] ||
      Object.keys(req.headers).some(name => name.startsWith('x-middleware-') || name.startsWith('x-nextjs-'))) {
    res.writeHead(403).end();
    return;
  }
  const write = res.write.bind(res);
  const end = res.end.bind(res);
  const writeHead = res.writeHead.bind(res);
  res.writeHead = (status, ...args) => {
    if (status >= 400) {
      for (const name of res.getHeaderNames()) res.removeHeader(name);
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Length', '0');
      return writeHead(status);
    }
    return writeHead(status, ...args);
  };
  res.write = (...args) => res.statusCode >= 400 || write(...args);
  res.end = (...args) => res.statusCode >= 400 ? end() : end(...args);
  try {
    await handle(req, res);
  } catch {
    if (!res.headersSent) res.writeHead(500).end();
    else res.destroy();
  }
}).listen(3000, '0.0.0.0');
