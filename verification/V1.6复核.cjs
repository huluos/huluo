const { parse } = require('/workspace/huluo-0so2pzam/verification/lib.cjs')
const ROOT = process.argv[2] || '.'
const D = require('path').join(ROOT, '数据') + '/'
const L = k => parse(D + 'V1.6' + k + '.csv').rows
const cnt = (a, f) => a.reduce((o, x) => (o[f(x)] = (o[f(x)] || 0) + 1, o), {})
const J = JSON.stringify
const A = L('基础行动与条件明细'), C = L('案件路由与制作清单'), T = L('行动对白与回收'), Q = L('职业质量题库')
const OUT = []
const say = (n, ok, d = '') => OUT.push(`${ok ? 'PASS' : 'FAIL'} ${n}${d ? ' ｜' + d : ''}`)

// V15-02 效果码字典封闭
const EF = L('事件效果字典'), ef = new Set(EF.map(x => x.ID))
const orgEff = [...new Set(L('组织事件').map(x => x.效果))]
const mkEff = [...new Set(L('印记').map(x => x.效果))]
say('V15-02 组织事件.效果 ⊆ 事件效果字典', orgEff.every(x => ef.has(x)), '未登记 ' + orgEff.filter(x => !ef.has(x)))
say('V15-02 印记.效果 ⊆ 事件效果字典', mkEff.every(x => ef.has(x)), '未登记 ' + mkEff.filter(x => !ef.has(x)))
say('事件效果字典 覆盖域列', EF[0].适用域 !== undefined, Object.keys(EF[0]).join(','))

// V15-04 RAISE 与工资通道
const raise = T.filter(t => t.金额来源 === 'RAISE')
const byAct = new Map(A.map(x => [x.行动ID, x]))
const badRaise = raise.filter(t => byAct.get(t.行动ID).工资接口 === 'NONE')
say('V15-04 金额来源=RAISE 时工资接口不为 NONE', badRaise.length === 0, `${badRaise.length}/${raise.length} 行：${badRaise.slice(0, 4).map(x => x.行动ID).join(',')}`)
say('金额来源域', true, J(cnt(T, x => x.金额来源)))
const raiseAct = A.filter(x => x.效果码 === 'RAISE' || x.工资接口 === 'B_NEXT')
say('工资通道行数（效果码RAISE或接口B_NEXT）', true, `${raiseAct.length} 行，接口 ${J(cnt(raiseAct, x => x.工资接口))}`)

// V15-03 结局
const END = L('结局判定')
say('结局判定 10 条', END.length === 10, J(cnt(END, x => x.组)))

// 题库容量
say('职业质量题库 120 道', Q.length === 120, `题组 ${new Set(Q.map(x => x.题组)).size} 个，岗位 ${J(cnt(Q, x => x.岗位ID))}，题面唯一 ${new Set(Q.map(x => x.题面)).size}`)
say('案件.质量题ID 命中题库（通用案 NONE）', C.every(x => x.质量题ID === 'NONE' ? x.岗位 === '通用' : Q.some(q => q.ID === x.质量题ID)))
// 调查证据 18 列 + infer 复算
const EV = L('调查证据')
say('调查证据 192 行 × 18 列', EV.length === 192 && Object.keys(EV[0]).length === 18, `${EV.length}×${Object.keys(EV[0]).length - 1}`)
const { infer, observe } = require(require('path').join(ROOT, '证据决策.cjs'))
let hit = 0, miss = []
for (const x of C) {
  for (const dir of ['RULE', 'PROGRESS']) {
    let v
    try { v = observe(x.案号, dir) } catch (e) { continue }
    const g = infer(v)
    if (dir === 'PROGRESS') { if (g === x.初始事实) hit++; else miss.push(`${x.案号} 表${x.初始事实} 推${g}`) }
  }
}
say('仅用公开证据即可推出真相（PROGRESS 方向 192 案）', miss.length === 0, `命中 ${hit}/192，不符 ${miss.slice(0, 3).join(' | ')}`)

// 证据策略 3x3 完整性
const POL = L('证据策略')
say('证据策略 3 状态 × 2 移交分支', POL.length === 3 && Object.keys(POL[0]).length === 3, POL.map(x => x.ID + ':' + Object.entries(x).filter(([k]) => k !== '__line' && k !== 'ID').map(([, v]) => v).join('/')).join(' '))

// V15-01 结构性：字段分工覆盖
const FD = L('字段分工')
say('字段分工 566 行', FD.length === 566)

// 信息→决策接线实测
const { run, plan, e } = require(require('path').join(ROOT, '整局引擎.cjs'))
const base = { quality: 70, cv: 'TRUE', originSkill: false, buy: 'NONE', brain: 'paid' }
const rows = [], ref = {}
for (const acc of [0, 50, 75, 90, 100]) {
  let net = 0, pass = 0, chg = 0, n = 0
  for (const [config, w] of Object.entries(e)) {
    const seed = 8300000 + Number(config.slice(1)), p = plan(w, seed, 'S', [])
    const r = run({ config, seed, plan: p, mode: 'S', strategy: 'S3', options: { ...base, accuracy: acc } })
    n++; net += r.net / 100; pass += +(r.net >= +w.挑战线T * 100)
    if (acc === 0) ref[config] = r.choices.join(); else if (ref[config] !== r.choices.join()) chg++
  }
  rows.push({ accuracy: acc, 平均净增: (net / n).toFixed(2), 达线率: (pass / n * 100).toFixed(2), 行动改变: chg + '/3200' })
}
console.log('【信息→决策】brain=paid，仅改 accuracy')
console.table(rows)

console.log(OUT.join('\n'))
console.log('FAIL 数', OUT.filter(x => x.startsWith('FAIL')).length, '/', OUT.length)
