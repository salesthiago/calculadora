const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const DECIMAL = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** O motor trabalha em centavos inteiros; a tela, em reais. */
export function reais(centavos: number): string {
  return REAIS.format(centavos / 100);
}

export function decimal(centavos: number): string {
  return DECIMAL.format(centavos / 100);
}

export function percentual(v: number, casas = 2): string {
  return `${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: casas })}%`;
}

/** AAAA-MM-DD -> DD/MM/AAAA, sem passar por fuso. */
export function dataBr(data: string): string {
  return data.slice(0, 10).split('-').reverse().join('/');
}
