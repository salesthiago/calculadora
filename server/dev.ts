/**
 * Backend local (npm run api): o mesmo server/app.ts da Vercel, num servidor
 * HTTP do Node. O `ng serve` repassa /api/v1/* para cá (proxy.conf.mjs).
 */
import http from 'node:http';

import { tratar } from './app.js';

try {
  process.loadEnvFile('.env.local');
} catch {
  console.warn('[api] .env.local não encontrado: copie .env.example e preencha.');
}

const porta = Number(process.env['CALC_API_PORT'] ?? 3002);

http
  .createServer(async (req, res) => {
    try {
      const partes: Buffer[] = [];
      for await (const parte of req) partes.push(parte as Buffer);

      const headers = new Headers();
      for (const [nome, valor] of Object.entries(req.headers)) {
        if (valor !== undefined) headers.set(nome, Array.isArray(valor) ? valor.join(', ') : valor);
      }
      // IP real da conexão (o cliente não consegue forjar)
      headers.set('x-real-ip', req.socket.remoteAddress ?? '');

      const metodo = req.method ?? 'GET';
      const resposta = await tratar(
        new Request(`http://localhost${req.url}`, {
          method: metodo,
          headers,
          body: metodo === 'GET' || metodo === 'HEAD' ? undefined : Buffer.concat(partes),
        }),
      );

      res.writeHead(resposta.status, Object.fromEntries(resposta.headers));
      res.end(Buffer.from(await resposta.arrayBuffer()));
    } catch (e) {
      console.error('[api]', e);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ errorCode: 500, errorMessage: 'Erro interno da calculadora' }));
    }
  })
  .listen(porta, () => console.log(`[api] backend da calculadora em http://localhost:${porta}`));
