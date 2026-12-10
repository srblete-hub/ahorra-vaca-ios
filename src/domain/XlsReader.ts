// Port de domain/XlsReader.kt: lector mínimo del Excel antiguo (.xls, Excel 97–2003, formato BIFF8 dentro de un
// contenedor OLE2 / Compound File), sin librerías, sobre Uint8Array.
// Lee la primera hoja: textos (tabla compartida y celdas de texto), números, RK, MULRK y resultados de fórmulas.
// Es lo que exportan muchos bancos españoles como "Excel".

const SIG = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]

/** ISO-8859-1 de verdad (TextDecoder('latin1') sería Windows-1252). */
const latin1 = { decode(b: Uint8Array): string { let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return s } }
/** UTF-16LE sin quitar un BOM inicial (como Charsets.UTF_16LE de Java). */
const utf16 = new TextDecoder('utf-16le', { ignoreBOM: true })

/** Concatenar trozos de bytes (ByteArrayOutputStream). */
function concat(parts: Uint8Array[]): Uint8Array {
  const n = parts.reduce((a, p) => a + p.length, 0)
  const out = new Uint8Array(n)
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}

/** Double.toString() de Java para los números de las celdas ("1234.0", "-23.45", "1.0E-5"). */
function javaDouble(d: number): string {
  if (!Number.isFinite(d)) return Number.isNaN(d) ? 'NaN' : d > 0 ? 'Infinity' : '-Infinity'
  const a = Math.abs(d)
  if (a !== 0 && (a < 1e-3 || a >= 1e7)) {
    // Notación científica de Java: 1.0E7, 1.234E-5
    const [m, e] = d.toExponential().split('e')
    return (m.includes('.') ? m : m + '.0') + 'E' + Number(e)
  }
  const s = String(d)
  return s.includes('.') || s.includes('e') ? s : s + '.0'
}

export const XlsReader = {
  isXls(b: Uint8Array): boolean { return b.length >= 512 && SIG.every((v, i) => b[i] === v) },

  read(bytes: Uint8Array): string[][] {
    const wb = workbookStream(bytes)
    return wb == null ? [] : cells(wb)
  },
}

// ---------- Contenedor OLE2 (Compound File) ----------

function workbookStream(b: Uint8Array): Uint8Array | null {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const i16 = (p: number) => dv.getInt16(p, true)
  const i32 = (p: number) => dv.getInt32(p, true)
  const secSize = 1 << i16(0x1e)
  const miniSize = 1 << i16(0x20)
  const nFat = i32(0x2c)
  const dirStart = i32(0x30)
  const miniCutoff = i32(0x38)
  const miniFatStart = i32(0x3c)
  let difatNext = i32(0x44)
  if (secSize <= 0 || secSize > 1 << 16 || miniSize <= 0) return null
  const off = (sec: number) => 512 + sec * secSize
  const intAt = (pos: number) => (pos >= 0 && pos + 4 <= b.length ? i32(pos) : -2)

  // Sectores de la FAT: los 109 de la cabecera y, si hay más, la cadena DIFAT.
  const fatSecs: number[] = []
  for (let i = 0; i < 109; i++) { const s = i32(0x4c + i * 4); if (s >= 0) fatSecs.push(s) }
  let guard = 0
  while (difatNext >= 0 && guard++ < 10000) {
    const base = off(difatNext)
    for (let i = 0; i < secSize / 4 - 1; i++) { const s = intAt(base + i * 4); if (s >= 0) fatSecs.push(s) }
    difatNext = intAt(base + secSize - 4)
  }
  const per = secSize / 4
  const fat = new Int32Array(fatSecs.slice(0, Math.max(nFat, fatSecs.length)).length * per)
  fatSecs.forEach((s, i) => { for (let j = 0; j < per; j++) { const idx = i * per + j; if (idx < fat.length) fat[idx] = intAt(off(s) + j * 4) } })

  const chain = (start: number, table: Int32Array): number[] => {
    const out: number[] = []
    let s = start; let g = 0
    while (s >= 0 && s < table.length && g++ < 1_000_000) { out.push(s); s = table[s] }
    return out
  }
  const readChain = (start: number, size: number): Uint8Array => {
    const parts: Uint8Array[] = []
    for (const s of chain(start, fat)) {
      const o = off(s); if (o >= b.length) break
      parts.push(b.subarray(o, o + Math.min(secSize, b.length - o)))
    }
    const all = concat(parts)
    return size >= 0 && size <= all.length ? all.slice(0, size) : all
  }

  // Directorio: busca "Workbook" (o "Book").
  const dir = readChain(dirStart, -1)
  const ddv = new DataView(dir.buffer, dir.byteOffset, dir.byteLength)
  let rootStart = -1; let rootSize = 0
  let target: [number, number] | null = null
  for (let e = 0; e < Math.floor(dir.length / 128); e++) {
    const base = e * 128
    const nameLen = ddv.getInt16(base + 64, true)
    if (nameLen <= 2) continue
    const name = utf16.decode(dir.subarray(base, base + Math.min(64, nameLen - 2)))
    const type = (dir[base + 66] << 24) >> 24
    const start = ddv.getInt32(base + 116, true)
    const size = ddv.getUint32(base + 120, true)
    if (type === 5) { rootStart = start; rootSize = size }
    if (type === 2 && (name === 'Workbook' || name === 'Book') && target == null) target = [start, size]
  }
  if (target == null) return null
  const [start, size] = target
  if (size >= miniCutoff) return readChain(start, size)
  // Flujo pequeño: va en el "mini stream" de la raíz.
  const mini = readChain(rootStart, rootSize)
  const miniFatBytes = readChain(miniFatStart, -1)
  const mdv = new DataView(miniFatBytes.buffer, miniFatBytes.byteOffset, miniFatBytes.byteLength)
  const miniFat = new Int32Array(Math.floor(miniFatBytes.length / 4))
  for (let i = 0; i < miniFat.length; i++) miniFat[i] = mdv.getInt32(i * 4, true)
  const parts: Uint8Array[] = []
  for (const s of chain(start, miniFat)) { const o = s * miniSize; if (o < mini.length) parts.push(mini.subarray(o, o + Math.min(miniSize, mini.length - o))) }
  const out = concat(parts)
  return out.slice(0, Math.min(size, out.length))
}

