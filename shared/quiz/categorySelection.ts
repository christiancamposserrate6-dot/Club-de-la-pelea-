/** Selección pura de categorías para el tablero. No conoce base de datos ni UI. */

function shuffle<T>(values: T[], random: () => number): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Devuelve cinco IDs distintos. Prioriza categorías que no aparecen en el
 * historial y solo reutiliza cuando ya no quedan cinco categorías nuevas.
 */
export function chooseAutomaticCategoryIds(
  candidateIds: number[],
  history: number[][] = [],
  random = Math.random,
): number[] {
  const unique = [...new Set(candidateIds)];
  if (unique.length < 5) throw new Error("Se necesitan al menos cinco categorías disponibles");

  const used = new Set(history.flat());
  const fresh = shuffle(unique.filter(id => !used.has(id)), random);
  const recycled = shuffle(unique.filter(id => used.has(id)), random);
  return [...fresh, ...recycled].slice(0, 5);
}
