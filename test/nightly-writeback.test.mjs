import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { appendEvent, materialize, readEvents } from '../vendor/memory/src/longterm.mjs';
import { findEpisode, episodeTurns } from '../vendor/memory/src/episode.mjs';
import { runNightlyWriteback, listNightlyWriteback, undoNightlyWriteback } from '../vendor/memory/src/nightly-writeback.mjs';
import { registerMemoryTools } from '../lib/tools.js';
import { windowView } from '../lib/workbench/state.js';

const key = 'private:12345';
const sessionId = 'session-fixture-nightly';
const ms = stamp => Date.parse(`2026-11-21T${stamp}+08:00`);
const iso = time => new Date(time).toISOString();
const now = ms('23:00:30');
function dirOf(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dsmp-night-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return dir;
}
function save(dir, file, rows) {
  const dest = path.join(dir,file);
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,rows.map(row=>JSON.stringify(row)).join('\n')+'\n');
}
function fixture(t) {
  const dir = dirOf(t);
  const old = {ev:'fact',id:'f-photo',sig:'f-photo',key,at:ms('08:00:00') - 7 * 86400000,about:'user',status:'active',tier:'general',I:0.6,
    hits:4,lastAt:ms('08:00:00') - 7 * 86400000,value:'日落时常拍河边倒影',text:'我常去河边拍倒影，偏爱日落时分。',topicId:'t-photo',slot:'pref',author:'self'};
  appendEvent(old,dir);
  const current = {ev:'fact',id:'f-new',sig:'f-new',key,at:ms('21:05:00'),about:'user',value:'喜欢拍摄水面',text:'喜欢拍摄水面',
    author:'self',topicId:'t-photo',slot:'note',source:{model:'self',sessionId,turn:7}};
  appendEvent(current,dir);
  const owner = '我常在日落时到河边拍倒影，今天聊到水面构图。';
  const assistant = '你以前确实常去河边拍倒影。';
  const gap = '我通常喜欢用纸笔整理待查资料。';
  const raw = (role,id,text,at)=>({role,key,messageId:id,ts:iso(at),text,review:{saidAt:at,arrivedAt:iso(at),sent:role==='assistant',eligible:true,text}});
  save(dir,`raw/hot/2026-11-21/private_12345.jsonl`,[
    raw('user','m-1',owner,ms('21:04:00')),raw('assistant','m-2',assistant,ms('21:06:00')),
    raw('user','m-3',gap,ms('21:30:00')),raw('user','after','我每天喝茶。',ms('23:00:00'))
  ]);
  save(dir,`window/${sessionId}/turns.jsonl`,[{turn:7,key,at:iso(ms('21:04:00')),sessionId,
    userRaw:{text:owner,msgIds:['m-1']},spoken:[{text:assistant}],reply:{text:'内部回复不可作为原话'}}]);
  return {dir,old,current,owner,assistant,gap};
}

function modelFor(f, trace) {
  return async ({caller,userContent})=>{
    const data = JSON.parse(userContent); trace.push(caller);
    const shaped = {
      'daily-review-gap':()=>data.map(row=>row.text===f.gap ? {id:row.id,verdict:'missing',topicId:'t-study',slot:'pref',value:f.gap,quote:f.gap} : {id:row.id,verdict:'covered'}),
      'daily-review-gap-verify':()=>data.map(row=>({id:row.id,verified:true})),
      'daily-review-link':()=>data.map(row=>{
        assert.deepEqual(row.messages.map(m=>m.text),[f.owner,f.assistant]);
        assert.deepEqual(row.facts.map(fact=>fact.id),['f-photo']);
        return {id:row.id,links:row.messages.map(m=>({factId:'f-photo',messageId:m.id,quote:m.text}))};
      }),
      'daily-review-assess':()=>data.map(row=>({id:row.id,verdict:'refresh',text:'我偏爱在日落时到河边拍倒影。',evidence:row.messages.map(m=>({id:m.id,quote:m.text}))})),
      'daily-review-verify':()=>data.map(row=>({id:row.id,equivalent:true}))
    };
    return {ok:true,model:'fixture',text:JSON.stringify(shaped[caller]())};
  };
}

