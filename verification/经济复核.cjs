// 经济表独立复核（整数分运算，口径按策划案 §6.2/§6.3/§6.3a/§6.5/§4.1/§4.3/§4.4）
// 用法：把 V1.4经济对照.csv 与本脚本放同一目录，node 经济复核.cjs
const { parse } = require('./lib.cjs')
const E = parse('V1.4经济对照.csv').rows
const R = Math.round
const JOB = { 运营: [1050000, 65, 1200], 产品: [1100000, 70, 1000], 技术: [1150000, 70, 900], 销售: [1000000, 50, 1800], 设计: [1050000, 65, 1200] } // 基准(分)/固定占比% /专项(元)
const ORIGIN = { 应届: 95, 三年: 100, 镀金: 105, 转行: 98, 空窗: 96 }
const DEPOSIT = { 应届: 350000, 三年: 450000, 镀金: 550000, 转行: 400000, 空窗: 350000 }
const SCALE = { 5: 95, 50: 100, 500: 105 }
const NATURE = { 民营: 100, 公共: 98, 跨国: 103, 初创: 97 }
const OT = { 冲刺: 74, 汇报: 70, 人情: 55, 平稳: 40 }
const FAC = { 许诺: 100, 甩锅: 100, 情绪: 150, 失联: 50 }

