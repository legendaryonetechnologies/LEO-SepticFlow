import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function exportToCSV(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): void {
  const escape = (val: string | number | boolean | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val)
    if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`
    return str
  }
  const lines = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))]
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  downloadBlob(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`)
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): void {
  const data = [headers, ...rows.map((r) => r.map((v) => v ?? ''))]
  const ws = XLSX.utils.aoa_to_sheet(data)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31))
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`)
}

export function exportToPDF(params: {
  filename: string
  title: string
  subtitle?: string
  companyName?: string
  headers: string[]
  rows: (string | number | boolean | null | undefined)[][]
  footerNote?: string
}): void {
  const doc = new jsPDF({ orientation: params.headers.length > 6 ? 'landscape' : 'portrait' })
  doc.setFillColor(15, 92, 92)
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 22, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.text(`LEO SepticFlow — ${params.title}`, 14, 10)
  doc.setFontSize(8.5)
  doc.setFont('helvetica', 'normal')
  doc.text(
    `${params.companyName ?? 'Legendary One'}  |  ${params.subtitle ?? 'Administrative Demo Export'}`,
    14,
    16.5
  )

  autoTable(doc, {
    startY: 28,
    head: [params.headers],
    body: params.rows.map((r) => r.map((v) => (v === null || v === undefined ? '' : String(v)))),
    styles: { fontSize: 8, cellPadding: 2.5, textColor: [30, 36, 38] },
    headStyles: { fillColor: [22, 32, 34], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 243, 236] },
    margin: { left: 14, right: 14, bottom: 20 },
  })

  const pageCount = doc.getNumberOfPages()
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i)
    doc.setFontSize(7.5)
    doc.setTextColor(110, 120, 125)
    const footer =
      params.footerNote ??
      'Powered by Legendary One · DEMO DATA ONLY — not a certified or live operational record.'
    doc.text(footer, 14, doc.internal.pageSize.getHeight() - 8)
    doc.text(
      `Page ${i} of ${pageCount}`,
      doc.internal.pageSize.getWidth() - 28,
      doc.internal.pageSize.getHeight() - 8
    )
  }

  doc.save(params.filename.endsWith('.pdf') ? params.filename : `${params.filename}.pdf`)
}

export function exportJSONBackup(data: unknown, filename = 'leo-septicflow-backup.json'): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  downloadBlob(blob, filename)
}
