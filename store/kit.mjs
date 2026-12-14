import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { zip } from '../tools/zip.mjs';
import { disclosures, graphics, screenshots, sections, optionalVideo, releaseNote } from './fields.mjs';

const home = new URL('../artifacts/webstore/',import.meta.url);
const kit = new URL('kit/',home);
const entries=[];
const read = relative=>readFile(new URL(relative,import.meta.url));
async function put(name,contents) {
  const data = Buffer.from(contents);
  const dest=new URL(name,kit);
  await mkdir(new URL('./',dest),{recursive:true});
  await writeFile(dest,data);
  entries.push({ name,data });
}
for (const name of ['dcview-store.zip','dcview-store.zip.sha256']) {
  const file='01-upload/'+name;
  entries.push({name:file,data:await readFile(new URL(file,kit))});
}
const {version} = JSON.parse(await readFile(new URL('extension/manifest.json',home)));
const digest = createHash('sha256').update(entries[0].data).digest('hex');
if(!entries[1].data.toString().startsWith(digest+'  ')) throw Error('Invalid packaged extension.');
for (const image of graphics) await put('02-images/'+image+'.png',await read('assets/'+image+'.png'));
await put('03-text/PRIVACY.md',await read('../PRIVACY.md'));
await put('03-text/automation.md',await read('README.md'));
await put('04-optional-video/dcview.mp4',await read('../media/dcview.mp4'));
await put('04-optional-video/dcview.ko.srt',await read('../media/dcview.ko.srt'));
const notice = '디시뷰 개발자는 별도 서버로 개인정보를 수집하지 않습니다. 기기 안에서 처리하는 정보와 사용자가 선택한 외부 전송까지 포함한 신고 검토안입니다. 현재 대시보드의 항목 설명과 대조하고 실제 운영자가 사실과 일치하는 범위에서 확인하세요.';
const certification = '판매나 무관한 목적의 이용·이전, 신용평가·대출 목적의 이용·이전이 없다는 세 확인란은 게시자가 직접 확인합니다. 건강·결제·위치 정보를 따로 수집하거나 위치를 추정하는 기능은 없습니다.';
const videoNote = '선택 사항입니다. 캐릭터 그림과 음성의 외부 홍보 이용 범위를 확인한 경우에만 YouTube에 올리고 그 주소를 넣으세요. 처음에는 동영상 칸을 비워 두어도 됩니다.';
const instructions = [
  'Chrome 웹 스토어 개발자 대시보드에서 새 항목을 만들고 01-upload/dcview-store.zip 하나만 올리세요.',
  '스토어 등록정보에 상세 설명과 링크를 붙여 넣고 02-images에서 아이콘, 01~05 스크린샷과 홍보 이미지 두 장을 선택하세요.',
  '개인정보 보호에서 단일 목적, 권한 사유, 원격 코드 여부, 데이터 사용과 방침 URL을 확인하세요.',
  '배포 범위와 심사자용 안내를 입력하세요. 심사 후 자동으로 게시하지 않으려면 자동 게시 체크를 해제하세요.',
];
const text = [
  '디시뷰 '+version+' · Chrome 웹 스토어 제출 안내',releaseNote+' (추천 설정)',...instructions,
  ...sections.map(([name,fields])=>'■ '+name+'\n\n'+fields.map(([title,value])=>'['+title+']\n'+value).join('\n\n')),
  '■ 데이터 사용', notice,...disclosures.map(([name,reason])=>name+' — '+reason),certification,
  '■ 선택 영상', videoNote,...optionalVideo.map(([name,value])=>name+'\n'+value),
].join('\n\n');
await put('03-text/listing.ko.txt',text+'\n');

