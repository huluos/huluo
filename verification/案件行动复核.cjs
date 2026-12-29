// 案件表 / 行动表 独立复核（不依赖 V1.4规则校验.cjs）
// 用法：把 V1.4案件路由与制作清单.csv、V1.4基础行动与条件明细.csv 与本脚本、lib.cjs 放同一目录后 node 案件行动复核.cjs
const { parse, profile } = require('./lib.cjs')
const Ct = parse('V1.4案件路由与制作清单.csv'), C = Ct.rows
const At = parse('V1.4基础行动与条件明细.csv'), A = At.rows
const byCase = new Map(C.map(x => [x.案号, x])), byAct = new Map(A.map(x => [x.行动ID, x]))
const actOf = {}; for (const x of A) (actOf[x.案号] ??= []).push(x)
const cnt = (a, f) => a.reduce((o, x) => (o[f(x)] = (o[f(x)] || 0) + 1, o), {})
const J = s => JSON.stringify(s)
const P = [], F = []
const ok = (name, cond, detail = '') => (cond ? P : F).push({ name, detail })
const dupGroups = (arr, f) => { const m = {}; arr.forEach(x => (m[f(x)] ??= []).push(x)); return Object.entries(m).filter(([, v]) => v.length > 1) }

/* A. 机械结构 */
ok('案件表行宽一致', Ct.bad.length === 0, `异常行 ${Ct.bad.length}`)
ok('行动表行宽一致', At.bad.length === 0, `异常行 ${At.bad.length}`)
const emptyC = Object.entries(profile(C, Object.keys(C[0]).filter(k => k !== '__line'))).filter(([, v]) => v.empty)
const emptyA = Object.entries(profile(A, Object.keys(A[0]).filter(k => k !== '__line'))).filter(([, v]) => v.empty)
ok('无空单元格', emptyC.length === 0 && emptyA.length === 0, `案件 ${emptyC.length} 列 / 行动 ${emptyA.length} 列有空值`)
ok('无字段内转义双引号', Ct.quotedQuotes === 0 && At.quotedQuotes === 0, '含 "" 会破坏校验脚本自带的简易解析')
ok('案号唯一且格式合法', new Set(C.map(x => x.案号)).size === 192 && C.every(x => /^[A-Z]\d{1,2}-\d{2}$/.test(x.案号)))
ok('行动ID唯一', new Set(A.map(x => x.行动ID)).size === 576)
ok('案号前缀=类别', C.every(x => x.案号.startsWith(x.类别 + '-')))

/* B. 覆盖度 */
ok('32类×6案', new Set(C.map(x => x.类别)).size === 32 && C.every(x => true) && Object.values(cnt(C, x => x.类别)).every(v => v === 6))
const tr = {}
for (const x of C) { tr[x.类别] ??= {}; tr[x.类别][x.初始事实] = (tr[x.类别][x.初始事实] || 0) + 1 }
ok('每类三真相各2', Object.values(tr).every(v => v.已经锁定 === 2 && v.尚可补救 === 2 && v.期限内无法兑现 === 2))
const dif = cnt(C, x => x.难度)
ok('难度分布=文档29/48/58/38/19', J(dif) === J({ 1: 29, 2: 48, 3: 58, 4: 38, 5: 19 }), J(dif))
const bat = cnt(C, x => x.生产批次)
ok('首轮18篇(五岗各3+通用3)', bat['首轮三态'] === 15 && bat['首轮通用'] === 3, J(bat))
const jobs = cnt(C, x => x.岗位)
ok('岗位=通用72+五岗各24', jobs['通用'] === 72 && ['运营', '产品', '技术', '销售', '设计'].every(j => jobs[j] === 24), J(jobs))
const ent = cnt(C, x => x.主入口)
ok('入口 N2/N4/N6/N9 = 18/78/78/18', ent['N2'] === 18 && ent['N4'] === 78 && ent['N6'] === 78 && ent['N9'] === 18, J(ent))
const slotLegal = { N2: ['A4', 'A8', 'A12'], N4: ['A1', 'A2', 'A3', 'A5', 'A6', 'A7', 'O1', 'O2', 'O3', 'O4', 'P1', 'P2', 'P3', 'P4', 'T1', 'T2', 'T3', 'T4', 'S1', 'S2', 'S3', 'S4', 'D1', 'D2', 'D3', 'D4'], N9: ['A9', 'A10', 'A11'] }
const badSlot = C.filter(x => (slotLegal[x.主入口] ?? slotLegal.N4).includes(x.类别) === false)
ok('槽位×类别符合§5.1', badSlot.length === 0, badSlot.slice(0, 6).map(x => x.案号 + '/' + x.类别).join(','))
ok('主入口→主兑现配对', C.every(x => ({ N2: 'N5', N4: 'N7', N6: 'N8', N9: 'N12' }[x.主入口] === x.主兑现)))

