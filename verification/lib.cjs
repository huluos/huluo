// 独立 CSV 读取器（不使用被校验脚本的 read()）
const fs = require('fs')
function parse(file) {
  const raw = fs.readFileSync(file, 'utf8')
  const hasBOM = raw.charCodeAt(0) === 0xfeff
  const text = hasBOM ? raw.slice(1) : raw
  const lines = text.split(/\r?\n/)
  const trailing = lines[lines.length - 1] === ''
  if (trailing) lines.pop()
  const head = lines[0].slice(1, -1).split('","')
  const rows = []
  const bad = []
  for (let i = 1; i < lines.length; i++) {
    const l = lines[i]
    if (!l.startsWith('"') || !l.endsWith('"')) { bad.push({ line: i + 1, why: 'no-quote-wrap' }); continue }
    const f = l.slice(1, -1).split('","')
    if (f.length !== head.length) { bad.push({ line: i + 1, why: 'field-count', got: f.length, want: head.length }); continue }
    const o = {}
    head.forEach((h, j) => o[h] = f[j])
    Object.defineProperty(o, '__line', { value: i + 1, enumerable: false })
    rows.push(o)
  }
  return { head, rows, bad, hasBOM, lineCount: lines.length, crlf: /\r\n/.test(raw), quotedQuotes: (raw.match(/""/g) || []).length }
}
function profile(rows, head) {
  const out = {}
  for (const h of head) {
    const vals = rows.map(r => r[h])
    const empty = vals.filter(v => v === '' || v === undefined).length
    const uniq = new Set(vals)
    out[h] = { empty, distinct: uniq.size, sample: uniq.size <= 12 ? [...uniq] : [...uniq].slice(0, 6) }
  }
  return out
}
module.exports = { parse, profile }
