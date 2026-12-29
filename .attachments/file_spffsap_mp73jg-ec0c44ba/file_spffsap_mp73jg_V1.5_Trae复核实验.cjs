const root='./画饼鉴定所_V1.5_开发资料包/'
const {run,plan,e,cases,tables,strategies}=require(root+'整局引擎.cjs')
const {save,read,parse}=require(root+'数据读写.cjs')
const stats=[],baseline={},deep={changed:0,changedNet:0,better:0,worse:0,changedEnd:0,unused:0,completeGain:0}
for(let strategy of ['S3','S5','S8','S6']){
for(let accuracy of strategy==='S6'?[75]:[50,75,95]){
let hits=0,reveals=0,net=0,changes=0,cash=0,work=0,offers=0,perfect=0,clear=0,changedEnd=0,promote=0,rest=0,n=0
for(let [config,w] of Object.entries(e)){
 let seed=3100000+Number(config.slice(1)),p=plan(w,seed)
 let options={quality:70,accuracy,cv:'TRUE',originSkill:false,buy:'NONE'}
 let r=run({config,seed,plan:p,strategy,mode:'S',options})
 n++;hits+=r.hits;reveals+=r.revealed;net+=r.net;offers+=+r.offer;perfect+=+r.win.includes('CH04');clear+=+(r.end==='人间清醒');promote+=+(r.end==='稳步晋升')
 let k=strategy+config
 if(strategy==='S6'){
 let b=baseline['S3mid'+config]
 deep.changed+=+(b.choices.join()!==r.choices.join());deep.changedNet+=+(b.net!==r.net);deep.better+=+(b.net>r.net);deep.worse+=+(b.net<r.net);deep.changedEnd+=+(b.end!==r.end);deep.unused+=+(b.deep===2);deep.completeGain+=+b.complete- +r.complete
 }else{
 if(accuracy===50)baseline[k]=r
 if(strategy==='S3'&&accuracy===75)baseline['S3mid'+config]=r
 let b=baseline[k]
 changes+=+(b.choices.join()!==r.choices.join());cash+=+(b.net!==r.net);work+=+(JSON.stringify(b.D)!==JSON.stringify(r.D)||JSON.stringify(b.Q)!==JSON.stringify(r.Q));changedEnd+=+(b.end!==r.end)
 }
}
stats.push({策略:strategies[strategy].名称,设定准确率:accuracy,局数:n,实际命中率:(hits/reveals*100).toFixed(2),平均净增:(net/n/100).toFixed(2),获邀请:offers,晋升:promote,识饼高手:perfect,人间清醒:clear,相比50行动变化:changes,相比50净增变化:cash,相比50交付或质量变化:work,相比50结局变化:changedEnd})
}}
console.table(stats.slice(0,9));console.log(deep)
save('../V1.5_Trae复核_准确率隔离实验.csv',stats.slice(0,9))
let count={earlyRaise:0,lateRaise:0,rep60:0,offer:0,inviteAndRisk:0,tripAndNoFormal:0,s8offers:0,s8noTalk:0,dec:0,decByOnlyOffer:0}
for(let b=0;b<2;b++)for(let [config,w] of Object.entries(e)){
 let seed=1500000+b*100000+Number(config.slice(1)),p=plan(w,seed)
 for(let strategy of Object.keys(strategies)){
 let r=run({config,seed,strategy,mode:'S',plan:p,options:{originSkill:seed%2===0}})
 count.earlyRaise+=+(r.raise===2);count.lateRaise+=+(r.raise===3);count.rep60+=+(r.rep>=60);count.offer+=+r.offer;count.inviteAndRisk+=+(r.offer&&r.risk>0)
 count.tripAndNoFormal+=+!!(r.offer&&r.trip&&r.slot[3]!=='TALK')
 if(strategy==='S8'&&r.offer){count.s8offers++;count.s8noTalk+=+(r.slot[3]!=='TALK')}
 if(r.end==='体面退出'){count.dec++;if(!(r.complete&&r.net>=Math.round(w.普通净增H*100)&&r.cash>=1000000&&(r.work||r.recommend)))count.decByOnlyOffer++}
 }}
console.log(count)
const old=parse(read('../V1.4案件路由与制作清单.csv'))
for(let k of ['决定性线索','普查规则','普查进度'])console.log(k,cases.filter(x=>old.find(y=>y.案号===x.案号)[k]===x[k]).length)
for(let k of ['普查规则','普查进度']){
let guess=x=>/已签并留额|已生效并占位/.test(x[k])?'已经锁定':/签权齐备，有名额，可写入本期|两岗可签，余量一席，通道开放/.test(x[k])?'尚可补救':'期限内无法兑现'
console.log(k,'仅读句式',cases.filter(x=>guess(x)===x.初始事实).length)
}
let h=[0,0,0,0]
for(let [config,w] of Object.entries(e)){
 let history=[],answers=[3100000,3200000].map(base=>{
  let seed=base+Number(config.slice(1)),p=plan(w,seed,'S',history)
  history.push(p)
  return run({config,seed,plan:p,strategy:'S3',mode:'S',options:{quality:70,accuracy:75,cv:'TRUE',originSkill:false,buy:'NONE'}}).answers.map(x=>x.split('=')[0])
 })
 if(answers.every(x=>x.length===3))h[answers[1].filter(x=>answers[0].includes(x)).length]++
}
console.log('第二局重复0至3题的组数',h)
