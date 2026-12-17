/** Data local em AAAA-MM-DD (toISOString usaria UTC e viraria o dia à noite). */
export function hoje(somarDias = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + somarDias);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
