// 在三表目录运行 node V1.4规则校验.cjs。可单独导入判题和行动预演函数。仅支持本版本无内嵌英文双引号与换行的CSV。
const assert=require('node:assert/strict')
const path=require('path')
const fs=require('fs'),log=console.log
function read(k){const s=fs.readFileSync(path.join(__dirname,fs.readdirSync(__dirname).find(p=>p.startsWith('V1.4'+k)&&p.endsWith('.csv'))),'utf8').trim().split(/\r?\n/).map(l=>l.slice(1,-1).split('","'));let h=s.shift();return s.map(a=>{if(a.length!==h.length)throw Error(k);return Object.fromEntries(h.map((v,i)=>[v,a[i]]))})}
let a=read('基础'),c=read('案件'),e=read('经济'),by=Object.fromEntries(c.map(x=>[x.案号,x])),act=Object.fromEntries(a.map(x=>[x.行动ID,x])),cnt=(l,f)=>l.reduce((o,x)=>(o[f(x)]=(o[f(x)]||0)+1,o),{}),r=x=>x.行动ID.slice(-1),j=x=>by[x.案号],deep=a.filter(x=>+x.深查可用),job=a.filter(x=>x.验收D!='不计')

function truth(x){
 if(x.目标范围===x.有效范围&&+x.正式签署&&+x.已签占位)return '已经锁定'
 return +x.办理等待分钟 + +x.所需分钟<=+x.剩余分钟&&+x.复核人可用&&+x.新增余量&&+x.通道开放&&+x.代理有权?'尚可补救':'期限内无法兑现'
}
// 仅核算单次行动。公司/状态机提供真实权限与执行信号，薪资、Q和全局叠加在外层处理。
function resolve(x,input={}){
 let s={rep:50,free:true,rule:true,progress:true,energy:80,face:70,nerve:30,permission:true,selfPermission:true,deep:false,uses:2,investigated:true,used:false,variant:'BASE',ack:'OK',late:false,confirm:false,canAmend:true,executed:false, ...input}
 let stop={status:'STOP',cost:0,D:x.验收D==='不计'?'不计':0}
 if(s.variant==='STOP')return stop
 if(!s.investigated)return {status:'INVESTIGATE'}
 let self=s.variant==='SELF',miss=s.rep<+x.最低口碑||+x.需空闲时段&&!s.free||x.线索门槛==='RULE'&&!s.rule||x.线索门槛==='PROGRESS'&&!s.progress
 if(self&&(!+x.自办可用||!miss))return {status:'INVALID_SELF'}
 if(self?!s.selfPermission:!s.permission&&x.权限键!=='NONE')return {status:'RESELECT',target:x.失败行动ID}
 if(!self&&miss)return {status:'RESELECT',target:x.条件不足默认}
 let rep=self?+x.自办口碑总成本:+x.口碑成本, slot=!self&&!!+x.需空闲时段, deep=s.deep
 if(deep&&(!+x.深查可用||self||s.used||!s.uses||!s.canAmend||+x.深查占额外时段&&!s.free||s.rep<rep + +x.深查口碑增量))return {status:'SHOW_BASE'}
 let fee=self?+x.自办精力总成本:+x.精力成本,nerve=self?0:Math.max(0,+x.底气成本-(s.rule&&x.行动类别==='书面确认'?2:0))
 if(deep){fee+=+x.深查精力增量;rep+=+x.深查口碑增量;slot ||= !!+x.深查占额外时段}
 fee+=Math.max(0,nerve-s.nerve)
 if((s.energy<=fee||s.face + +x.面子变化<=0)&&!s.confirm)return {status:'CONFIRM',fee,stop}
 let ack=self||['JOINT','REPAIR','SCOPE'].includes(x.回执模式)||deep&&x.深查效果码==='RESCOPE'
 let fail=ack&&s.ack!=='OK'
 if(fail&&!s.executed)return {status:'RELEASE',target:x.失败行动ID,cost:0,slot:false}
 let d=x.验收D==='不计'?'不计':s.late?-1:+(fail?x.执行后缺回执D:deep?x.深查后D:x.验收D)
 return {status:fail?'SPENT':'DONE',cost:fee,slot,nerve:Math.min(nerve,s.nerve),rep,D:d,receipt:fail?'无':self?x.自办回执:deep&&x.深查效果码==='RESCOPE'?x.改约回执:x.回执ID,
 proof:fail?'无':x.凭据ID,witness:fail||self?'无':x.证言ID,fulfillment:fail?(x.原期限履约==='BLOCKED'?'BLOCKED':'UNCONFIRMED'):self?x.自办履约:x.原期限履约,effect:fail?'NONE':self?'SELF_REPAIR':x.效果码,deepEffect:deep&&!fail?x.深查效果码:'NONE',deepSpent:+deep,repBack:fail?0:+x.口碑恢复,face:+x.面子变化,boss:+x.额外观感变化}
}
module.exports={resolve,truth}
if(require.main===module){
assert.equal(c.length,192);assert.equal(a.length,576);assert.equal(Object.keys(act).length,576);assert.equal(Object.keys(by).length,192)
let groups={},hits=0,total=0
for(let x of c){
 assert.equal(truth(x),x.初始事实,x.案号)
 let publicKey=[x.情境,x.原话,x.题干,x.公开记录,x.前情卡,x.原始工作,x.剧情时点,x.截止时点].join('|')
 ;(groups[publicKey]??=[]).push(x.初始事实)
 let guess=x.公开记录.includes('已有回执')?'已经锁定':x.剩余分钟%5===3?'期限内无法兑现':'尚可补救'
 hits+=+(guess===x.初始事实)
 let p=x.结构用例四案顺序.split('>').map(t=>by[t])
 assert(p.includes(x)&&p.map(t=>t.主入口).join()==='N2,N4,N6,N9'&&p.every(t=>[x.结构检查岗位,'通用'].includes(t.岗位))&&p.some(t=>t.任务槽==='本职')&&new Set(p.map(t=>t.类别)).size===4)
 let z=a.filter(y=>j(y)===x)
 assert.equal(z.length,3);assert.equal(z.map(t=>t.行动ID).join('>'),x.行动ID组);assert.equal(z.filter(t=>+t.深查可用).length,1)
 assert.equal(act[x.深查行动ID].深查例外,x.深查新增选择)
 assert.equal(new Set(z.map(t=>t.按钮)).size,3)
}
assert.equal(Object.keys(groups).length,64);assert(Object.values(groups).every(g=>g.length===3&&new Set(g).size===3));assert.equal(hits,64)
for(let x of a){
 assert.equal(x.按钮,j(x)['行动'+x.行动]);assert.equal(x.任务去重键,j(x).任务键后缀);assert.equal(x.回收,j(x).主兑现)
 assert.equal(x.策略,r(x));assert.equal(x.入口,j(x).主入口)
 let y=x,seen=new Set()
 while(y.失败行动ID!=='STOP'){assert(!seen.has(y));seen.add(y);y=act[y.失败行动ID];assert.equal(y.案号,x.案号)}
 assert.equal(resolve(x).status,'DONE')
 if(x.验收D==='1')assert.equal(x.提交范围,x.验收范围)
 if(x.验收D==='0')assert.notEqual(x.提交范围,x.验收范围)
 if(x.验收D!==x.深查后D)assert(x.改约回执!=='无'&&x.改约批准人!=='无')
 if(+x.深查可用){assert.equal(resolve(x,{deep:true}).status,'DONE');assert.equal(resolve(x,{deep:true,uses:0}).status,'SHOW_BASE')}
 if(['REPAIR','SCOPE','JOINT'].includes(x.回执模式)){
 assert.equal(resolve(x,{ack:'MISS'}).status,'RELEASE')
 assert.equal(resolve(x,{ack:'MISS',executed:true}).status,'SPENT')}
 for(let rep of [0,4,5,10,19,20,25,30,35,40,50])for(let free of [false,true])for(let rule of [false,true])for(let deep of [false,true]){
 let z=resolve(x,{rep,free,rule,progress:!rule,deep})
 assert(['DONE','SHOW_BASE','RESELECT'].includes(z.status));if(z.status==='DONE')assert(z.rep<=rep&&(!z.slot||free))
 if(z.status==='RESELECT')assert(['SELF','STOP'].includes(z.target)||act[z.target].案号===x.案号)
 total++
 }
}
let tc=act['T2-03-C'],tr=act['T2-03-R']
for(let s of [{free:false},{rep:4},{progress:false}]){assert.equal(resolve(tc,s).target,'SELF');let z=resolve(tc,{...s,variant:'SELF'});assert(z.cost===11&&!z.rep&&!z.slot&&z.witness==='无')}
assert.equal(resolve(tc,{free:false,variant:'SELF',selfPermission:false}).status,'RESELECT');assert.equal(resolve(tr,{deep:true}).cost,10);assert.equal(resolve(tr,{deep:true}).D,1)
assert.equal(resolve(tr,{deep:true,ack:'MISS',executed:true}).D,0)
assert.equal(resolve(tr,{energy:4}).status,'CONFIRM')
assert.equal(resolve(tr,{nerve:0}).cost,9)
assert.equal(resolve(act['A4-01-P'],{variant:'STOP'}).D,'不计')
log({公开组:Object.keys(groups).length,旧捷径命中:hits,行动:a.length,门槛组合:total})
const round=Math.round, cent=v=>round(100*v)
assert.equal(e.length,3200);assert.equal(new Set(e.map(x=>[x.出身,x.岗位,x.性质,x.人数,x.文化,x.负责人].join())).size,3200);let all=e.map(x=>{
const [base,f,award]={运营:[10500,65,1200],产品:[11000,70,1000],技术:[11500,70,900],设计:[10500,65,1200],销售:[10000,50,1800]}[x.岗位],B=500*round(base*({三年:100,应届:95,空窗:96,转行:98,镀金:105}[x.出身])*({5:95,50:100,500:105}[x.人数])*({民营:100,公共:98,跨国:103,初创:97}[x.性质])/5e8),fac=({失联:.5,情绪:1.5}[x.负责人]||1),boss=i=>fac*(6+i*(x.文化==='冲刺'?8:6))
function net(g){let v=g-round(g*155/1000),t=Math.max(v-500000,0);return v-500000-round((3*Math.min(t,300000)+10*Math.max(0,Math.min(t-300000,900000))+20*Math.max(0,Math.min(t-1200000,1300000))+25*Math.max(0,t-2500000))/100)}
function sim(q=0,ot=0,b=0,raise=0,delta=0){return [1,2,3].reduce((s,i)=>{let p=Math.min(150,round(120+2*(i<=q?5:0)+.4*(boss(i)+delta)));return s+net(round((B+(i>=2?raise:0))*(100*f+(100-f)*p)*(i===1?8:10)/1000)+((ot>>(i-1))&1)*(+x.加班税前单价*100)+(i===3?b*100:0))},0)}
let h=sim(),u=sim(3),z=sim(0,0,award),k=Math.floor(4*Math.min(u-h,z-h)/25000)*5000,t=h+k
let m=+x.月薪调整额
assert.equal(m,10*Math.floor(k*32/100000));assert.equal(+x.加班税前单价,10*Math.round(k*({冲刺:74,汇报:70,平稳:40,人情:55})[x.文化]/100000))
for(let [key,v] of Object.entries({月薪B:B*100,普通净增H:h,全优净增U:u,普通加全奖净增Z:z,增量K:k,挑战线T:t,仅首月加班:sim(0,1),前两月加班:sim(0,3),三月均加班:sim(0,7),二月调薪:sim(0,0,0,m),二月调薪加首月加班:sim(0,1,0,m),二月调薪加前两月优秀:sim(2,0,0,m),半奖加首月加班:sim(0,1,award/2),全优加专项加面试:sim(3,0,award)-80000})){
assert.equal(cent(x[key]),v,key+x.配置号)
if(key+'余量' in x)assert.equal(cent(x[key+'余量']),v-t)
}
return x
})
for(let job of ['运营','产品','技术','销售','设计']){let group=all.filter(x=>x.岗位===job)
let rate=['前两月加班','三月均加班','二月调薪','二月调薪加首月加班'].map(key=>group.filter(x=>+x[key+'余量']>=0).length)
log(job,group.length,rate)
}
log('三表静态检查及规则预演通过')
}
