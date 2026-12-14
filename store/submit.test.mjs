import { test } from 'node:test';
import assert from 'node:assert/strict';
import { update } from './submit.mjs';

const env={CWS_MODE:'upload',CWS_ITEM_ID:'a'.repeat(32),CWS_PUBLISHER_ID:'test-publisher',CWS_CLIENT_ID:'test-client',CWS_CLIENT_SECRET:'test-only',CWS_REFRESH_TOKEN:'mock'};
const current={publishedItemRevisionStatus:{state:'PUBLISHED',distributionChannels:[{crxVersion:'1.4.16'}]}};
const archive=Buffer.from('unit-test');
function fixture(replies,mode='upload',options={}) {
  const calls=[];
  const send=async(url,options)=>{
    calls.push({url,options});
    assert.equal(options.redirect,'error');
    if(url==='https://oauth2.googleapis.com/token') return Response.json({access_token:'fake-token'});
    assert.match(url,/^https:\/\/chromewebstore\.googleapis\.com\/(upload\/)?v2\/publishers\/test-publisher\/items\/a{32}:/);
    assert.equal(options.headers.Authorization,'Bearer fake-token');
    const reply=replies.shift();
    assert.ok(reply);
    if (reply instanceof Response) return reply;
    return Response.json({itemId:env.CWS_ITEM_ID,...reply});
  };
  return {calls,run:()=>update({env:{...env,CWS_MODE:mode},version:'1.4.17',send,wait:async()=>{},archive,...options})};
}
const actionEnv={GITHUB_ACTIONS:'true',CWS_MODE:'check',CWS_ACCESS_TOKEN:'fake-token',
  CWS_ITEM_ID:env.CWS_ITEM_ID,CWS_PUBLISHER_ID:env.CWS_PUBLISHER_ID};
test('단기 토큰 연동 검사는 최초 초안도 ZIP 없이 GET 한 번으로 확인한다',async()=>{
  const name='publishers/test-publisher/items/'+env.CWS_ITEM_ID;
  for(const status of [{name},current,{submittedItemRevisionStatus:{state:'PENDING_REVIEW'}}]) {
    const f=fixture([status],'check',{env:actionEnv,archive:undefined,version:undefined});
    const message=await f.run();
    assert.match(message,/Read-only check completed/);
    assert.doesNotMatch(message,/fake-token/);
    assert.equal(f.calls.length,1);
    assert.equal(f.calls[0].url,'https://chromewebstore.googleapis.com/v2/'+name+':fetchStatus');
    assert.equal(f.calls[0].options.method,'GET');
    assert.equal(f.calls[0].options.body,undefined);
  }
});
test('검사에서 인증 실패와 ID 불일치가 발생하면 민감한 응답을 출력하지 않고 중단한다',async()=>{
  for(const status of [{itemId:'b'.repeat(32)},{name:'publishers/other/items/'+env.CWS_ITEM_ID},
    new Response('sensitive',{status:403})]) {
    const f=fixture([status],'check',{env:actionEnv});
    await assert.rejects(f.run,e=>!e.message.includes('sensitive'));
    assert.equal(f.calls.length,1);
  }
  const f=fixture([],'check',{env:{...env,...actionEnv,CWS_ACCESS_TOKEN:''}});
  await assert.rejects(f.run,/short-lived/);
  assert.equal(f.calls.length,0);
});
test('단기 토큰으로도 게시 전 초안에는 덮어쓰기를 허용하지 않는다',async()=>{
  const f=fixture([{}],'upload',{env:{...actionEnv,CWS_MODE:'upload'}});
  await assert.rejects(f.run,/lower published version/);
  assert.equal(f.calls.length,1);
  const ok=fixture([current,{uploadState:'SUCCEEDED'}],'upload',{env:{...actionEnv,CWS_MODE:'upload'}});
  assert.match(await ok.run(),/Draft/);
  assert.deepEqual(ok.calls.map(c=>c.options.method),['GET','POST']);
});
test('기본 업데이트는 기존 항목의 초안만 교체한다',async()=>{
  const f=fixture([current,{uploadState:'SUCCEEDED',crxVersion:'1.4.17'}]);
  assert.match(await f.run(),/Draft/);
  assert.equal(f.calls.length,3);
  assert.match(f.calls[2].url,/\/upload\/v2\/.+:upload$/);
  assert.equal(f.calls[2].options.body,archive);
});
test('비동기 업로드 후 명시한 경우에만 검토를 요청하고 공개를 보류한다',async()=>{
  const f=fixture([current,{uploadState:'IN_PROGRESS'},{lastAsyncUploadState:'SUCCEEDED'},{state:'PENDING_REVIEW'}],'review');
  assert.match(await f.run(),/PENDING_REVIEW/);
  assert.deepEqual(JSON.parse(f.calls[4].options.body),{publishType:'STAGED_PUBLISH',skipReview:false});
});
test('심사 중, 동일 버전, 정책 경고, 등록 전, 항목 불일치는 모두 업로드 전에 중단한다',async()=>{
  for(const status of [{...current,submittedItemRevisionStatus:{state:'STAGED'}},
    {...current,submittedItemRevisionStatus:{state:'PENDING_REVIEW'}},{...current,warned:true},
    {...current,takenDown:true},{...current,itemId:'b'.repeat(32)},{...current,lastAsyncUploadState:'IN_PROGRESS'},
    {publishedItemRevisionStatus:{distributionChannels:[{crxVersion:'1.4.17'}]}},{}]) {
    const f=fixture([status]); await assert.rejects(f.run); assert.equal(f.calls.length,2);
  }
});
test('업로드 실패와 잘못된 응답은 제출로 이어지지 않는다',async()=>{
  for(const result of [{uploadState:'FAILED'},{uploadState:'SUCCEEDED',crxVersion:'9.0.0'},new Response('sensitive',{status:403})]) {
    const f=fixture([current,result],'review'); await assert.rejects(f.run,e=>!e.message.includes('sensitive')); assert.equal(f.calls.length,3);
  }
  const f=fixture([],'public'); await assert.rejects(f.run); assert.equal(f.calls.length,0);
});
