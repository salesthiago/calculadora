/**
 * Função da Vercel: todo o backend passa por aqui. O vercel.json reescreve
 * /api/v1/<rota> para /api/calculadora?rota=<rota>. A lógica fica em server/app.ts.
 */
import { tratar } from '../server/app.js';

export { tratar as GET, tratar as POST, tratar as PUT, tratar as DELETE };
