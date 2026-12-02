/**
 * Single source of truth for formatting gym and trainer ratings to 1 decimal place.
 */
export const formatRating = (value, fallback = 'No ratings') => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) {
    return fallback;
  }
  return num.toFixed(1);
};
