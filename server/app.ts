/**
 * Backend da calculadora. Uma única entrada, `tratar(request)`, usada na Vercel
 * (api/calculadora.ts) e no servidor local (server/dev.ts).
 *
 * O cadastro de usuários é o do Portal Quebec (public.portal_usuario). Daqui só se
 * grava nele o contador de senhas erradas, para o bloqueio valer nos dois sistemas.
 */
import { ErroDeCalculo, comparar, dataValida } from '../motor/motor.js';
import {
  CODIGOS_ALIQUOTA,
  type CodigoAliquota,
  type Comparacao,
  type Entrada,
  type Modalidade,
  NOMES_MODALIDADE,
  type Proposta,
  type Taxa,
  type Vigencia,
} from '../motor/tipos.js';
import { lerTaxas } from './banco-central.js';
import { sql } from './db.js';
import { conferirSenha, hashParaLoginInexistente, novoToken, sha256 } from './senha.js';

/** As mesmas regras do portal. */
const MAX_TENTATIVAS = 5;
const HORAS_SESSAO = 8;
const PERFIL_ADM = 'ADM';
const MAX_CORPO = 64 * 1024;
const MAX_LISTA = 200;

type Papel = 'ADM' | 'FISCAL' | 'USUARIO';
type Permissao = 'SIMULAR' | 'ALIQUOTAS' | 'ACESSOS';

const PERMISSOES: Record<Papel, Permissao[]> = {
  USUARIO: ['SIMULAR'],
  FISCAL: ['SIMULAR', 'ALIQUOTAS'],
  ADM: ['SIMULAR', 'ALIQUOTAS', 'ACESSOS'],
};
const NOMES_PAPEL: Record<Papel, string> = {
  USUARIO: 'Simula',
  FISCAL: 'Simula e altera alíquotas',
  ADM: 'Administrador do portal',
};

interface UsuarioDb {
  login: string;
  nome: string;
  perfil: string;
  senha_hash: string;
  ativo: boolean;
  trocar_senha: boolean;
  tentativas: number;
  papel: 'USUARIO' | 'FISCAL' | null;
}

interface UsuarioLogado {
  login: string;
  nome: string;
  papel: Papel;
}

interface Contexto {
  request: Request;
  url: URL;
  ip: string;
}

