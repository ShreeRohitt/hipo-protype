export const SCORE_WEIGHTS = {
  act: 0.2,
  adapt: 0.3,
  align: 0.3,
  anticipate: 0.2,
} as const;

export function calcWeightedScore(
  act: number | null | undefined,
  adapt: number | null | undefined,
  align: number | null | undefined,
  anticipate: number | null | undefined
): number | null {
  if (act == null || adapt == null || align == null || anticipate == null) {
    return null;
  }

  const raw =
    act * SCORE_WEIGHTS.act +
    adapt * SCORE_WEIGHTS.adapt +
    align * SCORE_WEIGHTS.align +
    anticipate * SCORE_WEIGHTS.anticipate;

  return Math.round(raw * 100) / 100;
}
