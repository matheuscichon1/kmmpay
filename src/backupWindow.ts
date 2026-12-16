/** Envia só entre 03:00 e 05:59 e no máximo uma vez a cada 20 h. */
const START_HOUR = 3;
const END_HOUR = 6;

export function inBackupWindow(now: Date, last: number) {
  const h = now.getHours();
  return h >= START_HOUR && h < END_HOUR && now.getTime() - last > 20 * 3600_000;
}

