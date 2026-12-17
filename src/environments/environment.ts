// Caminho do backend do portal. É sempre relativo:
//  - no `ng serve`: o proxy do Angular manda para o backend local (npm run api);
//  - na Vercel: a função api/portal.ts (rewrite no vercel.json).
// O backend cuida do login e fala com o Protheus usando o usuário técnico.
export const environment = {
  apiUrl: '/api/v1',
};