test('nightly checks gaps before review, targets earlier fact from both anchored speakers, and writes once',async t=>{
  const f=fixture(t), trace=[];
  const callModel=modelFor(f,trace);
  const options={dir:f.dir,key,now,callModel,budgetMs:60000};
  const initial=fs.readFileSync(path.join(f.dir,'state/longterm.jsonl'),'utf8');
  const shadow=await runNightlyWriteback(options);
  assert.equal(shadow.inputMessages,3);
  assert.equal(shadow.writes,1);
  assert.equal(shadow.linksChecked,1);
  assert.equal(shadow.failed,0);
  assert.deepEqual(trace,['daily-review-gap','daily-review-gap-verify','daily-review-link','daily-review-assess','daily-review-verify']);
  assert.equal(fs.readFileSync(path.join(f.dir,'state/longterm.jsonl'),'utf8'),initial);
  const summary=listNightlyWriteback(f.dir);
  const rewrite=summary.find(row=>row.verdict==='refresh');
  assert.deepEqual(rewrite.triggerFactIds,['f-new']);
  assert.deepEqual(rewrite.evidence.map(e=>e.side),['owner','assistant']);
  assert.equal(summary.filter(row=>row.verdict==='missing').length,1);
  for(let i=0;i<2;i++) await runNightlyWriteback({...options,mode:'write'});
  const applied=readEvents(f.dir).rows.filter(e=>e.nightly);
  assert.equal(applied.length,2);
  const current=materialize(readEvents(f.dir).rows,[],now);
  const updated=current.find(f=>f.id==='f-photo');
  assert.equal(updated.versions,2);
  assert.equal(updated.I,0.6);
  assert.equal(updated.hits,4);
  assert.equal(updated.lastAt,f.old.lastAt);
  assert.equal(updated.lastRewriteAt,now);
  assert.equal(current.find(f=>f.id==='f-new').text,f.current.text);
  assert.equal(undoNightlyWriteback(f.dir,rewrite.id,now+1000).ok,true);
  assert.equal(undoNightlyWriteback(f.dir,rewrite.id,now+2000).duplicate,true);
  assert.equal(materialize(readEvents(f.dir).rows,[],now+3000).find(f=>f.id==='f-photo').lastRewriteAt,0);
});

test('night without daytime writes never runs old fact selection; availability and retries are visible',async t=>{
  const f=fixture(t), trace=[];
  fs.truncateSync(path.join(f.dir,'state/longterm.jsonl'),0);
  appendEvent(f.old,f.dir);
  const options={dir:f.dir,key,now,callModel:async r=>{trace.push(r.caller);return {ok:false};}};
  const status = await runNightlyWriteback(options);
  assert.equal(status.writes,0);
  assert.deepEqual(trace,['daily-review-gap']);
  assert.equal(status.failed,3);
  assert.ok(listNightlyWriteback(f.dir).every(row=>row.verdict==='retry'));
  await assert.rejects(()=>runNightlyWriteback({...options,historical:true}),/输出目录必须分开/);
});

test('nightly writes an independent same-slot fact just once and skips an existing equivalent', async t => {
  const f = fixture(t);
  const prior = '我偏爱用纸笔整理待查资料';
  const distinct = '我出门前会把充电线放进背包';
  appendEvent({ ...f.old, id:'f-paper', sig:'f-paper', value:prior, text:prior, topicId:'t-life', slot:'note' }, f.dir);
  const raw = (messageId, text) => ({ role:'user', key, messageId, ts:iso(ms('21:30:00')), text,
    review:{ saidAt:ms('21:30:00'), eligible:true, text } });
  save(f.dir, 'raw/hot/2026-11-21/private_12345.jsonl', [raw('distinct',distinct), raw('equivalent',prior+'。')]);
  const callModel = async ({caller,userContent}) => {
    const rows = JSON.parse(userContent);
    const result = rows.map(row => caller === 'daily-review-gap'
      ? { id:row.id, verdict:'missing', topicId:'t-life', slot:'note', value:row.text, quote:row.text }
      : { id:row.id, verified:true });
    return { ok:true, text:JSON.stringify(result) };
  };
  const options = { dir:f.dir, key, now, mode:'write', callModel };
  await runNightlyWriteback(options);
  await runNightlyWriteback(options);
  const applied = readEvents(f.dir).rows.filter(row => row.nightly);
  assert.deepEqual(applied.map(row => row.value), [distinct]);
  assert.ok(materialize(readEvents(f.dir).rows,[],now).some(row => row.value === prior));
});