// ---------- Registros BIFF8 ----------

function cells(wb: Uint8Array): string[][] {
  const dv = new DataView(wb.buffer, wb.byteOffset, wb.byteLength)
  // Primero: todos los registros (tipo, datos).
  const recs: Array<[number, Uint8Array]> = []
  let p = 0
  while (p + 4 <= wb.length) {
    const type = dv.getUint16(p, true)
    const len = dv.getUint16(p + 2, true)
    if (p + 4 + len > wb.length) break
    recs.push([type, wb.subarray(p + 4, p + 4 + len)])
    p += 4 + len
  }
  const sst = readSst(recs)
  const grid = new Map<number, Map<number, string>>()
  const put = (r: number, c: number, v: string) => { let row = grid.get(r); if (!row) { row = new Map(); grid.set(r, row) } row.set(c, v) }
  const num = (d: number) => (d === Math.floor(d) && Math.abs(d) < 1e15 ? `${Math.trunc(d)}.0` : javaDouble(d))
  const rk = (v: number): number => {
    let d: number
    if ((v & 2) !== 0) d = v >> 2
    else {
      const tmp = new DataView(new ArrayBuffer(8))
      tmp.setInt32(0, v & ~3, false) // los 30 bits altos del double; los 32 bajos, a cero
      tmp.setInt32(4, 0, false)
      d = tmp.getFloat64(0, false)
    }
    return (v & 1) !== 0 ? d / 100 : d
  }
  let sheets = 0; let inSheet = false; let pendingFormula: [number, number] | null = null
  for (const [type, d] of recs) {
    const r = new DataView(d.buffer, d.byteOffset, d.byteLength)
    const u16 = (o: number) => r.getUint16(o, true)
    switch (type) {
      case 0x0809: { // BOF: la primera hoja de cálculo
        const kind = d.length >= 4 ? u16(2) : 0
        if (kind === 0x0010) { sheets++; inSheet = sheets === 1 }
        break
      }
      case 0x000a: if (inSheet) inSheet = false; break // EOF
      case 0x00fd: if (inSheet && d.length >= 10) put(u16(0), u16(2), sst[r.getInt32(6, true)] ?? ''); break
      case 0x0203: if (inSheet && d.length >= 14) put(u16(0), u16(2), num(r.getFloat64(6, true))); break
      case 0x027e: if (inSheet && d.length >= 10) put(u16(0), u16(2), num(rk(r.getInt32(6, true)))); break
      case 0x00bd: if (inSheet && d.length >= 6) {
        const row = u16(0); const first = u16(2)
        const n = Math.floor((d.length - 6) / 6)
        for (let i = 0; i < n; i++) put(row, first + i, num(rk(r.getInt32(4 + i * 6 + 2, true))))
      } break
      case 0x0204: if (inSheet && d.length >= 9) {
        const cch = u16(6); const high = (d[8] & 1) !== 0
        const s = high ? utf16.decode(d.subarray(9, 9 + Math.min(cch * 2, d.length - 9))) : latin1.decode(d.subarray(9, 9 + Math.min(cch, d.length - 9)))
        put(u16(0), u16(2), s)
      } break
      case 0x0006: if (inSheet && d.length >= 14) { // fórmula: resultado numérico, o el texto llega en el siguiente STRING
        const row = u16(0); const col = u16(2)
        if (u16(12) === 0xffff) { if (d[6] === 0) pendingFormula = [row, col] } else put(row, col, num(r.getFloat64(6, true)))
      } break
      case 0x0207: if (inSheet && pendingFormula != null) {
        const [row, col] = pendingFormula
        if (d.length >= 3) {
          const cch = u16(0); const high = (d[2] & 1) !== 0
          put(row, col, high ? utf16.decode(d.subarray(3, 3 + Math.min(cch * 2, d.length - 3))) : latin1.decode(d.subarray(3, 3 + Math.min(cch, d.length - 3))))
        }
        pendingFormula = null
      } break
    }
  }
  return [...grid.keys()].sort((a, b) => a - b).map((k) => {
    const row = grid.get(k)!
    const max = Math.max(...row.keys())
    const out: string[] = []
    for (let i = 0; i <= max; i++) out.push(row.get(i) ?? '')
    return out
  })
}

