/**
 * Testes do backend num PostgreSQL de verdade. Precisa de TEST_DATABASE_URL, um banco
 * DESCARTÁVEL com as tabelas do portal: o teste apaga e recria o que usa.
 */
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { tratar } from './app.js';
import { fecharBanco, sql } from './db.js';
import { hashSenha } from './senha.js';

const url = process.env['TEST_DATABASE_URL'] ?? '';
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
  throw new Error('Defina TEST_DATABASE_URL com um banco local e descartável');
}
process.env['DATABASE_URL'] = url;

async function chamar(metodo: string, rota: string, token = '', corpo?: unknown) {
  const r = await tratar(
    new Request(`http://localhost/api/v1/${rota}`, {
      method: metodo,
      headers: token ? { 'x-calc-token': token } : {},
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    }),
  );
  return { status: r.status, corpo: (await r.json()) as any };
}
const entrar = (login: string, senha = 'Senha1234') =>
  chamar('POST', 'auth/login', '', { login, senha });
const token = async (login: string) => (await entrar(login)).corpo.token as string;

const ENTRADA = {
  bem: 'VEICULO',
  bancos: [],
  valor: 50_000_000,
  entrada: 0,
  prazo: 48,
  data: '2027-01-15',
  desconto: 1.2,
  revenda: 0,
  modalidades: ['CDC_PRICE', 'CDC_SAC'],
  cdc: { taxa: 1.8, fonte: '', tac: 200_000, outros: 0, financiar: true, iofZero: false },
  leasing: { taxa: null, fonte: '', vrg: 0, tarifa: 0, iss: null },
  locacao: { aluguel: null, reajuste: 0 },
};

before(async () => {
  await sql('DROP SCHEMA calculadora CASCADE');
  await fecharBanco();
  await sql('DELETE FROM public.portal_usuario');
  const hash = await hashSenha('Senha1234');
  for (const [login, perfil, ativo, trocar] of [
    ['chefe', 'ADM', true, false],
    ['ana', 'DP', true, false],
    ['bruno', 'DP', true, false],
    ['novato', 'DP', true, true],
    ['saiu', 'DP', false, false],
  ]) {
    await sql(
      `INSERT INTO public.portal_usuario (login, nome, perfil, senha_hash, ativo, trocar_senha)
       VALUES ($1, $1, $2, $3, $4, $5)`,
      [login, perfil, hash, ativo, trocar],
    );
  }
});
after(fecharBanco);

test('sem token, nada abre', async () => {
  for (const [m, r] of [
    ['GET', 'auth/me'],
    ['GET', 'aliquotas'],
    ['GET', 'taxas'],
    ['GET', 'simulacoes'],
    ['GET', 'simulacao?id=1'],
    ['DELETE', 'simulacao?id=1'],
    ['GET', 'acessos'],
  ]) {
    assert.equal((await chamar(m, r)).status, 401, r);
    assert.equal((await chamar(m, r, 'token-falso')).status, 401, r);
  }
});

test('usuário do portal só entra depois de liberado', async () => {
  assert.equal((await entrar('ana')).status, 403);
  assert.equal((await entrar('novato')).status, 403);
  assert.equal((await entrar('saiu')).status, 401);
  assert.equal((await entrar('ninguem')).status, 401);
  const adm = await token('chefe');
  assert.equal(
    (await chamar('PUT', 'acessos', adm, { login: 'ana', papel: 'USUARIO' })).status,
    200,
  );
  assert.equal(
    (await chamar('PUT', 'acessos', adm, { login: 'bruno', papel: 'FISCAL' })).status,
    200,
  );
  assert.equal((await chamar('PUT', 'acessos', adm, { login: 'ana', papel: 'ADM' })).status, 400);
  assert.deepEqual((await entrar('ana')).corpo.usuario.permissoes, ['SIMULAR']);
});

test('cada papel só faz o que pode', async () => {
  const ana = await token('ana');
  const bruno = await token('bruno');
  const nova = { codigo: 'CBS', percentual: 9.9, inicio: '2029-01-01', fonte: 'teste' };
  assert.equal((await chamar('POST', 'aliquotas', ana, nova)).status, 403);
  assert.equal((await chamar('GET', 'acessos', ana)).status, 403);
  assert.equal((await chamar('GET', 'acessos', bruno)).status, 403);
  const r = await chamar('POST', 'aliquotas', bruno, nova);
  assert.equal(r.status, 200);
  assert.ok(r.corpo.items.some((a: any) => a.inicio === '2029-01-01' && a.percentual === 9.9));
  assert.equal((await chamar('POST', 'aliquotas', bruno, { ...nova, percentual: -1 })).status, 400);
  assert.equal(
    (await chamar('POST', 'aliquotas', bruno, { ...nova, inicio: '2029-02-30' })).status,
    400,
  );
});