test('nightly applies an independently verified scope clarification and can undo it', async t => {
  const f = fixture(t);
  const { createMemoryEngine } = await import('../vendor/memory/src/engine.mjs');
  const store = await import('../vendor/memory/src/store.mjs');
  const oldDir = process.env.QQ_MEMORY_DIR;
  process.env.QQ_MEMORY_DIR = f.dir;
  store.setActiveDir(f.dir);
  t.after(() => {
    store.setActiveDir('');
    if (oldDir === undefined) delete process.env.QQ_MEMORY_DIR;
    else process.env.QQ_MEMORY_DIR = oldDir;
  });
  const engine = createMemoryEngine({
    getConfig: () => ({ dir:f.dir, enabled:true, profile:{enabled:true}, inject:{enabled:true}, monthly:{enabled:false} }),
    host: { getOwnerKey:() => key }
  });
  const prior = '以后禁用聊天记录压缩';
  const narrower = '以后禁用聊天记录压缩这项要求只限私聊，其他场景继续压缩';
  appendEvent({ ...f.old, id:'f-scope', sig:'f-scope', value:prior, text:prior, quote:prior, topicId:'t-life', slot:'note' }, f.dir);
  store.writeProfile(engine.buildProjectedCard(now).text);
  const before = engine.composePrompt(key,sessionId,'请核对');
  assert.ok(before.text.includes(prior));
  engine.commitInjections(key,sessionId,before);
  save(f.dir, 'raw/hot/2026-11-21/private_12345.jsonl', [{
    role:'user', key, messageId:'clarification', ts:iso(ms('21:30:00')), text:narrower,
    review:{ saidAt:ms('21:30:00'), eligible:true, text:narrower }
  }]);
  const callModel = async ({caller,userContent}) => {
    const rows = JSON.parse(userContent);
    const result = rows.map(row => caller === 'daily-review-gap'
      ? { id:row.id, verdict:'missing', topicId:'t-life', slot:'note', value:narrower, quote:narrower, narrowsFactId:'f-scope' }
      : { id:row.id, verified:true, narrowsFactId:'f-scope' });
    return { ok:true, text:JSON.stringify(result) };
  };
  const options = { dir:f.dir, key, now, mode:'write', callModel };
  await runNightlyWriteback(options);
  await runNightlyWriteback(options);
  const events = readEvents(f.dir).rows;
  const applied = events.filter(row => row.nightly);
  assert.equal(applied.length, 1);
  assert.equal(applied[0].id, 'f-scope');
  const current = materialize(events,[],now).find(row => row.id === 'f-scope');
  assert.equal(current.value, narrower);
  assert.equal(current.text, narrower);
  assert.equal(current.I, f.old.I);
  store.writeProfile(engine.buildProjectedCard(now).text);
  const updated = engine.composePrompt(key,sessionId,'请核对');
  assert.ok(updated.text.includes(narrower));
  assert.equal(updated.text.split(prior).length, 2);
  engine.commitInjections(key,sessionId,updated);
  assert.ok(engine.composePrompt(key,'new-session','请核对').text.includes(narrower));
  assert.equal(undoNightlyWriteback(f.dir,applied[0].nightly.proposalId,now+1000).ok, true);
  const reverted = materialize(readEvents(f.dir).rows,[],now+1000).find(row => row.id === 'f-scope');
  assert.equal(reverted.value, prior);
  assert.equal(reverted.text, prior);
  assert.equal(reverted.quote, prior);
});

