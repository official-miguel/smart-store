const money = new Intl.NumberFormat('en-KE', { maximumFractionDigits: 2 })

export function formatMoney(n: number, currency = 'KES'): string {
  const sign = currency === 'KES' ? 'KSh' : currency
  return `${sign} ${money.format(Math.round(n * 100) / 100)}`
}

export function formatQty(n: number): string {
  return new Intl.NumberFormat('en-KE', { maximumFractionDigits: 3 }).format(n)
}

/** Local calendar date as YYYY-MM-DD (not UTC, so late-evening entries land on the right day). */
export function isoDate(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(iso: string, n: number): string {
  const d = parseDate(iso)
  d.setDate(d.getDate() + n)
  return isoDate(d)
}

export function dayLabel(iso: string): string {
  const today = isoDate()
  if (iso === today) return 'Today'
  if (iso === addDays(today, -1)) return 'Yesterday'
  return parseDate(iso).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

export function shortDay(iso: string): string {
  return parseDate(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

export function timeOf(ts: string): string {
  return new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('')
}
