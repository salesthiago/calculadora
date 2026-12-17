// Proxy do `ng serve`: /api/v1/* vai para o backend local (npm run api).
// A conexão com o banco fica só no backend, nunca no navegador.
export default {
  '/api/v1': {
    target: `http://localhost:${process.env.CALC_API_PORT ?? 3002}`,
    changeOrigin: true,
  },
};
