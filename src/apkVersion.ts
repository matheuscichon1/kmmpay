/** Só oferece APK com versionCode inteiro e maior que o instalado. */
export function isNewer(m: { versionCode: number }, installed: number) {
  return Number.isInteger(m.versionCode) && m.versionCode > installed;
}
