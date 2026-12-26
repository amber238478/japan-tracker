/** 手機當地日期 YYYY-MM-DD。不能用 toISOString()：那是 UTC，日本早上 9 點前會變成前一天 */
export function localToday(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