test('nightly spends limited catch-up budget on the oldest unprocessed batch first', async t => {
  const dir = dirOf(t);
  const day = 86400000;
  for (const [date,offset,text] of [
    ['2026-11-19',2*day,'我喜欢在纸本上列读书清单'],
    ['2026-11-21',0,'我喜欢在日落前整理工具箱']
  ]) {
    const at = ms('21:30:00') - offset;
    save(dir, 'raw/hot/'+date+'/private_12345.jsonl', [{
      role:'user', key, messageId:date, ts:iso(at), text,
      review:{ saidAt:at, eligible:true, text }
    }]);
  }
  const seen = [];
  const callModel = async ({userContent}) => {
    const rows = JSON.parse(userContent);
    seen.push(...rows.map(row => row.text));
    return {ok:true,text:JSON.stringify(rows.map(row => ({id:row.id,verdict:'ignore'})))};
  };
  const first = await runNightlyWriteback({ dir,key,now,callModel,maxItems:1 });
  assert.equal(first.deferred,1);
  assert.deepEqual(seen,['我喜欢在纸本上列读书清单']);
  const next = await runNightlyWriteback({ dir,key,now:now+day,callModel,maxItems:1 });
  assert.equal(next.deferred,0);
  assert.deepEqual(seen,['我喜欢在纸本上列读书清单','我喜欢在日落前整理工具箱']);
});

test('episode members are exact, ordered, missing-aware and available outside recent 500',async t=>{
  const dir=dirOf(t);
  const rows=Array.from({length:520},(_,i)=>({turn:i+1,key,at:iso(ms('18:00:00')+(i+1)*1000),userRaw:{text:`原话 ${i+1}`}}));
  save(dir,`window/${sessionId}/turns.jsonl`,rows);
  const id='ep-2026-11-21-12345678-519';
  const episode={id,key,sessionId,day:'2026-11-21',turnFrom:519,turnTo:2,turns:[{turn:519},{turn:999},{turn:2}]};
  save(dir,'episodes/2026-11.jsonl',[episode]);
  const selected=episodeTurns(dir,findEpisode(dir,'ep-12345678-519'));
  assert.deepEqual(selected.rows.map(row=>row.turn),[519,2]);
  assert.deepEqual(selected.missing,[999]);
  const panel=await windowView(dir,sessionId,60,{episodeId:id});
  assert.deepEqual(panel.turns.map(row=>row.turn),[519,2]);
  assert.equal(panel.sourceState,'partial');
  const tools=new Map();
  registerMemoryTools({ctx:{tools:{register(def){tools.set(def.name,def.execute);return ()=>{};}}},dir:()=>dir,canWrite:()=>false,ownerKey:()=>key});
  const read=tools.get('dsmp_memory_window');
  assert.equal((await read({episodeId:id})).count,2);
  assert.equal((await read({sessionId,turnFrom:2,turnTo:2})).count,1);
});



test('accepted old and fresh sessions each receive the updated bounded fact card once',async t=>{
  const { createMemoryEngine } = await import('../vendor/memory/src/engine.mjs');
  const store = await import('../vendor/memory/src/store.mjs');
  const dir=dirOf(t);
  const oldDir=process.env.QQ_MEMORY_DIR;
  process.env.QQ_MEMORY_DIR=dir;
  store.setActiveDir(dir);
  t.after(()=>{store.setActiveDir(''); if(oldDir===undefined) delete process.env.QQ_MEMORY_DIR; else process.env.QQ_MEMORY_DIR=oldDir;});
  // 三态默认按 key 类型决定（policy.mjs）：主人私聊 full。注册 ownerKey，避免 key 被当成他人私聊落到 chat。
  const engine=createMemoryEngine({getConfig:()=>({dir,enabled:true,profile:{enabled:true},inject:{enabled:true},monthly:{enabled:false}}),host:{getOwnerKey:()=>key}});
  store.writeProfile('旧版本条目');
  const first=engine.composePrompt(key,sessionId,'请核对');
  assert.match(first.text,/旧版本条目/);
  engine.commitInjections(key,sessionId,first);
  store.writeProfile('当前版本条目');
  const updated=engine.composePrompt(key,sessionId,'请核对');
  assert.match(updated.text,/当前版本条目/);
  assert.doesNotMatch(updated.text,/旧版本条目/);
  assert.ok(updated.injected.text.length <= 2800);
  engine.commitInjections(key,sessionId,updated);
  assert.doesNotMatch(engine.composePrompt(key,sessionId,'继续').text,/当前版本条目/);
  assert.match(engine.composePrompt(key,'new-session','继续').text,/当前版本条目/);
});
