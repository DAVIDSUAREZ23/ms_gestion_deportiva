// Escapa los comodines de LIKE (\, %, _) para que el texto se busque de forma literal
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}
