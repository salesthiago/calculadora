/**
 * Tabelas da calculadora, no mesmo banco do Portal Quebec e em um schema separado.
 * Nada aqui cria, altera ou apaga tabelas do portal. Tudo é IF NOT EXISTS: o backend
 * aplica o script sozinho na primeira chamada.
 */
export const SCHEMA_SQL = `
CREATE SCHEMA IF NOT EXISTS calculadora;

-- Quem usa a calculadora. O administrador do portal (perfil ADM) entra sem estar aqui.
CREATE TABLE IF NOT EXISTS calculadora.acesso (
  login         VARCHAR(25)  PRIMARY KEY,
  papel         VARCHAR(10)  NOT NULL CHECK (papel IN ('USUARIO', 'FISCAL')),
  alterado_em   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  alterado_por  VARCHAR(25)  NOT NULL
);

-- Sessões próprias: um token da calculadora não abre o portal, e vice-versa.
-- senha_marca: trocar a senha no portal derruba as sessões daqui.
CREATE TABLE IF NOT EXISTS calculadora.sessao (
  token_hash   CHAR(64)     PRIMARY KEY,
  login        VARCHAR(25)  NOT NULL,
  senha_marca  CHAR(64)     NOT NULL,
  expira_em    TIMESTAMPTZ  NOT NULL,
  ip           VARCHAR(45)  NOT NULL DEFAULT '',
  criado_em    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sessao_login ON calculadora.sessao (login);

-- Cada linha vale até a véspera do início seguinte do mesmo código.
CREATE TABLE IF NOT EXISTS calculadora.aliquota (
  codigo        VARCHAR(20)   NOT NULL,
  inicio        DATE          NOT NULL,
  percentual    NUMERIC(9,6)  NOT NULL CHECK (percentual BETWEEN 0 AND 100),
  fonte         VARCHAR(200)  NOT NULL DEFAULT '',
  alterado_em   TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  alterado_por  VARCHAR(25)   NOT NULL DEFAULT '',
  PRIMARY KEY (codigo, inicio)
);
INSERT INTO calculadora.aliquota (codigo, inicio, percentual, fonte) VALUES
  ('IOF_DIARIO',    '2025-06-11', 0.0082, 'Decreto 6.306/2007, art. 7º, redação do Decreto 12.499/2025'),
  ('IOF_ADICIONAL', '2025-06-11', 0.38,   'Decreto 6.306/2007, art. 7º, § 15'),
  ('ISS_LEASING',   '2025-06-11', 2,      'Valor inicial para simulação. Confirmar a alíquota do município'),
  ('CBS',           '2026-01-01', 0,      'Ano de teste, sem recolhimento'),
  ('CBS',           '2027-01-01', 10.4,   'Referência de 10,5% aprovada pelo Senado, menos 0,1 ponto'),
  ('IBS',           '2026-01-01', 0,      'Ano de teste, sem recolhimento'),
  ('IBS',           '2027-01-01', 0.1,    'Transição de 2027 e 2028. Muda a partir de 2029')
ON CONFLICT DO NOTHING;

-- Guarda as alíquotas usadas e o resultado inteiro: um cálculo antigo não muda sozinho.
CREATE TABLE IF NOT EXISTS calculadora.simulacao (
  id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  descricao   VARCHAR(80)  NOT NULL,
  entrada     JSONB        NOT NULL,
  vigencias   JSONB        NOT NULL,
  comparacao  JSONB        NOT NULL,
  login       VARCHAR(25)  NOT NULL,
  criado_em   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS simulacao_data ON calculadora.simulacao (criado_em DESC);

-- Cópia das taxas do Banco Central, para não depender da API a cada simulação.
CREATE TABLE IF NOT EXISTS calculadora.taxa_bc (
  chave          VARCHAR(30)  PRIMARY KEY,
  dados          JSONB        NOT NULL,
  atualizado_em  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  tentado_em     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS calculadora.auditoria (
  id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  data     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  usuario  VARCHAR(25)  NOT NULL,
  acao     VARCHAR(20)  NOT NULL,
  alvo     VARCHAR(40)  NOT NULL DEFAULT '',
  ip       VARCHAR(45)  NOT NULL DEFAULT '',
  detalhe  TEXT         NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS auditoria_data ON calculadora.auditoria (data);
`;
