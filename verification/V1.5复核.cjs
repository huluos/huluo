// V1.5 独立复核（不调用包内 判定与账本/整局引擎）：43 表结构、外键、字典、核心三表、公司制度、结局、内容
// 用法：node V1.5复核.cjs <解压后的资料包目录>   例：node V1.5复核.cjs /tmp/v15/画饼鉴定所_V1.5_开发资料包
const { parse } = require('./lib.cjs')
const fs = require('fs'), path = require('path')
const ROOT = process.argv[2] || '.'
const D = path.join(ROOT, '数据') + '/'
const T = {}
for (const f of fs.readdirSync(D)) if (f.endsWith('.csv')) T[f.slice(4, -4)] = parse(D + f)
const M = parse(path.join(ROOT, '配表清单.csv')).rows
const P = [], F = []
const ok = (n, c, d = '') => (c ? P : F).push({ n, d })
const cnt = (a, f) => a.reduce((o, x) => (o[f(x)] = (o[f(x)] || 0) + 1, o), {})
const J = JSON.stringify
const L = k => T[k].rows

/* 1 清单与结构 */
const manifestBad = M.filter(m => !T[m.表名] || T[m.表名].rows.length !== +m.行数 || T[m.表名].head.length !== +m.字段数)
ok('配表清单 43 表：行数/字段数一致', M.length === 43 && Object.keys(T).length === 43 && manifestBad.length === 0, manifestBad.map(x => x.表名).join(','))
ok('全表无空单元格、行宽一致', Object.values(T).every(t => t.bad.length === 0 && t.rows.every(r => r.__line && Object.values(r).every(v => v !== undefined && String(v).trim() !== ''))))
const idDup = M.filter(m => T[m.表名] && 'ID' in T[m.表名].rows[0] && new Set(T[m.表名].rows.map(r => r.ID)).size !== T[m.表名].rows.length)
ok('各表 ID 唯一', idDup.length === 0, idDup.map(x => x.表名).join(','))

/* 2 核心三表 */
const C = L('案件路由与制作清单'), A = L('基础行动与条件明细'), E = L('经济对照')
const actOf = {}; for (const x of A) (actOf[x.案号] ??= []).push(x)
const truth = x => (x.目标范围 === x.有效范围 && +x.正式签署 && +x.已签占位) ? '已经锁定'
  : (+x.办理等待分钟 + +x.所需分钟 <= +x.剩余分钟 && +x.复核人可用 && +x.新增余量 && +x.通道开放 && +x.代理有权) ? '尚可补救' : '期限内无法兑现'
ok('案号/行动ID 唯一（192/576）', new Set(C.map(x => x.案号)).size === 192 && new Set(A.map(x => x.行动ID)).size === 576)
ok('F14 判题 192/192 复算一致', C.every(x => truth(x) === x.初始事实))
ok('每案 3 行动且甲/乙/丙有序', Object.values(actOf).every(z => z.length === 3 && z.map(t => t.行动).join('') === '甲乙丙'))
ok('E-01 修复：120 职业案全部存在 D=1', C.filter(c => c.岗位 !== '通用').every(c => actOf[c.案号].some(a => a.验收D === '1')))
ok('E-04 修复：576 幂等键唯一', new Set(A.map(x => x.效果幂等键)).size === 576)
const caseOf = new Map(C.map(x => [x.案号, x]))
ok('E-04 修复：幂等键可由本行+案件行完全推导', A.every(x => x.效果幂等键 === ['RUN', 'M' + x.结算月, caseOf.get(x.案号).任务键后缀, x.行动ID, x.效果码, caseOf.get(x.案号).争议ID].join('/')))
let chainErr = 0
const byAct = new Map(A.map(x => [x.行动ID, x]))
for (const x of A) { let y = x; const seen = new Set(); while (y && y.失败行动ID !== 'STOP') { if (seen.has(y.行动ID)) { chainErr++; break } seen.add(y.行动ID); const n = byAct.get(y.失败行动ID); if (!n || n.案号 !== x.案号) { chainErr++; break } y = n } }
ok('失败行动链同案无环止于 STOP', chainErr === 0, String(chainErr))
ok('时间算术（剩余=截止−剧情；等待+所需=预计写入−剧情）', C.every(x => { const t = s => +s.slice(0, 2) * 60 + +s.slice(3); return t(x.截止时点) - t(x.剧情时点) === +x.剩余分钟 && t(x.预计写入) - t(x.剧情时点) === +x.办理等待分钟 + +x.所需分钟 }))