test('salvar recalcula no servidor e congela as alíquotas', async () => {
  const ana = await token('ana');
  const bruno = await token('bruno');
  const s = await chamar('POST', 'simulacoes', ana, {
    descricao: 'Caminhão',
    entrada: { ...ENTRADA, intruso: 'x' },
    comparacao: { resultados: [{ total: 1 }] },
  });
  assert.equal(s.status, 200);
  const abrir = () => chamar('GET', `simulacao?id=${s.corpo.id}`, bruno);
  const antes = (await abrir()).corpo;
  assert.equal(antes.comparacao.resultados[0].total, 77_838_451);
  assert.equal(antes.comparacao.melhor, 'CDC_SAC');
  assert.ok(!('intruso' in antes.entrada));

  await chamar('POST', 'aliquotas', bruno, {
    codigo: 'IOF_DIARIO',
    percentual: 0.0041,
    inicio: '2026-12-01',
    fonte: 'teste',
  });
  assert.deepEqual((await abrir()).corpo, antes);

  assert.equal((await chamar('DELETE', `simulacao?id=${s.corpo.id}`, bruno)).status, 404);
  assert.equal((await chamar('DELETE', `simulacao?id=${s.corpo.id}`, ana)).status, 200);
  assert.equal((await abrir()).status, 404);
});

test('entrada inválida volta 400, nunca 500', async () => {
  const ana = await token('ana');
  for (const entrada of [
    null,
    {},
    { ...ENTRADA, valor: '1' },
    { ...ENTRADA, valor: 0.5 },
    { ...ENTRADA, prazo: 1e9 },
    { ...ENTRADA, data: '2020-01-01' },
    { ...ENTRADA, modalidades: ['OUTRA'] },
    { ...ENTRADA, cdc: null },
    { ...ENTRADA, bancos: [{ id: '1', banco: 'X', cdc: { taxa: 'a' } }] },
    { ...ENTRADA, bancos: [null] },
  ]) {
    const r = await chamar('POST', 'simulacoes', ana, { descricao: 'x', entrada });
    assert.equal(r.status, 400, JSON.stringify(entrada));
  }
  assert.equal((await chamar('GET', "simulacao?id=1'", ana)).status, 400);
});

test('taxas do Banco Central: guarda cópia e usa a antiga quando a API cai', async (t) => {
  const ana = await token('ana');
  let chamadas = 0;
  let fora = false;
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    chamadas++;
    if (fora) return new Response('erro', { status: 500 });
    if (url.includes('sgs')) return Response.json([{ data: '01/10/2026', valor: '1.41' }]);
    const linha = (cnpj8: string, dia: string, TaxaJurosAoMes: number) => ({
      InicioPeriodo: dia,
      FimPeriodo: dia,
      InstituicaoFinanceira: `BANCO ${cnpj8}`,
      TaxaJurosAoMes,
      cnpj8,
    });
    return Response.json({
      value: [
        linha('99999999', '2026-11-27', 1.1),
        linha('60701190', '2026-11-26', 5),
        linha('60701190', '2026-11-27', 1.83),
        linha('60701190', '2026-11-25', 6),
        linha('88888888', '2026-11-27', 999),
      ],
    });
  });

  const { corpo } = await chamar('GET', 'taxas', ana);
  assert.deepEqual(corpo.cdc.VEICULO, { taxa: 1.41, mes: '2026-10-01' });
  assert.deepEqual(
    corpo.bancos.map((b: any) => b.nome),
    ['Itaú', 'BANCO 99999999'],
  );
  assert.equal(corpo.bancos[0].longo.taxa, 1.83);
  assert.equal(corpo.incompleto, false);
  assert.equal(chamadas, 6);

  await chamar('GET', 'taxas', ana);
  assert.equal(chamadas, 6, 'a cópia recente não chama a API');

  fora = true;
  await sql(`UPDATE calculadora.taxa_bc
                SET atualizado_em = NOW() - interval '1 day', tentado_em = NOW() - interval '1 day'`);
  const antigo = (await chamar('GET', 'taxas', ana)).corpo;
  assert.equal(antigo.incompleto, true);
  assert.equal(antigo.cdc.VEICULO.taxa, 1.41);
  await chamar('GET', 'taxas', ana);
  assert.equal(chamadas, 12, 'depois de falhar, espera antes de tentar de novo');

  await sql('DELETE FROM calculadora.taxa_bc');
  const vazio = (await chamar('GET', 'taxas', ana)).corpo;
  assert.deepEqual(vazio.bancos, []);
  assert.equal(vazio.incompleto, true);
});

test('tirar o acesso, trocar a senha ou inativar derruba a sessão', async () => {
  const adm = await token('chefe');
  let ana = await token('ana');
  await chamar('PUT', 'acessos', adm, { login: 'ana', papel: '' });
  assert.equal((await chamar('GET', 'auth/me', ana)).status, 401);
  await chamar('PUT', 'acessos', adm, { login: 'ana', papel: 'USUARIO' });

  ana = await token('ana');
  await sql('UPDATE public.portal_usuario SET senha_hash = $1 WHERE login = $2', [
    await hashSenha('Outra1234'),
    'ana',
  ]);
  assert.equal((await chamar('GET', 'auth/me', ana)).status, 401);

  const bruno = await token('bruno');
  await sql("UPDATE public.portal_usuario SET ativo = FALSE WHERE login = 'bruno'");
  assert.equal((await chamar('GET', 'auth/me', bruno)).status, 401);
});

test('cinco senhas erradas bloqueiam, também para o portal', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await entrar('chefe', 'Errada123')).status, 401);
  assert.equal((await entrar('chefe')).status, 401);
  const [u] = await sql("SELECT tentativas FROM public.portal_usuario WHERE login = 'chefe'");
  assert.equal(u['tentativas'], 5);
});