// B：基准×系数（百分数）→ 取最近500元，正中向上
function salaryB(job, r) {
  const base = JOB[job][0]
  const v = (base / 100) * ORIGIN[r.出身] * SCALE[+r.人数] * NATURE[r.性质] / 1e6 // 元
  return 500 * Math.floor(v / 500 + 0.5)
}
// 绩效系数（百分数，保留两位小数）：锚点 F=20/35/50/60/75 → 60/80/100/120/150
function coefP(F) {
  const A = [[20, 60], [35, 80], [50, 100], [60, 120], [75, 150]]
  if (F <= 20) return 60
  if (F >= 75) return 150
  for (let i = 0; i < 4; i++) {
    const [x1, y1] = A[i], [x2, y2] = A[i + 1]
    if (F >= x1 && F <= x2) return R(y1 + (F - x1) * (y2 - y1) / (x2 - x1))
  }
}
// 应发（分）：B(元)×(固定%+浮动%×系数%)×当月系数 + 加班 + 一次性奖金
function gross(B, job, p, i, { ot = 0, otUnit = 0, bonus = 0, raiseY = 0 } = {}) {
  const f = JOB[job][1]
  const base = (B + (i >= 2 ? raiseY : 0)) * 100 * (f * 100 + (100 - f) * p) / 10000
  return R(base * (i === 1 ? 0.8 : 1)) + (ot >> (i - 1) & 1 ? otUnit * 100 : 0) + (i === 3 ? bonus * 100 : 0)
}
// 实发−生活费 = 当月净结余（分）：扣项15.5%，税档3k/9k/13k，其余25%
function net(g) {
  const ded = R(g * 155 / 1000), b = g - ded, X = Math.max(0, b - 500000)
  const tax = (3 * Math.min(X, 300000) + 10 * Math.max(0, Math.min(X - 300000, 900000))
    + 20 * Math.max(0, Math.min(X - 1200000, 1300000)) + 25 * Math.max(0, X - 2500000)) / 100
  return b - R(tax) - 500000
}
const cents = v => R(parseFloat(v) * 100)
const fails = {}
const cmp = (col, got, want, id) => {
  if (got === want) return
  const m = (fails[col] ??= { n: 0, max: 0, eg: [] })
  m.n++; m.max = Math.max(m.max, Math.abs(got - want))
  if (m.eg.length < 3) m.eg.push(`${id} 表${(want / 100).toFixed(2)} 算${(got / 100).toFixed(2)}`)
}
const legality = []
for (const r of E) {
  const id = r.配置号, job = r.岗位, f = JOB[job][1], B = salaryB(job, r)
  const fac = FAC[r.负责人], boost = r.文化 === '冲刺' ? 8 : 6
  const obs = i => R(fac * (6 + i * boost) / 100)
  const p = (i, q) => coefP(50 + 10 + (i <= q ? 5 : 0) + 0.2 * obs(i))
  // 合法性：初创只允许5/50人，其余50/500（§4.4）
  if (!(r.性质 === '初创' ? ['5', '50'] : ['50', '500']).includes(r.人数)) legality.push(`${id} ${r.性质}/${r.人数}人`)
  cmp('月薪B', B * 100, cents(r.月薪B), id)
  cmp('初始存款', DEPOSIT[r.出身], cents(r.初始存款), id)
  const c1 = p(1, 0), c2 = p(2, 0), c3 = p(3, 0)
  cmp('普通一月绩效', c1, R(parseFloat(r.普通一月绩效) * 100), id)
  cmp('普通二月绩效', c2, R(parseFloat(r.普通二月绩效) * 100), id)
  cmp('普通三月绩效', c3, R(parseFloat(r.普通三月绩效) * 100), id)
  const H = [1, 2, 3].reduce((s, i) => s + net(gross(B, job, p(i, 0), i)), 0)
  const U = [1, 2, 3].reduce((s, i) => s + net(gross(B, job, p(i, 3), i)), 0)
  const award = JOB[job][2]
  const Z = H + net(gross(B, job, c3, 3, { bonus: award })) - net(gross(B, job, c3, 3))
  const K = Math.floor(4 * Math.min(U - H, Z - H) / 25000) * 5000
  const T = H + K
  const stepY = 10 * Math.floor(K * 32 / 100000)
  const otUnit = 10 * R(K * OT[r.文化] / 100000)
  cmp('普通净增H', H, cents(r.普通净增H), id)
  cmp('全优净增U', U, cents(r.全优净增U), id)
  cmp('普通加全奖净增Z', Z, cents(r.普通加全奖净增Z), id)
  cmp('增量K', K, cents(r.增量K), id)
  cmp('挑战线T', T, cents(r.挑战线T), id)
  cmp('月薪调整额', stepY * 100, cents(r.月薪调整额), id)
  cmp('加班税前单价', otUnit * 100, cents(r.加班税前单价), id)
  cmp('专项税前额度', award * 100, cents(r.专项税前额度), id)
  cmp('普通期末余额', DEPOSIT[r.出身] + H, cents(r.普通期末余额), id)
  cmp('普通观感', obs(3), +r.普通观感, id)
  cmp('晋升实绩分', 3, +r.晋升实绩分, id)
  cmp('全优达标余量', U - T, cents(r.全优达标余量), id)
  cmp('全奖达标余量', Z - T, cents(r.全奖达标余量), id)
  // 三档固定绩效系数余额（含初始存款）
  for (const [col, kk] of [['固定0.6余额', 60], ['固定1.0余额', 100], ['固定1.5余额', 150]]) {
    const bal = [1, 2, 3].reduce((s, i) => s + net(gross(B, job, kk, i)), 0) + DEPOSIT[r.出身]
    cmp(col, bal, cents(r[col]), id)
  }
  // 情景（ot 位掩码：1=首月，3=前两月，7=三月均加班）
  const SC = {
    仅首月加班: { ot: 1 }, 仅次月加班: { ot: 2 }, 仅末月加班: { ot: 4 },
    前两月加班: { ot: 3 }, 三月均加班: { ot: 7 },
    前两月加班加专项: { ot: 3, bonus: award },
    半奖加首月加班: { ot: 1, bonus: award / 2 },
    全优加半奖: { bonus: award / 2, q: 3 },
    前两月全优末月普通: { q: 2 },
    二月调薪: { raiseY: stepY }, 三月调薪: { raise3: true },
    二月调薪加首月加班: { ot: 1, raiseY: stepY },
    二月调薪加前两月优秀: { q: 2, raiseY: stepY },
    全优加面试: { q: 3 },
    全优加专项加面试: { q: 3, bonus: award },
    首月加班加末月优秀: { ot: 1, onlyLastQ: true },
  }
  const runSc = o => [1, 2, 3].reduce((s, i) => {
    const q = o.q ?? 0
    const pp = o.onlyLastQ ? coefP(50 + 10 + (i === 3 ? 5 : 0) + 0.2 * obs(i)) : p(i, q)
    const ry = o.raise3 && i >= 3 ? stepY : (o.raiseY || 0)
    return s + net(gross(B, job, pp, i, { ot: o.ot || 0, otUnit, bonus: o.bonus || 0, raiseY: ry }))
  }, 0)
  for (const [col, o] of Object.entries(SC)) {
    let v = runSc(o)
    if (col === '全优加面试' || col === '全优加专项加面试') v -= 80000
    cmp(col, v, cents(r[col]), id)
    if (col + '余量' in r) cmp(col + '余量', v - T, cents(r[col + '余量']), id)
  }
  cmp('普通全奖加支出800净增', Z - 80000, cents(r.普通全奖加支出800净增), id)
  cmp('普通半奖净增', H + net(gross(B, job, c3, 3, { bonus: award / 2 })) - net(gross(B, job, c3, 3)), cents(r.普通半奖净增), id)
  cmp('月月误判仍交付净增', [1, 2, 3].reduce((s, i) => s + net(gross(B, job, coefP(55 + 0.2 * obs(i)), i)), 0), cents(r.月月误判仍交付净增), id)
}
console.log('=== 经济表独立复核（3200 行 × 63 列）===')
const cols = Object.keys(E[0]).filter(k => k !== '__line').length
console.log('列数', cols, '行数', E.length)
console.log('不符列：', Object.keys(fails).length ? '' : '无（全部可复算）')
for (const [k, v] of Object.entries(fails)) console.log(' ', k, '不符', v.n, '/3200 最大差(元)', (v.max / 100).toFixed(2), v.eg.join(' | '))
console.log('性质/人数非法组合', legality.length, legality.slice(0, 5))
console.log('K<=0 行数', E.filter(x => +x.增量K <= 0).length, '｜K 取值', [...new Set(E.map(x => +x.增量K))].sort().join(','))
// §6.5 达线矩阵
const keys = ['仅首月加班', '前两月加班', '三月均加班', '二月调薪', '二月调薪加首月加班', '二月调薪加前两月优秀', '半奖加首月加班', '全优加专项加面试']
console.log('=== §6.5 达线组数（余量≥0，每岗640）===')
const doc = { 运营: [0, 320, 480, 0, 321, 640, 636, 640], 产品: [0, 320, 480, 0, 320, 640, 548, 640], 技术: [0, 320, 480, 0, 320, 640, 508, 640], 销售: [0, 320, 480, 0, 380, 640, 640, 640], 设计: [0, 320, 480, 0, 321, 640, 636, 640] }
for (const job of Object.keys(doc)) {
  const g = E.filter(x => x.岗位 === job)
  const got = keys.map(k => g.filter(x => +x[k + '余量'] >= 0).length)
  console.log(job, got.join(' / '), got.join() === doc[job].join() ? '= 文档' : '≠ 文档 ' + doc[job].join(' / '))
}
// 文档点值
const pick = o => E.find(x => ['出身', '岗位', '性质', '人数', '文化', '负责人'].every(k => x[k] === o[k]))
const c1 = pick({ 出身: '三年', 岗位: '技术', 性质: '民营', 人数: '50', 文化: '平稳', 负责人: '许诺' })
const c2 = pick({ 出身: '应届', 岗位: '销售', 性质: '初创', 人数: '5', 文化: '平稳', 负责人: '许诺' })
console.log('案例一 表', [c1.月薪B, c1.普通净增H, c1.全优净增U, c1.普通加全奖净增Z, c1.增量K, c1.挑战线T, c1.普通期末余额].join(' / '), '｜文档 11500 / 13638.36 / 14373.01 / 14322.81 / 500 / 14138.36 / 18138.36')
console.log('案例二 表', [c2.月薪B, c2.普通净增H, c2.全优净增U, c2.普通加全奖净增Z, c2.增量K, c2.挑战线T].join(' / '), '｜文档 9000 / 8848.83 / 9828.37 / 10217.73 / 750 / 9598.83')
const E1 = E.find(x => x.配置号 === 'E0001')
console.log('E0001 表 H/K/T/单价/步长/仅首月/前两月', [E1.普通净增H, E1.增量K, E1.挑战线T, E1.加班税前单价, E1.月薪调整额, E1.仅首月加班, E1.前两月加班].join(' / '), '｜文档 10557.57 / 600 / 11157.57 / 440 / 190 / 10918.21 / 11252.83')
// 账本回归例（§6.3a）
const led = (g) => { const d = R(g * 0.155), b = g - d, X = Math.max(0, b - 500000); const t = (3 * Math.min(X, 300000) + 10 * Math.max(0, Math.min(X - 300000, 900000)) + 20 * Math.max(0, Math.min(X - 1200000, 1300000)) + 25 * Math.max(0, X - 2500000)) / 100; return b - R(t) }
console.log('§6.3a 账本回归：10500→', (led(1050000) / 100).toFixed(2), '11300→', (led(1130000) / 100).toFixed(2), '11700→', (led(1170000) / 100).toFixed(2), '｜文档 8695.25 / 9303.65 / 9607.85')
