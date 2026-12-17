import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ErroDeCalculo, aliquotaEm, comparar, dataValida, somarMeses } from './motor.js';
import type { Entrada, Modalidade, Resultado, Vigencia } from './tipos.js';

const VIGENCIAS: Vigencia[] = [
  { codigo: 'IOF_DIARIO', percentual: 0.0082, inicio: '2025-06-11' },
  { codigo: 'IOF_ADICIONAL', percentual: 0.38, inicio: '2025-06-11' },
  { codigo: 'ISS_LEASING', percentual: 2, inicio: '2025-06-11' },
  { codigo: 'CBS', percentual: 0, inicio: '2026-01-01' },
  { codigo: 'CBS', percentual: 10.4, inicio: '2027-01-01' },
  { codigo: 'IBS', percentual: 0, inicio: '2026-01-01' },
  { codigo: 'IBS', percentual: 0.1, inicio: '2027-01-01' },
];

/** O exemplo do estudo de viabilidade: R$ 500.000 em 48 meses. */
function exemplo(): Entrada {
  return {
    bem: 'VEICULO',
    bancos: [],
    valor: 500_000_00,
    entrada: 0,
    prazo: 48,
    data: '2027-01-15',
    desconto: 1.2,
    revenda: 0,
    modalidades: ['CDC_PRICE', 'CDC_SAC', 'LEASING', 'LOCACAO'],
    cdc: { taxa: 1.8, fonte: '', tac: 2_000_00, outros: 0, financiar: true, iofZero: false },
    leasing: { taxa: 1.8, fonte: '', vrg: 1, tarifa: 0, iss: null },
    locacao: { aluguel: 15_500_00, reajuste: 0 },
  };
}

function um(e: Entrada, m: Modalidade): Resultado {
  const r = comparar(e, VIGENCIAS).resultados.find((x) => x.modalidade === m);
  assert.ok(r, `sem resultado para ${m}`);
  return r;
}

const perto = (a: number | null, b: number, folga: number) =>
  assert.ok(a !== null && Math.abs(a - b) <= folga, `${a} != ${b}`);

test('CDC Price confere com o estudo', () => {
  const r = um(exemplo(), 'CDC_PRICE');
  assert.equal(r.tributo, 16_270_82);
  assert.equal(r.base.valor, 518_270_82);
  assert.equal(r.primeira, 16_216_34);
  assert.equal(r.ultima, 16_216_53);
  assert.equal(r.total, 778_384_51);
  perto(r.valorPresente, 589_094_99, 1);
  perto(r.cetMes, 1.9745, 0.0001);
});

test('CDC SAC confere com o estudo', () => {
  const r = um(exemplo(), 'CDC_SAC');
  assert.equal(r.tributo, 15_677_50);
  assert.equal(r.primeira, 20_103_15);
  assert.equal(r.ultima, 10_978_98);
  assert.equal(r.total, 745_973_24);
  perto(r.valorPresente, 580_622_55, 1);
  perto(r.cetMes, 1.9889, 0.0001);
});

test('leasing confere com o estudo', () => {
  const r = um(exemplo(), 'LEASING');
  assert.equal(r.primeira, 15_889_77);
  assert.equal(r.final, 5_000_00);
  assert.equal(r.tributo, 14_954_88);
  assert.equal(r.total, 767_708_96);
  perto(r.valorPresente, 580_051_86, 1);
  perto(r.cetMes, 1.895, 0.0001);
  assert.equal(r.parcelas.at(-1)?.saldo, r.final);
});

test('locação confere com o estudo', () => {
  const r = um(exemplo(), 'LOCACAO');
  assert.equal(r.primeira, 17_127_50);
  assert.equal(r.total, 822_120_00);
  perto(r.valorPresente, 622_194_81, 1);
  assert.equal(r.cetMes, null);
});

