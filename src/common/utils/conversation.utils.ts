// Clave única de una conversación directa: el par de aficionados siempre se guarda ordenado.
export function buildPairKey(fanAId: number, fanBId: number): string {
  const [first, second] = [fanAId, fanBId].sort((a, b) => a - b);
  return `${first}:${second}`;
}
