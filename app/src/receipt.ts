import { formatMoney, formatQty, parseDate } from './format'
import type { Entry } from './supabase'

/** One line on a receipt: name, small detail under it, amount on the right. */
interface Line {
  name: string
  detail: string
  amount: number
}

/** A block of lines, optionally with a heading and its own subtotal (e.g. one day, or "Items"). */
interface Section {
  heading?: string
  subtotal?: number
  lines: Line[]
}

interface Receipt {
  storeName: string
  periodLabel: string
  countLabel: string
  sections: Section[]
  total: number
  preparedBy?: string
  filename: string
}

const W = 600
const PAD = 36
const ROW = 54
const HEAD = 42
const INK = '#0a0a0a'
const DIM = '#6b716b'
const GREEN = '#12813a'
const LINE = '#e2e4e2'
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'

const counted = (entries: Entry[]) => entries.filter((e) => !e.voided_at)
const plural = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`
const slug = (s: string) => s.replace(/[^\w-]+/g, '-').toLowerCase()

function entryLine(e: Entry): Line {
  return { name: e.item, detail: `${formatQty(e.quantity)} ${e.unit ?? ''} × ${formatMoney(e.unit_price)}`.replace(/\s+×/, ' ×'), amount: e.total }
}

function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = '/logo.svg'
  })
}

/** Cuts text with "…" so it fits in `max` pixels. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text
  let t = text
  while (t.length > 1 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1)
  return `${t}…`
}

function dashed(ctx: CanvasRenderingContext2D, y: number) {
  ctx.save()
  ctx.strokeStyle = LINE
  ctx.lineWidth = 1.5
  ctx.setLineDash([6, 5])
  ctx.beginPath()
  ctx.moveTo(PAD, y)
  ctx.lineTo(W - PAD, y)
  ctx.stroke()
  ctx.restore()
}

/** Draws the receipt on a canvas and downloads it as a PNG (easy to share on WhatsApp or print). */
async function render(r: Receipt) {
  const logo = await loadLogo()
  const lineCount = r.sections.reduce((s, sec) => s + sec.lines.length, 0)
  const body = r.sections.reduce((s, sec) => s + (sec.heading ? HEAD : 0) + sec.lines.length * ROW, 0) || ROW
  const height = 250 + body + 150
  // Very long receipts are drawn at normal resolution so the image stays within browser limits.
  const scale = height * 2 > 30000 ? 1 : 2
  const canvas = document.createElement('canvas')
  canvas.width = W * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  ctx.textBaseline = 'top'

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, height)
  ctx.fillStyle = '#1db954'
  ctx.fillRect(0, 0, W, 8)

  // Header
  let y = 44
  if (logo) ctx.drawImage(logo, PAD, y, 52, 52)
  const hx = logo ? PAD + 66 : PAD
  ctx.fillStyle = INK
  ctx.font = `700 24px ${FONT}`
  ctx.fillText(fit(ctx, r.storeName, W - hx - PAD), hx, y + 2)
  ctx.fillStyle = DIM
  ctx.font = `500 15px ${FONT}`
  ctx.fillText('Purchase receipt', hx, y + 32)

  y += 80
  ctx.fillStyle = INK
  ctx.font = `600 16px ${FONT}`
  ctx.fillText(fit(ctx, r.periodLabel, W - PAD * 2 - 130), PAD, y)
  ctx.fillStyle = DIM
  ctx.font = `500 14px ${FONT}`
  ctx.textAlign = 'right'
  ctx.fillText(r.countLabel, W - PAD, y + 1)
  ctx.textAlign = 'left'

  y += 36
  dashed(ctx, y)
  y += 14
  ctx.fillStyle = DIM
  ctx.font = `600 12px ${FONT}`
  ctx.fillText('ITEM', PAD, y)
  ctx.textAlign = 'right'
  ctx.fillText('AMOUNT', W - PAD, y)
  ctx.textAlign = 'left'
  y += 28

  if (lineCount === 0) {
    ctx.fillStyle = DIM
    ctx.font = `500 15px ${FONT}`
    ctx.fillText('No items in this period.', PAD, y + 8)
    y += ROW
  }

  for (const sec of r.sections) {
    if (sec.heading) {
      ctx.fillStyle = '#f2f4f2'
      ctx.fillRect(PAD - 10, y - 8, W - PAD * 2 + 20, 30)
      ctx.fillStyle = INK
      ctx.font = `700 14px ${FONT}`
      ctx.fillText(sec.heading, PAD, y)
      if (sec.subtotal !== undefined) {
        ctx.textAlign = 'right'
        ctx.fillText(formatMoney(sec.subtotal), W - PAD, y)
        ctx.textAlign = 'left'
      }
      y += HEAD
    }
    for (const l of sec.lines) {
      ctx.fillStyle = INK
      ctx.font = `600 16px ${FONT}`
      ctx.fillText(fit(ctx, l.name, W - PAD * 2 - 150), PAD, y)
      ctx.textAlign = 'right'
      ctx.fillText(formatMoney(l.amount), W - PAD, y)
      ctx.textAlign = 'left'
      ctx.fillStyle = DIM
      ctx.font = `500 13px ${FONT}`
      ctx.fillText(fit(ctx, l.detail, W - PAD * 2), PAD, y + 22)
      y += ROW
    }
  }

  dashed(ctx, y)
  y += 22
  ctx.fillStyle = INK
  ctx.font = `700 18px ${FONT}`
  ctx.fillText('TOTAL', PAD, y + 4)
  ctx.fillStyle = GREEN
  ctx.font = `800 26px ${FONT}`
  ctx.textAlign = 'right'
  ctx.fillText(formatMoney(r.total), W - PAD, y)
  ctx.textAlign = 'left'
  y += 54
  dashed(ctx, y)

  y += 20
  ctx.fillStyle = DIM
  ctx.font = `500 13px ${FONT}`
  const made = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  ctx.fillText(`Prepared ${r.preparedBy ? `by ${r.preparedBy} ` : ''}on ${made}`, PAD, y)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#9aa09a'
  ctx.font = `500 12px ${FONT}`
  ctx.fillText('@ trillionaire designs', W / 2, height - 34)

  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
  if (!blob) return
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = r.filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/**
 * Receipt for one day. Only counted entries go on it:
 * deleted entries and old versions of edited entries are left out.
 */
export function downloadReceipt({ storeName, date, entries, preparedBy }: { storeName: string; date: string; entries: Entry[]; preparedBy?: string }) {
  const items = counted(entries)
  return render({
    storeName,
    periodLabel: parseDate(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    countLabel: plural(items.length, 'item'),
    sections: [{ lines: items.map(entryLine) }],
    total: items.reduce((s, e) => s + e.total, 0),
    preparedBy,
    filename: `receipt-${slug(storeName)}-${date}.png`,
  })
}

export type ReceiptPeriod = 'week' | 'month' | 'year'

/** Items added up across a period: "Sugar 2kg — 40 pcs · bought 12× · avg KSh 250". */
function itemSection(items: Entry[]): Section {
  const map = new Map<string, { name: string; qty: number; unit: string | null; total: number; count: number }>()
  for (const e of items) {
    const k = e.item.trim().toLowerCase()
    const g = map.get(k) ?? { name: e.item.trim(), qty: 0, unit: e.unit, total: 0, count: 0 }
    g.qty += e.quantity
    g.total += e.total
    g.count += 1
    map.set(k, g)
  }
  return {
    heading: 'Items',
    lines: [...map.values()]
      .sort((a, b) => b.total - a.total)
      .map((g) => ({
        name: g.name,
        detail: `${formatQty(g.qty)} ${g.unit ?? ''} · bought ${g.count}× · avg ${formatMoney(g.total / Math.max(g.qty, 1e-9))} each`.replace(/\s+·/, ' ·'),
        amount: g.total,
      })),
  }
}

/**
 * Receipt for a week, month or year. Weekly lists every entry day by day;
 * monthly and yearly add items up (yearly also shows each month's total).
 * Deleted entries and old versions of edited entries are left out.
 */
export function downloadPeriodReceipt({
  storeName,
  period,
  from,
  to,
  label,
  entries,
  preparedBy,
}: {
  storeName: string
  period: ReceiptPeriod
  from: string
  to: string
  label: string
  entries: Entry[]
  preparedBy?: string
}) {
  const items = counted(entries).filter((e) => e.entry_date >= from && e.entry_date <= to)
  const total = items.reduce((s, e) => s + e.total, 0)
  let sections: Section[]

  if (period === 'week' && items.length <= 400) {
    const byDay = new Map<string, Entry[]>()
    for (const e of [...items].sort((a, b) => (a.entry_date === b.entry_date ? a.created_at.localeCompare(b.created_at) : a.entry_date.localeCompare(b.entry_date)))) {
      byDay.set(e.entry_date, [...(byDay.get(e.entry_date) ?? []), e])
    }
    sections = [...byDay.entries()].map(([d, list]) => ({
      heading: parseDate(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' }),
      subtotal: list.reduce((s, e) => s + e.total, 0),
      lines: list.map(entryLine),
    }))
  } else if (period === 'year') {
    const months = new Map<string, { total: number; count: number }>()
    for (const e of items) {
      const k = e.entry_date.slice(0, 7)
      const m = months.get(k) ?? { total: 0, count: 0 }
      m.total += e.total
      m.count += 1
      months.set(k, m)
    }
    const byMonth: Section = {
      heading: 'By month',
      lines: [...months.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, m]) => ({
          name: parseDate(`${k}-01`).toLocaleDateString('en-GB', { month: 'long' }),
          detail: plural(m.count, 'entry').replace('entrys', 'entries'),
          amount: m.total,
        })),
    }
    sections = items.length ? [byMonth, itemSection(items)] : []
  } else {
    sections = items.length ? [itemSection(items)] : []
  }

  const days = new Set(items.map((e) => e.entry_date)).size
  return render({
    storeName,
    periodLabel: label,
    countLabel: `${plural(items.length, 'item')} · ${plural(days, 'day')}`,
    sections,
    total,
    preparedBy,
    filename: `receipt-${slug(storeName)}-${period}-${from}-to-${to}.png`,
  })
}
