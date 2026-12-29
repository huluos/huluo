// 复核 GPT《V1.5_Trae复核实验》的隔离性与旋钮选择
// 用法：node 隔离性检验.cjs <含 画饼鉴定所_V1.5_开发资料包 的目录>
const path = require('path')
const ROOT = process.argv[2] || '.'
const root = path.join(ROOT, '画饼鉴定所_V1.5_开发资料包') + '/'
const { run, plan, e } = require(root + '整局引擎.cjs')
const base = { quality: 70, accuracy: 75, cv: 'TRUE', originSkill: false, buy: 'NONE' }
const T = 3200

// 1) accuracy 0 vs 100：哪些字段会变（判断"死旋钮"）
const keys = ['net', 'cash', 'energy', 'face', 'nerve', 'rep', 'boss', 'complete', 'D', 'Q', 'choices', 'win', 'slot', 'proofs', 'raise', 'award', 'crisis', 'risk']
let diff = {}, pairs = 0, hitSanity = 0
for (const strategy of ['S1', 'S2', 'S3', 'S4', 'S5', 'S7', 'S8']) {
  for (const [config, w] of Object.entries(e)) {
    const seed = 3100000 + Number(config.slice(1)), p = plan(w, seed)
    const a = run({ config, seed, plan: p, strategy, mode: 'S', options: { ...base, accuracy: 0 } })
    const b = run({ config, seed, plan: p, strategy, mode: 'S', options: { ...base, accuracy: 100 } })
    pairs++
    for (const k of keys) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) diff[k] = (diff[k] || 0) + 1
    if (a.hits !== 0 || b.hits !== b.revealed) hitSanity++
  }
}
console.log('【1】accuracy 0 vs 100，对比对数', pairs)
console.log('    发生差异的字段', JSON.stringify(diff), '｜hits 未随之取极值的对数', hitSanity, '（S7 写死预测，占', T, '）')

// 2) quality（质量题正确率）才是接线旋钮：看净增/达线率/行动变化
console.log('【2】改 质量题正确率 quality（真正进入 Q→观感→绩效→钱 的旋钮）')
const rows = []
for (const strategy of ['S3', 'S5', 'S8']) {
  let baseChoices = null
  for (const quality of [0, 50, 70, 100]) {
    let net = 0, pass = 0, chg = 0, n = 0, end = {}
    for (const [config, w] of Object.entries(e)) {
      const seed = 3100000 + Number(config.slice(1)), p = plan(w, seed)
      const r = run({ config, seed, plan: p, strategy, mode: 'S', options: { ...base, quality } })
      n++; net += r.net / 100; pass += +(r.net >= +w.挑战线T * 100)
      end[r.end] = (end[r.end] || 0) + 1
      if (quality === 0) { baseChoices ??= {}; baseChoices[config] = r.choices.join() }
      else if (baseChoices[config] !== r.choices.join()) chg++
    }
    rows.push({ 策略: strategy, quality, 平均净增: (net / n).toFixed(2), 达线率: (pass / n * 100).toFixed(2), 行动改变: chg, 稳步晋升: end['稳步晋升'] || 0, 人间清醒: end['人间清醒'] || 0 })
  }
}
console.table(rows)

// 3) 深查 S3 vs S6：均值差与分布（验证 +35.42 元 / +1.75pp 的来源）
let d = [], p3 = 0, p6 = 0, n = 0
for (const [config, w] of Object.entries(e)) {
  const seed = 3100000 + Number(config.slice(1)), p = plan(w, seed)
  const a = run({ config, seed, plan: p, strategy: 'S3', mode: 'S', options: base })
  const b = run({ config, seed, plan: p, strategy: 'S6', mode: 'S', options: base })
  n++; d.push((a.net - b.net) / 100)
  p3 += +(a.net >= +w.挑战线T * 100); p6 += +(b.net >= +w.挑战线T * 100)
}
d.sort((x, y) => x - y)
const mean = d.reduce((x, y) => x + y, 0) / n
console.log('【3】S3(可选深查) vs S6(禁深查)：均值差', mean.toFixed(2), '元｜中位差', d[Math.floor(n / 2)].toFixed(2),
  '｜P90', d[Math.floor(n * 0.9)].toFixed(2), '｜达线率差', (p3 / n * 100 - p6 / n * 100).toFixed(2), 'pp',
  '｜>0', d.filter(x => x > 0).length, '=0', d.filter(x => x === 0).length, '<0', d.filter(x => x < 0).length)
