# Calculadora de projetos

Compara CDC (Price e SAC), leasing e locação para um projeto, com IOF, ISS, CBS e IBS. Angular 22 com PO UI 22, backend em Node na Vercel e o mesmo banco Neon do Portal Quebec (`quebec-dp`).

```
Navegador ──(X-Calc-Token)──▶ api/calculadora.ts ──▶ PostgreSQL do Portal Quebec
 motor/ (resposta imediata)     motor/ (recalcula ao salvar)
```

## O que fica no banco

| Onde                                | O quê                                                              |
| ----------------------------------- | ------------------------------------------------------------------ |
| `public.portal_usuario` (do portal) | Login e senha. A calculadora só grava o contador de senhas erradas |
| schema `calculadora`                | Acessos, sessões, alíquotas, simulações e auditoria                |

As tabelas do schema `calculadora` são criadas sozinhas na primeira chamada. Nenhuma tabela do portal é criada ou alterada.

## Quem entra

- O **administrador do portal** (perfil `ADM`) entra direto e libera os outros em **Acessos**.
- **Simula**: faz, salva e vê as simulações de todos. Exclui só as próprias.
- **Simula e altera alíquotas**: também cadastra vigências em **Alíquotas**.
- Senha provisória: a pessoa precisa antes criar a senha no Portal Quebec.
- Inativar, bloquear ou trocar a senha no portal derruba a sessão daqui.

## Pastas

| Pasta             | O que é                                                  |
| ----------------- | -------------------------------------------------------- |
| `motor/`          | Cálculo puro, com testes. Usado pela tela e pelo backend |
| `server/`, `api/` | Backend e a entrada dele na Vercel                       |
| `src/`            | Telas                                                    |
| `src/styles/`     | Cópia do visual do `quebec-dp`. Mudou lá, mude aqui      |

## Regras do cálculo

- Valores em centavos inteiros. A última parcela absorve o arredondamento.
- **IOF:** sobre a amortização de cada parcela, por dia corrido até 365 dias, mais o adicional. Quando é financiado, entra no principal e também paga IOF.
- **CET:** taxa que iguala o valor recebido às parcelas. **Valor presente:** pagamentos descontados pela taxa informada.
- **Bancos:** até 6 por simulação. Com bancos, o CDC é calculado para cada um.
- **Alíquotas com vigência:** IOF e ISS pela data do contrato; CBS e IBS pelo mês de cada aluguel.
- Cada simulação salva guarda as alíquotas e o resultado. Alterar uma alíquota não muda o que já foi salvo.

## Taxas do Banco Central

O backend (`server/banco-central.ts`) consulta as APIs abertas e guarda uma cópia por 12 horas em `calculadora.taxa_bc`. Se a API cair, vale a última cópia e a tela avisa.

| Uso                               | Fonte                                                                                                                    |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| CDC e leasing sem banco escolhido | SGS, médias para empresas: 25447 e 25448 (financiamento de veículos e de outros bens), 25450 e 25451 (leasing)           |
| CDC por banco                     | Olinda `taxaJuros`, `ConsultaUnificada`: capital de giro prefixado para empresas, 210101 (até 365 dias) e 211101 (acima) |

- O Banco Central **não publica** CDC de bens nem leasing **por banco** para empresas. Capital de giro é a referência mais próxima, e a tela diz isso.
- A taxa por banco já inclui encargos fiscais e operacionais. Com ela, o motor não soma IOF nem TAC.
- Taxa digitada sempre prevalece e é tratada como juros puros: IOF e TAC entram na conta.

Ainda não entram: CBS e IBS do leasing, créditos de CBS e IBS, efeito no IRPJ e na CSLL, carência e parcelas intermediárias. O ISS do leasing começa em 2%, só para simular: confirme a alíquota do município.

## Rodar local

Suba antes o banco do `quebec-dp` (`docker compose up -d` e `npm run criar-admin`, naquele projeto) e troque a senha provisória no portal.

```bash
cp .env.example .env.local
npm install
npm run api      # backend em http://localhost:3002
npm start        # em outro terminal: http://localhost:4200
```

## Testes

```bash
npm test         # motor. Roda também em cada publicação na Vercel
# backend: banco local e DESCARTÁVEL, com as tabelas do portal
TEST_DATABASE_URL=postgres://portal:portal@localhost:5433/portal_teste npm run test:api
```

## Vercel

1. Importe o repositório. O `vercel.json` já define build, função e rotas.
2. Em **Storage**, abra o Neon do `quebec-dp` e conecte-o a este projeto, sem prefixo. Isso cria `DATABASE_URL`.
3. Publique de novo: a variável só vale em publicações novas.