const escape = value=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const fields = items=>items.map(([label,value])=>`<article><header><h3>${label}</h3><button type="button" aria-label="${label} 복사">복사</button></header><pre>${escape(value)}</pre></article>`).join('');
const figure = (name,label)=>`<a href="02-images/${name}.png" target="_blank" rel="noopener"><figure><img src="02-images/${name}.png" alt="${label}"><figcaption>${label}</figcaption></figure></a>`;
const html = `<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>디시뷰 · 스토어 등록 도우미</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f7fc;color:#172544;font:16px/1.68 "Noto Sans KR","Malgun Gothic",sans-serif;letter-spacing:-.025em}
main,nav,.mast{width:min(1056px,92vw);margin:auto}
.banner{background:#244ade;color:white}.mast{display:flex;align-items:center;justify-content:space-between;min-height:285px;gap:14px}
.mast img{width:330px;max-width:38vw}.mast strong{color:#ffeb67}.mast h1{font-size:clamp(32px,4.5vw,49px);line-height:1.25;margin:12px 0 25px;letter-spacing:-.065em}
a{color:#1847cf;text-decoration:none}a:hover{text-decoration:underline}
.cta{display:inline-block;background:#ffdf46;color:#0f265b;padding:12px 19px;border-radius:11px;font-size:15px;font-weight:750}
.second{color:white;margin-left:18px;display:inline-block}
aside{background:white;position:sticky;top:0;box-shadow:0 1px 0 #dfe5f2;z-index:1}nav{display:flex;align-items:center;gap:25px;white-space:nowrap;overflow:auto;padding:16px 0;font-weight:650}
section{scroll-margin-top:80px;margin:44px 0}h2{margin:0 0 18px;font-size:26px;letter-spacing:-.05em}h3{margin:0;font-size:16px}
article,ul,.list{padding:19px 24px;border-radius:15px;border:1px solid #dbe2f0;background:white;margin:10px 0}
ul{list-style:none}li{margin:10px 0}label{cursor:pointer}input{height:18px;width:18px;accent-color:#214cd9;margin:0 10px 0 0;vertical-align:middle}
header{display:flex;align-items:center;justify-content:space-between;gap:8px}
h3{overflow-wrap:anywhere;min-width:0}strong,label,p,figcaption{overflow-wrap:anywhere}
pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:10px 0 0;font:inherit;color:#35445e;line-height:1.75}
button{cursor:pointer;border:0;background:#e9efff;color:#1741be;font-weight:700;border-radius:9px;padding:9px 15px;flex-shrink:0}
button:hover,button:focus{background:#224add;color:white}
.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}.more{margin-top:20px;grid-template-columns:1fr 1.6fr 3fr}
figure{margin:0}figure img{display:block;width:100%;border-radius:10px}figcaption{font-size:14px;font-weight:650;margin-top:7px}
.notes{padding:16px 19px;background:#e7edff;border-left:4px solid #224ade;border-radius:3px 12px 12px 3px}
.row{display:grid;grid-template-columns:170px 1fr;padding:11px 0}.row+.row{border-top:1px solid #e7eaf2}
details{background:white;border-radius:12px;padding:14px 22px}summary{cursor:pointer;font-weight:700}small,code{overflow-wrap:anywhere}footer{padding:24px 0 44px;color:#526383;font-size:14px}
@media(max-width:720px){.mast{padding:26px 0}.mast img{display:none}.grid,.more{grid-template-columns:1fr 1fr}.row{display:block}.row strong{display:block}.second{margin:10px 5px}article,ul,.list{padding:14px}nav{gap:18px}}
</style>
<body><div class="banner"><div class="mast"><div><strong>디시뷰　/　v${version}</strong><h1>Chrome 웹 스토어 등록</h1>
<a class="cta" target="_blank" rel="noopener" href="https://chrome.google.com/webstore/devconsole">개발자 대시보드 열기 ↗</a>
<a class="second" href="01-upload/dcview-store.zip" download>제출 ZIP 받기 ↓</a></div><img alt="디시뷰" src="02-images/promo-440x280.png"></div></div>
<aside><nav><a href="#start">시작</a><a href="#listing">등록정보</a><a href="#images">이미지</a><a href="#privacy">개인정보</a><a href="#review">테스트 및 배포</a><a href="#video">선택 영상</a></nav></aside>
<main><section id="start"><h2>제출 순서</h2><p class="notes"><strong>업로드 파일은 dcview-store.zip 한 개입니다.</strong> 이 안내 페이지는 오프라인에서 열리며 Google에 파일을 보내거나 심사를 요청하지 않습니다.</p>
<ul>${instructions.map(t=>'<li><label><input type="checkbox">'+t+'</label></li>').join('')}</ul>
<small>SHA-256　<code>${digest}</code></small></section>
<section id="listing"><h2>스토어 등록정보</h2><p>${releaseNote} 기준으로 준비했습니다. 실제 배포 설정은 대시보드에서 정합니다.</p>${fields(sections[0][1])}</section>
<section id="images"><h2>스크린샷 · 1280 × 800</h2><div class="grid">${screenshots.map((name,i)=>figure(name,['01　분할 보기','02　PC 보이스리플','03　정보와 후기','04　다크 모드','05　관심 키워드'][i])).join('')}</div>
<h2 style="margin-top:32px">아이콘과 홍보 이미지</h2><div class="grid more">${figure('icon-128','아이콘 · 128 × 128')}${figure('promo-440x280','작은 타일 · 440 × 280')}${figure('marquee-1400x560','대형 타일 · 1400 × 560')}</div></section>
<section id="privacy"><h2>개인정보 보호</h2>${fields(sections[1][1])}<h2 style="margin-top:32px">데이터 사용 검토</h2>
<p class="notes">${notice}</p><div class="list">${disclosures.map(([label,value])=>'<div class="row"><strong>'+label+'</strong><span>'+value+'</span></div>').join('')}</div><p>${certification}</p></section>
<section id="review"><h2>심사자용 안내</h2><p>영문과 한글 중 한 가지를 복사하세요. 별도의 테스트 ID와 비밀번호는 필요하지 않습니다.</p>${fields(sections[2][1])}<p class="notes">PC 보이스리플은 비공식 앱 인증을 사용합니다. 디시인사이드나 Google의 별도 승인을 받았다고 표시하지 마세요. 첫 심사에서는 자동 게시 해제를 권합니다.</p></section>
<section id="video"><details><summary>선택 사항 · 27초 광고와 자막</summary><p>${videoNote}</p><a href="04-optional-video/dcview.mp4">MP4 열기</a>　<a href="04-optional-video/dcview.ko.srt">한국어 자막</a>${fields(optionalVideo)}</details></section>
<footer><a href="03-text/listing.ko.txt">제출 문구 모음</a>　·　<a href="03-text/PRIVACY.md">방침 원문</a>　·　<a href="03-text/automation.md">자동화 안내</a></footer></main>
<script>
for(const button of document.querySelectorAll('article button'))button.onclick=async()=>{
 const pre=button.closest('article').querySelector('pre');
 try{await navigator.clipboard.writeText(pre.textContent);button.textContent='복사됨'}catch{
 const selection=getSelection(),range=document.createRange();range.selectNodeContents(pre);selection.removeAllRanges();selection.addRange(range);
 button.textContent=document.execCommand('copy')?'복사됨':'Ctrl+C'}
 setTimeout(()=>button.textContent='복사',1800);
};
</script></body></html>`;
await put('index.html',html);
const bundle=zip(entries);
await writeFile(new URL('dcview-store-kit.zip',home),bundle);
console.log('Store kit v'+version+' · '+entries.length+' files, upload ZIP SHA-256 '+digest);