test('as parcelas somam o financiado e zeram o saldo', () => {
  for (const prazo of [1, 2, 7, 13, 60, 420]) {
    for (const taxa of [0, 0.5, 1.8, 5]) {
      const e = { ...exemplo(), prazo, cdc: { ...exemplo().cdc, taxa } };
      for (const m of ['CDC_PRICE', 'CDC_SAC'] as const) {
        const r = um(e, m);
        const soma = r.parcelas.reduce((s, p) => s + p.amortizacao, 0);
        assert.equal(soma, r.base.valor, `${m} ${prazo}x ${taxa}%`);
        assert.equal(r.parcelas.at(-1)?.saldo, 0);
        assert.equal(
          r.composicao.reduce((s, c) => s + c.valor, 0),
          r.base.valor,
        );
      }
    }
  }
});

test('IOF respeita o teto de 365 dias: 3,373% quando tudo vence depois', () => {
  const e = { ...exemplo(), prazo: 420, cdc: { ...exemplo().cdc, tac: 0, financiar: false } };
  const r = um(e, 'CDC_SAC');
  const maximo = e.valor * 0.03373;
  assert.ok(r.tributo < maximo && r.tributo > maximo * 0.97);
});

test('IOF de parcela única em 31 dias', () => {
  const e = { ...exemplo(), prazo: 1, cdc: { ...exemplo().cdc, tac: 0, financiar: false } };
  // 500.000 × (0,38% + 31 × 0,0082%)
  assert.equal(um(e, 'CDC_PRICE').tributo, 3_171_00);
});

test('custos pagos na contratação saem do financiado e entram no CET', () => {
  const e = exemplo();
  e.cdc.financiar = false;
  const r = um(e, 'CDC_PRICE');
  assert.equal(r.base.valor, e.valor);
  assert.equal(r.inicial, r.tributo + e.cdc.tac);
  assert.ok(r.cetMes! > 1.8);
});

test('sem custos, o CET é a própria taxa', () => {
  const e = exemplo();
  e.cdc = { ...e.cdc, tac: 0, iofZero: true };
  perto(um(e, 'CDC_PRICE').cetMes, 1.8, 0.00001);
  perto(um(e, 'CDC_SAC').cetMes, 1.8, 0.00001);
  assert.equal(um(e, 'CDC_SAC').tributo, 0);
});

test('entrada reduz o financiado e conta no total', () => {
  const e = { ...exemplo(), entrada: 100_000_00 };
  const r = um(e, 'CDC_PRICE');
  assert.equal(r.inicial, 100_000_00);
  assert.equal(
    r.composicao.reduce((s, c) => s + c.valor, 0),
    r.base.valor,
  );
  assert.equal(um(e, 'LOCACAO').inicial, 0);
});

test('revenda só favorece quem fica com o bem', () => {
  const sem = exemplo();
  const com = { ...exemplo(), revenda: 200_000_00 };
  const ganho = 200_000_00 / 1.012 ** 48;
  perto(um(com, 'CDC_SAC').valorPresente, um(sem, 'CDC_SAC').valorPresente! - ganho, 1);
  assert.equal(um(com, 'LOCACAO').valorPresente, um(sem, 'LOCACAO').valorPresente);
});

test('locação usa a alíquota do mês de cada vencimento e reajusta a cada 12', () => {
  const e = { ...exemplo(), data: '2026-10-15' };
  e.locacao = { aluguel: 10_000_00, reajuste: 5 };
  const { parcelas } = um(e, 'LOCACAO');
  assert.equal(parcelas[1].valor, 10_000_00); // dez/2026: fase de teste
  assert.equal(parcelas[2].valor, 11_050_00); // jan/2027: 10,5%
  assert.equal(parcelas[12].valor - parcelas[12].tributo, 10_500_00);
});

test('falta de taxa vira pendência e não derruba as outras', () => {
  const e = exemplo();
  e.leasing.taxa = null;
  e.locacao.aluguel = null;
  const c = comparar(e, VIGENCIAS);
  assert.deepEqual(
    c.resultados.map((r) => r.modalidade),
    ['CDC_PRICE', 'CDC_SAC'],
  );
  assert.deepEqual(
    c.pendencias.map((p) => p.modalidade),
    ['LEASING', 'LOCACAO'],
  );
  assert.equal(c.melhor, 'CDC_SAC');
});