class ErroHttp extends Error {
  constructor(
    readonly status: number,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export async function tratar(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const rota = (url.searchParams.get('rota') ?? url.pathname.replace(/^\/api\/v1\/?/, '')).replace(
    /\/+$/,
    '',
  );
  const ctx: Contexto = { request, url, ip: ipDe(request) };

  try {
    switch (`${request.method} ${rota}`) {
      case 'POST auth/login':
        return await login(ctx);
      case 'POST auth/logout':
        return await logout(ctx);
      case 'GET auth/me':
        return json(200, publico(await sessao(ctx, 'SIMULAR')));

      case 'GET aliquotas':
        return await listarAliquotas(ctx);
      case 'POST aliquotas':
        return await gravarAliquota(ctx);

      case 'GET taxas':
        await sessao(ctx, 'SIMULAR');
        return json(200, await lerTaxas());

      case 'GET simulacoes':
        return await listarSimulacoes(ctx);
      case 'GET simulacao':
        return await abrirSimulacao(ctx);
      case 'POST simulacoes':
        return await salvarSimulacao(ctx);
      case 'DELETE simulacao':
        return await excluirSimulacao(ctx);

      case 'GET acessos':
        return await listarAcessos(ctx);
      case 'PUT acessos':
        return await alterarAcesso(ctx);
    }
    return falha(404, 'Rota não encontrada');
  } catch (e) {
    if (e instanceof ErroHttp) return falha(e.status, e.message);
    if (e instanceof ErroDeCalculo) return falha(400, e.message);
    console.error('[calculadora] erro em', request.method, rota, e);
    return falha(500, 'Erro interno da calculadora');
  }
}

// ---------------------------------------------------------------------------
// Autenticação, com o usuário e a senha do portal
// ---------------------------------------------------------------------------

const USUARIO_SQL = `
  SELECT u.login, u.nome, u.perfil, u.senha_hash, u.ativo, u.trocar_senha, u.tentativas, a.papel
    FROM public.portal_usuario u
    LEFT JOIN calculadora.acesso a ON a.login = u.login`;

function papelDe(u: UsuarioDb): Papel | null {
  return u.perfil === PERFIL_ADM ? 'ADM' : u.papel;
}

async function login(ctx: Contexto): Promise<Response> {
  const corpo = await lerJson(ctx.request);
  const nome = texto(corpo['login']).toLowerCase();
  const senha = typeof corpo['senha'] === 'string' ? corpo['senha'] : '';
  if (!nome || !senha || senha.length > 128) throw new ErroHttp(400, 'Informe login e senha');

  const [u] = await sql<UsuarioDb>(`${USUARIO_SQL} WHERE u.login = $1`, [nome]);
  const invalido = 'Login ou senha inválidos';
  const recusar = async (motivo: string, status: number, mensagem: string) => {
    await auditar(nome, 'LOGIN_ERRO', '', ctx.ip, motivo);
    return new ErroHttp(status, mensagem);
  };

  if (!u) {
    await conferirSenha(senha, await hashParaLoginInexistente()); // mesmo tempo de resposta
    throw await recusar('login inexistente', 401, invalido);
  }
  if (!u.ativo) {
    throw await recusar('inativo', 401, 'Usuário inativo. Procure o administrador do portal');
  }
  if (u.tentativas >= MAX_TENTATIVAS) {
    throw await recusar(
      'bloqueado',
      401,
      'Usuário bloqueado por excesso de tentativas. Procure o administrador do portal',
    );
  }
  if (!(await conferirSenha(senha, u.senha_hash))) {
    const [r] = await sql<{ tentativas: number }>(
      `UPDATE public.portal_usuario SET tentativas = tentativas + 1
        WHERE login = $1 RETURNING tentativas`,
      [u.login],
    );
    throw await recusar(
      `senha incorreta (${r.tentativas})`,
      401,
      r.tentativas >= MAX_TENTATIVAS
        ? 'Senha incorreta. O usuário foi bloqueado; procure o administrador do portal'
        : invalido,
    );
  }
  if (u.trocar_senha) {
    throw await recusar(
      'senha provisória',
      403,
      'Sua senha é provisória. Entre no Portal Quebec, crie a sua senha e volte aqui',
    );
  }
  const papel = papelDe(u);
  if (!papel) {
    throw await recusar(
      'sem acesso',
      403,
      'Seu usuário ainda não tem acesso à calculadora. Peça ao administrador do portal',
    );
  }

  const token = novoToken();
  await sql(
    `INSERT INTO calculadora.sessao (token_hash, login, senha_marca, expira_em, ip)
     VALUES ($1, $2, $3, NOW() + make_interval(hours => $4), $5)`,
    [sha256(token), u.login, sha256(u.senha_hash), HORAS_SESSAO, ctx.ip.slice(0, 45)],
  );
  await sql('UPDATE public.portal_usuario SET tentativas = 0 WHERE login = $1', [u.login]);
  await sql('DELETE FROM calculadora.sessao WHERE expira_em < NOW()');
  await auditar(u.login, 'LOGIN', '', ctx.ip, '');
  return json(200, { token, usuario: publico({ login: u.login, nome: u.nome, papel }) });
}

async function logout(ctx: Contexto): Promise<Response> {
  const token = ctx.request.headers.get('x-calc-token');
  if (token) {
    const [s] = await sql<{ login: string }>(
      'DELETE FROM calculadora.sessao WHERE token_hash = $1 RETURNING login',
      [sha256(token)],
    );
    if (s) await auditar(s.login, 'LOGOUT', '', ctx.ip, '');
  }
  return json(200, { message: 'Sessão encerrada' });
}

/** Confere o token e relê o usuário no portal: inativar ou bloquear lá vale na hora. */
async function sessao(ctx: Contexto, permissao: Permissao): Promise<UsuarioLogado> {
  const token = ctx.request.headers.get('x-calc-token');
  if (!token || token.length > 100) throw new ErroHttp(401, 'Faça login na calculadora');

  const [u] = await sql<UsuarioDb & { senha_marca: string }>(
    `SELECT x.*, s.senha_marca FROM calculadora.sessao s
       JOIN (${USUARIO_SQL}) x ON x.login = s.login
      WHERE s.token_hash = $1 AND s.expira_em > NOW()`,
    [sha256(token)],
  );
  if (!u || u.senha_marca !== sha256(u.senha_hash)) {
    throw new ErroHttp(401, 'Sessão expirada. Faça login novamente');
  }
  const papel = papelDe(u);
  if (!u.ativo || u.tentativas >= MAX_TENTATIVAS || !papel) {
    throw new ErroHttp(401, 'Usuário sem acesso à calculadora');
  }
  if (!PERMISSOES[papel].includes(permissao)) {
    throw new ErroHttp(403, 'Seu acesso não permite esta operação');
  }
  return { login: u.login, nome: u.nome, papel };
}

function publico(u: UsuarioLogado) {
  return { ...u, papelDescricao: NOMES_PAPEL[u.papel], permissoes: PERMISSOES[u.papel] };
}

// ---------------------------------------------------------------------------
// Alíquotas
// ---------------------------------------------------------------------------

interface AliquotaDb extends Vigencia {
  fonte: string;
  alterado_por: string;
}

/** O texto da data vem pronto do banco: o driver converteria DATE para o fuso local. */
function lerAliquotas(): Promise<AliquotaDb[]> {
  return sql<AliquotaDb>(
    `SELECT codigo, percentual::float8 AS percentual, to_char(inicio, 'YYYY-MM-DD') AS inicio,
            fonte, alterado_por
       FROM calculadora.aliquota ORDER BY codigo, inicio`,
  );
}

async function listarAliquotas(ctx: Contexto): Promise<Response> {
  await sessao(ctx, 'SIMULAR');
  return json(200, { items: await lerAliquotas() });
}

async function gravarAliquota(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, 'ALIQUOTAS');
  const c = await lerJson(ctx.request);
  const codigo = texto(c['codigo']) as CodigoAliquota;
  const { percentual, inicio } = c;
  const fonte = texto(c['fonte']);

  if (!CODIGOS_ALIQUOTA.includes(codigo)) throw new ErroHttp(400, 'Alíquota inválida');
  if (!dataValida(inicio) || inicio < '2025-06-11' || inicio > '2100-01-01') {
    throw new ErroHttp(400, 'Informe a data de início, a partir de 11/06/2025');
  }
  if (typeof percentual !== 'number' || !(percentual >= 0 && percentual <= 100)) {
    throw new ErroHttp(400, 'O percentual deve ficar entre 0 e 100');
  }
  if (!fonte) throw new ErroHttp(400, 'Informe a fonte (lei, decreto ou comunicado)');
  if (fonte.length > 200) throw new ErroHttp(400, 'A fonte pode ter no máximo 200 caracteres');

  const [anterior] = await sql<{ percentual: number }>(
    `SELECT percentual::float8 AS percentual FROM calculadora.aliquota
      WHERE codigo = $1 AND inicio = $2`,
    [codigo, inicio],
  );
  await sql(
    `INSERT INTO calculadora.aliquota (codigo, inicio, percentual, fonte, alterado_por)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (codigo, inicio) DO UPDATE
       SET percentual = $3, fonte = $4, alterado_por = $5, alterado_em = NOW()`,
    [codigo, inicio, percentual, fonte, u.login],
  );
  const de = anterior ? `de ${anterior.percentual} ` : '';
  await auditar(u.login, 'ALIQUOTA', `${codigo} ${inicio}`, ctx.ip, `${de}para ${percentual}`);
  return json(200, { items: await lerAliquotas() });
}

// ---------------------------------------------------------------------------
// Simulações: todos do departamento veem todas; só o autor ou o ADM exclui
// ---------------------------------------------------------------------------

async function listarSimulacoes(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, 'SIMULAR');
  const linhas = await sql<{
    id: string;
    descricao: string;
    valor: string;
    prazo: string;
    melhor: string | null;
    login: string;
    nome: string | null;
    criado_em: Date;
  }>(
    `SELECT s.id, s.descricao, s.entrada->>'valor' AS valor, s.entrada->>'prazo' AS prazo,
            COALESCE(s.comparacao->>'melhorNome', s.comparacao->>'melhor') AS melhor, s.login, p.nome, s.criado_em
       FROM calculadora.simulacao s
       LEFT JOIN public.portal_usuario p ON p.login = s.login
      ORDER BY s.criado_em DESC LIMIT ${MAX_LISTA}`,
  );
  const items = linhas.map((s) => ({
    id: Number(s.id),
    descricao: s.descricao,
    valor: Number(s.valor),
    prazo: Number(s.prazo),
    melhor: s.melhor,
    autor: s.nome ?? s.login,
    criadoEm: s.criado_em.toISOString(),
    podeExcluir: u.papel === 'ADM' || s.login === u.login,
  }));
  return json(200, { items });
}