/* C. 判题与时间 */
const toMin = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null }
ok('剩余分钟=截止−当前', C.every(x => toMin(x.截止时点) - toMin(x.剧情时点) === +x.剩余分钟))
const truth = x => (x.目标范围 === x.有效范围 && +x.正式签署 && +x.已签占位) ? '已经锁定'
  : (+x.办理等待分钟 + +x.所需分钟 <= +x.剩余分钟 && +x.复核人可用 && +x.新增余量 && +x.通道开放 && +x.代理有权) ? '尚可补救' : '期限内无法兑现'
const tBad = C.filter(x => truth(x) !== x.初始事实)
ok('F14 判题 192/192 复算一致', tBad.length === 0, tBad.slice(0, 6).map(x => x.案号).join(','))
ok('公开记录内时间与剧情/截止时点一致', C.every(x => (x.公开记录.match(/\d{1,2}:\d{2}/g) || []).every(t => [x.剧情时点, x.截止时点].includes(t))))
const blocker = cnt(C.filter(x => x.初始事实 === '期限内无法兑现'), x => {
  const b = []
  if (+x.办理等待分钟 + +x.所需分钟 > +x.剩余分钟) b.push('时间')
  if (!+x.复核人可用) b.push('复核人')
  if (!+x.新增余量) b.push('余量')
  if (!+x.通道开放) b.push('通道')
  if (!+x.代理有权) b.push('代理')
  return b.join('+')
})
const boundary = C.filter(x => +x.办理等待分钟 + +x.所需分钟 === +x.剩余分钟).length
const tail = {}
for (const x of C) { tail[x.案号.slice(-2)] ??= {}; tail[x.案号.slice(-2)][x.初始事实] = (tail[x.案号.slice(-2)][x.初始事实] || 0) + 1 }
let tailBest = 0; for (const t of Object.keys(tail)) tailBest += Math.max(...Object.values(tail[t]))

/* D. 行动表引用 */
ok('每案恰3行动且甲/乙/丙有序', Object.values(actOf).every(z => z.length === 3 && z.map(t => t.行动).join('') === '甲乙丙'))
ok('行动ID组=明细顺序', C.every(x => actOf[x.案号].map(t => t.行动ID).join('>') === x.行动ID组))
ok('三按钮文案互不相同', C.every(x => new Set(actOf[x.案号].map(t => t.按钮)).size === 3))
ok('案件表行动甲/乙/丙=行动表按钮', C.every(x => actOf[x.案号].map(t => t.按钮).sort().join('|') === [x.行动甲, x.行动乙, x.行动丙].sort().join('|')))
ok('每案恰1条深查对象且与案件表一致', C.every(x => { const d = actOf[x.案号].filter(t => +t.深查可用); return d.length === 1 && d[0].行动ID === x.深查行动ID && d[0].深查例外 === x.深查新增选择 }))
let chainErr = 0
for (const x of A) { let y = x; const seen = new Set(); while (y && y.失败行动ID !== 'STOP') { if (seen.has(y.行动ID)) { chainErr++; break } seen.add(y.行动ID); const n = byAct.get(y.失败行动ID); if (!n || n.案号 !== x.案号) { chainErr++; break } y = n } }
ok('失败行动ID链同案、无环、止于STOP', chainErr === 0, `异常 ${chainErr}`)
ok('条件不足默认指向存在的行动/SELF/STOP', A.every(x => ['SELF', 'STOP'].includes(x.条件不足默认) || byAct.has(x.条件不足默认)))
ok('凭据ID/争议ID 唯一', dupGroups(A.filter(x => x.凭据ID !== '无'), x => x.凭据ID).length === 0 && dupGroups(C, x => x.争议ID).length === 0)
ok('任务去重键=案件表任务键后缀', C.every(x => actOf[x.案号].every(t => t.任务去重键 === x.任务键后缀)))
ok('回收/入口与案件表一致', C.every(x => actOf[x.案号].every(t => t.回收 === x.主兑现 && t.入口 === x.主入口)))

/* E. 设计约束（§3.3） */
ok('每案至少一项无需底气', Object.values(actOf).every(z => Math.min(...z.map(t => +t.底气成本)) === 0))
ok('每案三项损益互不相同', Object.values(actOf).every(z => new Set(z.map(t => [t.精力成本, t.底气成本, t.口碑成本, t.面子变化, t.额外观感变化].join('/'))).size === 3))
const noD1 = Object.entries(actOf).filter(([, z]) => !z.some(t => t.验收D === '1')).map(([id]) => id)
const noD1job = noD1.filter(id => byCase.get(id).岗位 !== '通用')
ok('每案存在D=1（完整交付）路径', noD1job.length === 0, `职业案缺D=1：${noD1job.join(',')}；通用案不计D共${noD1.length - noD1job.length}案（设计如此）`)