/* 3 公司 / 制度（E-05） */
const CO = L('公司配置'), SM = L('制度样板')
const natures = new Set(CO.map(x => x.性质ID))
ok('E-05：适用性质 = 公司配置性质集合', C.every(x => x.适用性质.split('|').sort().join() === [...natures].sort().join()))
ok('E-05：制度键=BY_COMPANY 指针且公司带制度ID', C.every(x => x.制度键 === 'BY_COMPANY') && CO.every(x => x.制度ID && x.制度键))
ok('公司配置 128 条组合唯一', CO.length === 128 && new Set(CO.map(x => [x.性质ID, x.人数, x.文化ID, x.负责人ID].join('|'))).size === 128)
ok('公司配置 规模合法（初创 5/50，其余 50/500）', CO.every(x => x.性质ID === 'STARTUP' ? ['5', '50'].includes(x.人数) : ['50', '500'].includes(x.人数)))
const nk = { 民营: 'ONE_AWARD', 公共: 'DUAL_SIGN', 跨国: 'HQ_CLOCK', 初创: 'CASH_FIRST' }
ok('制度键按性质映射 = §4.5', CO.every(x => nk[x.性质] === x.制度键))
const docSamples = ['逐光', '慢桥', '合页', '图钉', '长渠', '林荫', '同路', '方格', '远帆', '白塔', '环线', '经纬', '小火', '草芽', '拼桌', '蓝图']
ok('制度样板 16 = §4.4 名单，每性质 4 条', SM.length === 16 && docSamples.every(n => SM.some(x => x.样板 === n)) && Object.values(cnt(SM, x => x.性质ID)).every(v => v === 4))
ok('制度样板 例外码 16 个互不相同', new Set(SM.map(x => x.例外)).size === 16)
ok('公司配置 文化ID/负责人ID 域封闭', new Set(CO.map(x => x.文化ID)).size === 4 && new Set(CO.map(x => x.负责人ID)).size === 4, J([...new Set(CO.map(x => x.文化ID))]) + J([...new Set(CO.map(x => x.负责人ID))]))

