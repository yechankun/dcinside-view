import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { newer } from '../src/release.js';
import { validVersion } from '../tools/version.mjs';

const required = ['CWS_PUBLISHER_ID','CWS_ITEM_ID','CWS_CLIENT_ID','CWS_CLIENT_SECRET','CWS_REFRESH_TOKEN'];
const succeeded = state => state === 'SUCCEEDED' || state === 'UPLOAD_SUCCEEDED';
const pending = state => state === 'IN_PROGRESS' || state === 'UPLOAD_IN_PROGRESS';

// Updates only. No initial listing creation, review bypass, public rollout or rollback.
export async function update({env,archive,version,send=fetch,wait=sleep}) {
  for (const key of required) if (!env[key]?.trim()) throw Error('Missing ' + key);
  const { CWS_ITEM_ID:item, CWS_PUBLISHER_ID:publisher, CWS_MODE:mode } = env;
  if (!/^[a-p]{32}$/.test(item) || !/^[a-zA-Z0-9_-]{1,128}$/.test(publisher) ||
      !validVersion(version) || !['upload','review'].includes(mode)) throw Error('Check item, publisher, version and mode.');
  async function request(url,options) {
    const res = await send(url, {...options, redirect:'error',signal:AbortSignal.timeout(60000)});
    // Never print remote request/response bodies, including tokens or credentials.
    if (!res.ok) throw Error('Google API returned HTTP ' + res.status + '. Check the dashboard before retrying.');
    return res.json();
  }
  const auth = await request('https://oauth2.googleapis.com/token', {
    method:'POST',body:new URLSearchParams({grant_type:'refresh_token',client_id:env.CWS_CLIENT_ID,
      client_secret:env.CWS_CLIENT_SECRET,refresh_token:env.CWS_REFRESH_TOKEN}),
  });
  if (!auth.access_token) throw Error('OAuth did not return an access token.');
  const base = 'https://chromewebstore.googleapis.com';
  const resource = '/v2/publishers/'+publisher+'/items/'+item;
  async function call(name,body,type) {
    const headers = {Authorization:'Bearer '+auth.access_token};
    if (type) headers['Content-Type'] = type;
    const r = await request(base+(name==='upload'?'/upload':'')+resource+':'+name,
      {method:body?'POST':'GET',body,headers});
    if (r.itemId!==item) throw Error('Unexpected item ID.');
    return r;
  }
  const status = await call('fetchStatus');
  if (status.takenDown || status.warned || status.submittedItemRevisionStatus || pending(status.lastAsyncUploadState)) {
    throw Error('A submission, upload or policy decision needs attention in the dashboard.');
  }
  const channels=status.publishedItemRevisionStatus?.distributionChannels || [];
  if (!channels.length || !channels.every(c=>newer(version,c.crxVersion))) throw Error('Expected an existing item with a lower published version.');
  const upload=await call('upload',archive,'application/zip');
  let state=upload.uploadState;
  for(let i=0; pending(state) && i<24; i++) {
    await wait(5000);
    state=(await call('fetchStatus')).lastAsyncUploadState;
  }
  if (!succeeded(state)) throw Error('Upload not confirmed. Check the draft in the dashboard.');
  if (upload.crxVersion && upload.crxVersion!==version) throw Error('Unexpected uploaded version.');
  if (mode==='upload') return 'Draft uploaded. Review was not requested.';
  const result=await call('publish',JSON.stringify({publishType:'STAGED_PUBLISH',skipReview:false}),'application/json');
  return 'Review requested with manual publication. Status ' + (result.state || 'see dashboard');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const dir = new URL('../artifacts/webstore/kit/01-upload/',import.meta.url);
  const archive = await readFile(new URL('dcview-store.zip',dir));
  const digest = createHash('sha256').update(archive).digest('hex');
  const sha = await readFile(new URL('dcview-store.zip.sha256',dir),'utf8');
  if (sha.trim()!==digest+'  dcview-store.zip') throw Error('Invalid ZIP checksum.');
  console.log(await update({ env:process.env, archive, version:process.env.DC_RELEASE_VERSION }));
}