/* F. 文档数值对齐 */
const d = cnt(A, x => x.验收D), st = {}
for (const x of A) { st[x.策略] ??= { 1: 0, 0: 0, 不计: 0 }; st[x.策略][x.验收D]++ }
ok('验收D=232完整/128减量/216不计', d['1'] === 232 && d['0'] === 128 && d['不计'] === 216, J(d))
ok('P/C/R 完整=107/106/19', st.P['1'] === 107 && st.C['1'] === 106 && st.R['1'] === 19, J(st))
ok('可改约44条', A.filter(x => x.验收D !== x.深查后D).length === 44)
const de = cnt(A.filter(x => +x.深查可用), x => x.深查效果码)
ok('深查效果码 44/62/62/24', de.RESCOPE === 44 && de.ENDORSE === 62 && de.TRACE === 62 && de.RECOVER === 24, J(de))
ok('深查成本口径与§9.1a一致', A.filter(x => +x.深查可用).every(x => x.深查效果码 === 'RESCOPE' ? (+x.深查精力增量 === 6 && +x.深查占额外时段 === 1) : x.深查效果码 === 'RECOVER' ? (+x.深查精力增量 === 2 && +x.深查占额外时段 === 1) : (+x.深查精力增量 === 2 && +x.深查口碑增量 === 5)))
ok('效果码均在§9.1a字典内', Object.keys(cnt(A, x => x.效果码)).every(k => ['RAISE', 'FLEX', 'COMP_TIME', 'DUTY_PROOF', 'GOAL_PROOF', 'SCOPE_PROOF', 'BONUS_PROOF', 'SPECIAL_AUDIT', 'APPEAL', 'WITNESS', 'SELF_REPAIR', 'BOUNDARY', 'NONE'].includes(k)), J(cnt(A, x => x.效果码)))
ok('职业案120均配质量题且三态同题', C.filter(x => x.岗位 !== '通用').every(x => x.质量题 !== '无') && (() => { const g = {}; for (const x of C) (g[x.质量题组 + '|' + x.情境] ??= []).push(x); return Object.values(g).every(v => new Set(v.map(x => x.质量题)).size === 1) })())
ok('T2-03 样案与§9.1逐项一致', (() => { const z = actOf['T2-03'], p = z.find(t => t.行动ID === 'T2-03-P'), c = z.find(t => t.行动ID === 'T2-03-C'), r = z.find(t => t.行动ID === 'T2-03-R'); return +p.精力成本 === 6 && +p.底气成本 === 8 && +p.额外观感变化 === -3 && p.验收D === '1' && +c.精力成本 === 6 && +c.口碑成本 === 5 && +c.最低口碑 === 5 && +c.需空闲时段 === 1 && +c.自办可用 === 1 && +c.自办精力总成本 === 11 && +r.精力成本 === 4 && +r.底气成本 === 5 && +r.面子变化 === 3 && r.验收D === '0' && +r.深查精力增量 === 6 && +r.深查占额外时段 === 1 })())

/* 输出 */
console.log('=== 通过项 ===')
P.forEach(x => console.log(' [PASS]', x.name, x.detail ? '｜' + x.detail : ''))
console.log('=== 未通过 / 风险项 ===')
F.forEach(x => console.log(' [FAIL]', x.name, x.detail ? '｜' + x.detail : ''))
console.log('=== 现状统计（供报告引用）===')
console.log('生产批次', J(bat), '｜任务槽', J(cnt(C, x => x.任务槽)))
console.log('无法兑现的阻断原因分布', J(blocker))
console.log('等待+所需==剩余（边界案）', boundary, '/192')
console.log('仅按案号尾号可猜中真相', tailBest, '/192')
console.log('结构用例四案顺序：不同序列', new Set(C.map(x => x.结构用例四案顺序)).size, '/192；互含的四案组', (() => { let n = 0; for (const x of C) { const p = x.结构用例四案顺序.split('>').map(t => byCase.get(t)); if (p.every(t => t && t.结构用例四案顺序 === x.结构用例四案顺序)) n++ } return n / 4 })())
console.log('关联挑战取值', J(cnt(A, x => x.关联挑战)), '｜文档8挑战中未出现：准点下班/攒钱跑路/坦荡履历/找到下家')
console.log('案件表常量列', Object.keys(C[0]).filter(h => h !== '__line' && new Set(C.map(r => r[h])).size === 1).join(','))
console.log('行动表常量列', Object.keys(A[0]).filter(h => h !== '__line' && new Set(A.map(r => r[h])).size === 1).join(','))
console.log('效果幂等键去重后数量', new Set(A.map(x => x.效果幂等键)).size, '（576 行动共用 192 个任务级键）')
console.log('同案三行动的成本差异样例', actOf['A1-01'].map(t => `${t.行动ID}:精${t.精力成本}/气${t.底气成本}/碑${t.口碑成本}/面${t.面子变化}/观${t.额外观感变化}`).join('  '))