/* 4 经济（E-06/E-07/E-12 + 77 列） */
const JB = L('岗位'), OR = L('出身')
const spec = { 运营: [10500, 65], 产品: [11000, 70], 技术: [11500, 70], 销售: [10000, 50], 设计: [10500, 65] }
ok('岗位表 基薪/固定占比 = §4.3', Object.entries(spec).every(([k, v]) => { const r = JB.find(x => x.岗位 === k); return +r.基薪 === v[0] && +r.固定百分比 === v[1] }), JB.map(x => x.岗位 + ':' + x.基薪 + '/' + x.固定百分比).join(' '))
const res = { G1: [95, 75, 15, 3500], G2: [80, 70, 30, 4500], G3: [65, 60, 45, 5500], G4: [80, 70, 20, 4000], G5: [85, 65, 10, 3500] }
ok('出身表 三资源+存款 = §4.1', OR.length === 5 && OR.every(r => res[r.ID] && [r.精力, r.面子, r.底气, r.初始存款].map(Number).join() === res[r.ID].join()), OR.map(r => r.ID + ':' + [r.精力, r.面子, r.底气, r.初始存款].join('/')).join(' '))
ok('E-07：经济表带 初始三资源 且与出身表一致', E.every(e => { const r = OR.find(x => x.简称 === e.出身); return r && +e.初始精力 === +r.精力 && +e.初始面子 === +r.面子 && +e.初始底气 === +r.底气 }))
ok('经济表 岗位基薪/固定占比 与岗位表一致', E.every(e => { const r = JB.find(x => x.岗位 === e.岗位); return +e.岗位基薪 === +r.基薪 && +e.固定百分比 === +r.固定百分比 }))
ok('E-12：经济表带 ID 列（组合ID/公司ID唯一且命中公司配置）', new Set(E.map(x => x.组合ID)).size === 3200 && new Set(E.map(x => x.公司ID)).size === 128 && E.every(e => CO.some(c => c.公司ID === e.公司ID && c.性质ID === e.性质ID && c.人数 === e.人数)))
ok('经济表 3200 行 77 列', E.length === 3200 && T['经济对照'].head.length === 77)
/* 5 妥协（E-02） */
const CP = L('妥协事件')
ok('E-02：妥协事件 6 条，面子 −6~−15', CP.length === 6 && CP.every(x => +x.面子 <= -6), CP.map(x => x.面子).join(','))
ok('E-02：行动表全部指向独立妥协来源', A.every(x => x.妥协事件来源 === '独立事件表'))
/* 6 挑战（E-03） */
const CH = L('挑战条件')
ok('E-03：挑战 8 条，条件码唯一', CH.length === 8 && new Set(CH.map(x => x.条件码)).size === 8, CH.map(x => x.ID + ':' + x.条件码).join(' '))
ok('E-03：8 挑战在路径索引中都有可达配置', (() => { const idx = parse(path.join(ROOT, '验证/挑战路径索引.csv')).rows; return ['CH01', 'CH02', 'CH03', 'CH04', 'CH05', 'CH06', 'CH07', 'CH08'].every(c => idx.some(r => r[c] && r[c] !== '隐藏')) })())
/* 7 动作默认值（E-06） */
const DEF = L('动作默认值')
const docDef = { 额外接活: [-12, 0, 0, 0, 0, 1], 追问: [0, -6, 0, 0, -2, 0], 书面确认: [0, -8, 0, 0, -3, 0], 协商替代: [-4, -5, 0, 3, 0, 0], 明确拒绝: [3, -12, 6, 0, -8, 0], 暂缓: [0, 0, -3, 0, 0, 0] }
ok('E-06：动作默认值 6 类 = §3.3', DEF.length === 6 && Object.entries(docDef).every(([k, v]) => { const r = DEF.find(x => x.类别 === k); return r && [r.精力, r.底气, r.面子, r.口碑, r.观感, r.占周末].map(Number).join() === v.join() }), DEF.map(x => x.类别 + ':' + [x.精力, x.底气, x.面子, x.口碑, x.观感].join('/')).join(' '))
ok('主案成本仍整行 REPLACE（默认值仅服务非主案）', A.every(x => x.成本模式 === 'REPLACE'))
/* 8 内容表 */
const TXT = L('行动对白与回收'), Q = L('职业质量题库')
ok('行动对白与回收 576 行、外键=行动ID 全覆盖', TXT.length === 576 && A.every(a => TXT.some(t => t.行动ID === a.行动ID)))
ok('对白：同案三行动「决策」互异、回收节点与行动表一致、失败≠成功', (() => { const g = {}; for (const x of TXT) (g[x.案号] ??= []).push(x); return Object.values(g).every(v => new Set(v.map(x => x.决策)).size === 3) && TXT.every(t => t.回收节点 === byAct.get(t.行动ID).回收 && t.失败反馈 !== t.成功反馈) })())
ok('职业质量题库 40 道（20 组×2 情境）题面唯一', Q.length === 40 && new Set(Q.map(x => x.题面)).size === 40)
ok('案件.质量题ID 命中题库（通用案为 NONE）', C.every(x => x.质量题ID === 'NONE' ? x.岗位 === '通用' : Q.some(q => q.ID === x.质量题ID)), '悬空 ' + C.filter(x => x.质量题ID !== 'NONE' && !Q.some(q => q.ID === x.质量题ID)).length)
const RES = L('简历经历'), CALL = L('简历回访')
ok('简历经历 20 ↔ 回访 20 双向一对一', RES.length === 20 && CALL.length === 20 && RES.every(r => CALL.some(c => c.ID === r.回访ID)) && CALL.every(c => RES.some(r => r.ID === c.卡ID)))
const TURN = L('重大转折'), BR = L('转折分支'), ORG = L('组织事件'), COL = L('同事短事件')
ok('重大转折 10 / 分支 20（每条 2 路）/ 分支外键命中', TURN.length === 10 && BR.length === 20 && BR.every(b => TURN.some(t => t.ID === b.转折ID)))
ok('组织事件 24 = 4 性质×6，B01~B10 各 1 入口', ORG.length === 24 && Object.values(cnt(ORG, x => x.性质ID)).every(v => v === 6) && new Set(ORG.map(x => x.转折入口).filter(x => x !== 'NONE')).size === 10)
ok('同事短事件 40 = 8 人×5', COL.length === 40 && Object.values(cnt(COL, x => x.同事)).every(v => v === 5), J(cnt(COL, x => x.同事)))
/* 9 结局 / 印记 / 称号 / 流程 */
const END = L('结局判定'), MK = L('印记'), TT = L('称号')
ok('结局判定 10 条、组 FORCE4/LEAVE3/STAY3', END.length === 10 && J(cnt(END, x => x.组)) === J({ FORCE: 4, LEAVE: 3, STAY: 3 }))
ok('结局→印记 外键命中（END10=NONE 为设计）', END.every(x => x.印记 === 'NONE' ? x.结局 === '继续在岗' : MK.some(m => m.ID === x.印记)), '悬空 ' + END.filter(x => x.印记 !== 'NONE' && !MK.some(m => m.ID === x.印记)).map(x => x.ID).join(','))
ok('印记 9 / 称号 12 / 流程节点 21 / 模式 3 / 槽位规则 5', MK.length === 9 && TT.length === 12 && L('流程节点').length === 21 && L('模式').length === 3 && L('槽位规则').length === 5)
const want = { N2: 'A4 A8 A12', N4: 'A1 A2 A3 A5 A6 A7', N6: 'A1 A2 A3 A5 A6 A7', N9: 'A9 A10 A11', L1: 'A1 A2' }
ok('槽位规则 5 行类别 = §5.1', L('槽位规则').every(s => want[s.ID] === s.通用类))
/* 10 回放与可达性 */
const RP = parse(path.join(ROOT, '验证/完整游戏回放测试.csv')).rows
ok('回放 45 行 = 10 结局×正反 + 8 挑战×正反 + 9 长局印记', RP.length === 45 && ['END01', 'END02', 'END03', 'END04', 'END05', 'END06', 'END07', 'END08', 'END09', 'END10', 'CH01', 'CH02', 'CH03', 'CH04', 'CH05', 'CH06', 'CH07', 'CH08'].every(k => RP.filter(x => x.路径ID.startsWith(k)).length === 2), String(RP.length))
const SIM = parse(path.join(ROOT, '验证/标准局逐局结果.csv')).rows
const simEnd = cnt(SIM, x => x.结局)
const faceMin = Math.min(...SIM.map(x => +x.面子))
ok('批量 51,200 局覆盖 10 个结局', Object.keys(simEnd).length === 10, '批量仅 ' + Object.keys(simEnd).length + ' 种，缺 ' + END.filter(e => !simEnd[e.结局]).map(e => e.结局).join('/') + '；面子最低 ' + faceMin)
/* 11 效果码字典封闭性 */
const EF = L('事件效果字典'), efIds = new Set(EF.map(x => x.ID))
const orgEff = [...new Set(ORG.map(x => x.效果))], mkEff = [...new Set(MK.map(x => x.效果))]
ok('组织事件.效果 ⊆ 事件效果字典', orgEff.every(x => efIds.has(x)), '未登记 ' + orgEff.filter(x => !efIds.has(x)).join(','))
ok('印记.效果 ⊆ 事件效果字典', mkEff.every(x => efIds.has(x)), '未登记 ' + mkEff.filter(x => !efIds.has(x)).join(','))
const srcDom = [...new Set(TXT.map(x => x.金额来源))]
ok('对白.金额来源 域封闭且风格一致', srcDom.every(k => /^[A-Z_]+$/.test(k)), J(cnt(TXT, x => x.金额来源)))
const raiseBad = TXT.filter(t => t.金额来源 === 'RAISE' && byAct.get(t.行动ID).工资接口 === 'NONE')
ok('对白.金额来源=RAISE 时工资接口不为 NONE', raiseBad.length === 0, `${raiseBad.length} 行：${raiseBad.slice(0, 4).map(x => x.行动ID).join(',')}`)
console.log('=== PASS', P.length, '/ FAIL', F.length)
P.forEach(x => console.log(' [PASS]', x.n, x.d ? '｜' + x.d : ''))
F.forEach(x => console.log(' [FAIL]', x.n, x.d ? '｜' + x.d : ''))