async function abrirSimulacao(ctx: Contexto): Promise<Response> {
  await sessao(ctx, 'SIMULAR');
  const [s] = await sql<{
    descricao: string;
    entrada: Entrada;
    comparacao: Comparacao;
    autor: string;
    criado_em: Date;
  }>(
    `SELECT s.descricao, s.entrada, s.comparacao, COALESCE(p.nome, s.login) AS autor, s.criado_em
       FROM calculadora.simulacao s
       LEFT JOIN public.portal_usuario p ON p.login = s.login
      WHERE s.id = $1`,
    [lerId(ctx)],
  );
  if (!s) throw new ErroHttp(404, 'Simulação não encontrada');
  const { criado_em, ...resto } = s;
  return json(200, { ...resto, criadoEm: criado_em.toISOString() });
}

async function salvarSimulacao(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, 'SIMULAR');
  const c = await lerJson(ctx.request);
  const descricao = texto(c['descricao']);
  if (!descricao) throw new ErroHttp(400, 'Dê um nome para a simulação');
  if (descricao.length > 80) throw new ErroHttp(400, 'O nome pode ter no máximo 80 caracteres');

  // o resultado é sempre recalculado aqui; o que a tela mostrou não é aceito como prova
  const entrada = lerEntrada(c['entrada']);
  const vigencias: Vigencia[] = (await lerAliquotas()).map(({ codigo, percentual, inicio }) => ({
    codigo,
    percentual,
    inicio,
  }));
  const comparacao = comparar(entrada, vigencias);
  if (!comparacao.resultados.length) throw new ErroHttp(400, 'Não há resultado para salvar');

  const [s] = await sql<{ id: string }>(
    `INSERT INTO calculadora.simulacao (descricao, entrada, vigencias, comparacao, login)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [
      descricao,
      JSON.stringify(entrada),
      JSON.stringify(vigencias),
      JSON.stringify(comparacao),
      u.login,
    ],
  );
  await auditar(u.login, 'SIM_SALVOU', s.id, ctx.ip, descricao);
  return json(200, { id: Number(s.id) });
}

async function excluirSimulacao(ctx: Contexto): Promise<Response> {
  const u = await sessao(ctx, 'SIMULAR');
  const id = lerId(ctx);
  const [s] = await sql<{ descricao: string }>(
    `DELETE FROM calculadora.simulacao WHERE id = $1 AND (login = $2 OR $3) RETURNING descricao`,
    [id, u.login, u.papel === 'ADM'],
  );
  if (!s) throw new ErroHttp(404, 'Simulação não encontrada, ou criada por outra pessoa');
  await auditar(u.login, 'SIM_EXCLUIU', String(id), ctx.ip, s.descricao);
  return json(200, { message: 'Simulação excluída' });
}

/** Monta a entrada campo a campo: nada além do contrato do motor chega ao banco. */
function lerEntrada(bruto: unknown): Entrada {
  const e = objeto(bruto);
  const cdc = objeto(e['cdc']);
  const leasing = objeto(e['leasing']);
  const locacao = objeto(e['locacao']);
  const pedidas = Array.isArray(e['modalidades']) ? e['modalidades'] : [];
  return {
    bem: e['bem'] === 'VEICULO' ? 'VEICULO' : 'OUTRO',
    bancos: (Array.isArray(e['bancos']) ? e['bancos'] : []).map(lerProposta),
    valor: numero(e['valor']),
    entrada: numero(e['entrada']),
    prazo: numero(e['prazo']),
    data: texto(e['data']),
    desconto: numeroOuNulo(e['desconto']),
    revenda: numero(e['revenda']),
    modalidades: (Object.keys(NOMES_MODALIDADE) as Modalidade[]).filter((m) => pedidas.includes(m)),
    cdc: {
      taxa: numeroOuNulo(cdc['taxa']),
      fonte: texto(cdc['fonte']).slice(0, 160),
      tac: numero(cdc['tac']),
      outros: numero(cdc['outros']),
      financiar: cdc['financiar'] === true,
      iofZero: cdc['iofZero'] === true,
    },
    leasing: {
      taxa: numeroOuNulo(leasing['taxa']),
      fonte: texto(leasing['fonte']).slice(0, 160),
      vrg: numero(leasing['vrg']),
      tarifa: numero(leasing['tarifa']),
      iss: numeroOuNulo(leasing['iss']),
    },
    locacao: {
      aluguel: numeroOuNulo(locacao['aluguel']),
      reajuste: numero(locacao['reajuste']),
    },
  };
}

function lerProposta(bruto: unknown): Proposta {
  const p = objeto(bruto);
  return {
    id: texto(p['id']),
    banco: texto(p['banco']),
    cdc: lerTaxa(p['cdc']),
    leasing: lerTaxa(p['leasing']),
  };
}

function lerTaxa(bruto: unknown): Taxa | null {
  if (bruto === null || bruto === undefined) return null;
  const t = objeto(bruto);
  return {
    taxa: numero(t['taxa']),
    fonte: texto(t['fonte']),
    comEncargos: t['comEncargos'] === true,
  };
}

// ---------------------------------------------------------------------------
// Acessos (só o administrador do portal)
// ---------------------------------------------------------------------------

async function listarAcessos(ctx: Contexto): Promise<Response> {
  await sessao(ctx, 'ACESSOS');
  const items = await sql(
    `SELECT u.login, u.nome, CASE WHEN u.perfil = $1 THEN 'ADM' ELSE COALESCE(a.papel, '') END AS papel
       FROM public.portal_usuario u
       LEFT JOIN calculadora.acesso a ON a.login = u.login
      WHERE u.ativo ORDER BY LOWER(u.nome)`,
    [PERFIL_ADM],
  );
  return json(200, { items });
}

async function alterarAcesso(ctx: Contexto): Promise<Response> {
  const adm = await sessao(ctx, 'ACESSOS');
  const c = await lerJson(ctx.request);
  const alvo = texto(c['login']).toLowerCase();
  const papel = texto(c['papel']);
  if (!['', 'USUARIO', 'FISCAL'].includes(papel)) throw new ErroHttp(400, 'Acesso inválido');

  const [u] = await sql<UsuarioDb>(`${USUARIO_SQL} WHERE u.login = $1`, [alvo]);
  if (!u) throw new ErroHttp(404, 'Usuário não encontrado no portal');
  if (u.perfil === PERFIL_ADM) {
    throw new ErroHttp(400, 'O administrador do portal já tem acesso completo');
  }
  if (papel) {
    await sql(
      `INSERT INTO calculadora.acesso (login, papel, alterado_por) VALUES ($1, $2, $3)
       ON CONFLICT (login) DO UPDATE SET papel = $2, alterado_por = $3, alterado_em = NOW()`,
      [alvo, papel, adm.login],
    );
  } else {
    await sql('DELETE FROM calculadora.acesso WHERE login = $1', [alvo]);
    await sql('DELETE FROM calculadora.sessao WHERE login = $1', [alvo]);
  }
  await auditar(adm.login, 'ACESSO', alvo, ctx.ip, papel || 'removido');
  return json(200, { message: 'Acesso alterado' });
}

// ---------------------------------------------------------------------------
// Apoio
// ---------------------------------------------------------------------------

async function auditar(usuario: string, acao: string, alvo: string, ip: string, detalhe: string) {
  try {
    await sql(
      `INSERT INTO calculadora.auditoria (usuario, acao, alvo, ip, detalhe)
       VALUES ($1, $2, $3, $4, $5)`,
      [usuario.slice(0, 25), acao, alvo.slice(0, 40), ip.slice(0, 45), detalhe.slice(0, 500)],
    );
  } catch (e) {
    console.error('[calculadora] falha ao gravar auditoria', e);
  }
}

function json(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function falha(status: number, mensagem: string): Response {
  return json(status, { errorCode: status, errorMessage: mensagem });
}

async function lerJson(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length') ?? 0) > MAX_CORPO) {
    throw new ErroHttp(413, 'Requisição grande demais');
  }
  const corpo = await request.text();
  if (corpo.length > MAX_CORPO) throw new ErroHttp(413, 'Requisição grande demais');
  try {
    const dados: unknown = JSON.parse(corpo);
    if (dados && typeof dados === 'object' && !Array.isArray(dados)) {
      return dados as Record<string, unknown>;
    }
  } catch {
    // cai no erro abaixo
  }
  throw new ErroHttp(400, 'JSON inválido');
}

function lerId(ctx: Contexto): number {
  const id = Number(ctx.url.searchParams.get('id'));
  if (!Number.isSafeInteger(id) || id < 1) throw new ErroHttp(400, 'Informe a simulação');
  return id;
}

function objeto(v: unknown): Record<string, unknown> {
  return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v.trim() : '';
}

/** Ausente ou de outro tipo vira NaN, e a validação do motor recusa. */
function numero(v: unknown): number {
  return typeof v === 'number' ? v : NaN;
}

function numeroOuNulo(v: unknown): number | null {
  return v === null || v === undefined ? null : numero(v);
}

function ipDe(request: Request): string {
  return (
    request.headers.get('x-real-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    ''
  );
}
