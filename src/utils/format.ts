export function formatCurrency(amount: number, currencySymbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return `${currencySymbol}${safe.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatCurrencyCompact(amount: number, currencySymbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return `${currencySymbol}${safe.toLocaleString('en-IN', {
    maximumFractionDigits: 0,
  })}`
}

export function formatDate(iso: string | undefined | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatDateTime(iso: string | undefined | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

export function formatTime(iso: string | undefined | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function toDateInputValue(iso: string | undefined | null): string {
  if (!iso) return new Date().toISOString().slice(0, 10)
  return iso.slice(0, 10)
}

export function toDateTimeInputValue(iso: string | undefined | null): string {
  if (!iso) return new Date().toISOString().slice(0, 16)
  return iso.slice(0, 16)
}
