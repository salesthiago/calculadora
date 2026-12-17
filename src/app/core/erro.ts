/** Extrai a mensagem de erro da resposta do backend. */
export function mensagemErro(
  err: unknown,
  padrao = 'Não foi possível concluir a operação',
): string {
  const e = err as { status?: number; error?: unknown };
  const corpo = e?.error;
  if (corpo && typeof corpo === 'object') {
    const c = corpo as Record<string, unknown>;
    const msg = c['errorMessage'] ?? c['message'] ?? c['detailedMessage'];
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  if (
    typeof corpo === 'string' &&
    corpo.trim() &&
    corpo.length < 300 &&
    !corpo.trim().startsWith('<')
  ) {
    return corpo;
  }
  if (e?.status === 0) return 'Sem comunicação com o servidor';
  return padrao;
}