/** Tabla de textos compartidos (SST), con sus registros CONTINUE, que pueden cortar un texto por la mitad. */
function readSst(recs: Array<[number, Uint8Array]>): string[] {
  const i = recs.findIndex((x) => x[0] === 0x00fc)
  if (i < 0) return []
  const segs: Uint8Array[] = [recs[i][1]]
  let j = i + 1
  while (j < recs.length && recs[j][0] === 0x003c) { segs.push(recs[j][1]); j++ }
  if (segs[0].length < 8) return []
  let seg = 0; let pos = 8
  const avail = () => segs[seg].length - pos
  const next = (): boolean => { if (seg + 1 >= segs.length) return false; seg++; pos = 0; return true }
  const u8 = (): number => { if (avail() < 1 && !next()) return 0; return segs[seg][pos++] }
  const u16 = (): number => u8() | (u8() << 8)
  const u32 = (): number => (u16() | (u16() << 16)) | 0
  const skip = (n: number) => { let left = n; while (left > 0) { if (avail() <= 0 && !next()) return; const k = Math.min(left, avail()); pos += k; left -= k } }
  const unique = new DataView(segs[0].buffer, segs[0].byteOffset + 4, 4).getInt32(0, true)
  const count = Math.min(200_000, Math.max(0, unique))
  const out: string[] = []
  for (let n = 0; n < count; n++) {
    if (avail() <= 0 && !next()) return out
    const cch = u16(); let flags = u8()
    const rich = (flags & 0x08) !== 0; const ext = (flags & 0x04) !== 0
    const runs = rich ? u16() : 0
    const extLen = ext ? u32() : 0
    let sb = ''; let left = cch
    while (left > 0) {
      if (avail() <= 0) { if (!next()) break; flags = u8() } // al continuar, nuevo byte de opciones
      const high = (flags & 1) !== 0
      const take = high ? Math.min(left, Math.floor(avail() / 2)) : Math.min(left, avail())
      if (take <= 0) { if (!next()) break; flags = u8(); continue }
      if (high) { sb += utf16.decode(segs[seg].subarray(pos, pos + take * 2)); pos += take * 2 } else { sb += latin1.decode(segs[seg].subarray(pos, pos + take)); pos += take }
      left -= take
    }
    skip(runs * 4); skip(extLen)
    out.push(sb)
  }
  return out
}