test('sem taxa de desconto não há valor presente nem melhor opção', () => {
  const c = comparar({ ...exemplo(), desconto: null }, VIGENCIAS);
  assert.equal(c.melhor, null);
  assert.ok(c.resultados.every((r) => r.valorPresente === null));
});

test('datas: fim de mês, bissexto e inválidas', () => {
  assert.equal(somarMeses('2027-01-31', 1), '2027-02-28');
  assert.equal(somarMeses('2028-01-31', 1), '2028-02-29');
  assert.equal(somarMeses('2027-11-30', 3), '2028-02-29');
  assert.ok(!dataValida('2027-02-30'));
});

test('contrato anterior às alíquotas cadastradas é recusado', () => {
  assert.throws(() => aliquotaEm(VIGENCIAS, 'CBS', '2025-12-31'), ErroDeCalculo);
  assert.throws(() => comparar({ ...exemplo(), valor: 0 }, VIGENCIAS), ErroDeCalculo);
  assert.throws(() => comparar({ ...exemplo(), entrada: 500_000_00 }, VIGENCIAS), ErroDeCalculo);
});

const taxa = (t: number, comEncargos = false) => ({
  taxa: t,
  comEncargos,
  fonte: comEncargos ? 'BC' : '',
});

test('cada banco tem o seu CDC, e a taxa geral deixa de valer', () => {
  const e = exemplo();
  e.bancos = [
    { id: '60701190', banco: 'Itaú', cdc: taxa(1.8), leasing: null },
    { id: '60746948', banco: 'Bradesco', cdc: taxa(1.5), leasing: null },
  ];
  e.cdc.taxa = 9;
  const c = comparar(e, VIGENCIAS);
  assert.deepEqual(
    c.resultados.map((r) => r.nome),
    [
      'CDC Price, Itaú',
      'CDC Price, Bradesco',
      'CDC SAC, Itaú',
      'CDC SAC, Bradesco',
      'Leasing',
      'Locação',
    ],
  );
  assert.equal(c.resultados[0].total, 778_384_51); // igual ao CDC de 1,8% sem banco
  assert.equal(c.melhor, 'CDC_SAC:60746948');
  assert.equal(c.melhorNome, 'CDC SAC, Bradesco');
});

test('taxa com encargos não paga IOF nem TAC de novo', () => {
  const e = exemplo();
  e.bancos = [{ id: '1', banco: 'Itaú', cdc: taxa(1.8, true), leasing: null }];
  const r = um(e, 'CDC_PRICE');
  assert.equal(r.tributo, 0);
  assert.equal(r.base.valor, e.valor);
  perto(r.cetMes, 1.8, 0.00001);
  assert.ok(!r.composicao.some((c) => c.rotulo === 'IOF' || c.rotulo === 'TAC'));
});

test('leasing por banco só onde há taxa; banco sem taxa vira pendência', () => {
  const e = exemplo();
  e.bancos = [
    { id: '1', banco: 'A', cdc: null, leasing: taxa(1.3) },
    { id: '2', banco: 'B', cdc: taxa(1.6), leasing: null },
  ];
  const c = comparar(e, VIGENCIAS);
  assert.deepEqual(
    c.resultados.filter((r) => r.modalidade === 'LEASING').map((r) => r.nome),
    ['Leasing, A'],
  );
  assert.deepEqual(
    c.pendencias.map((p) => p.nome),
    ['CDC Price, A', 'CDC SAC, A'],
  );
});

test('bancos repetidos, demais ou com taxa absurda são recusados', () => {
  const b = (id: string, t = 1) => ({ id, banco: id, cdc: taxa(t), leasing: null });
  for (const bancos of [[b('1'), b('1')], [b('1', 21)], [...'1234567'].map((i) => b(i))]) {
    assert.throws(() => comparar({ ...exemplo(), bancos }, VIGENCIAS), ErroDeCalculo);
  }
});
