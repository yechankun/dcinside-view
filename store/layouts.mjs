import { readFile } from 'node:fs/promises';
import path from 'node:path';

const css = `
*{box-sizing:border-box}body{margin:0;overflow:hidden;font-family:"Noto Sans KR","Malgun Gothic",sans-serif;letter-spacing:-.045em}
main{isolation:isolate;width:100vw;height:100vh;overflow:hidden;position:relative;background:var(--bg,#2249dc);color:var(--ink,#fff)}
main:before{position:absolute;content:"";width:100%;height:100%;background:radial-gradient(circle,#fff 1.7px,transparent 2px) 0 0 / 16px 16px;opacity:.2;mask-image:radial-gradient(ellipse 450px 380px at 90% -15%,black,transparent),radial-gradient(ellipse 440px 400px at 0% 94%,black,transparent);z-index:-1}
.logo{display:flex;gap:11px;align-items:center;color:inherit;font-size:32px;line-height:1;letter-spacing:-2.1px;font-weight:900}
.logo svg{width:37px;height:37px}
.title{display:flex;align-items:center;justify-content:space-between;margin:0 60px 0 52px;height:122px}
h1,p,h2{margin:0}h1{font-size:53px;letter-spacing:-3px;font-weight:900;line-height:1.22}
b{color:var(--accent,#ffe64b);font-weight:inherit}
.shot{overflow:hidden;border-radius:17px;box-shadow:0 19px 46px #03145335,0 2px 3px #02175c18;position:absolute}
img{display:block;width:100%}
.full{left:48px;top:124px;width:1184px}
.stamp{position:absolute;display:block;transform:rotate(-9deg)}
.pointer{filter:drop-shadow(0 4px 0 #0b184428);position:absolute}
.pointer svg{width:60px;height:62px}
.voice{--bg:#142052;--accent:#ffe64b}
.voice .logo,.setup .logo{position:absolute;left:62px;top:61px}
.voice h1,.setup h1{position:absolute;left:58px;top:153px;font-size:73px;line-height:1.2;letter-spacing:-4.3px}
.voice p,.setup p{position:absolute;left:62px;top:356px;font-weight:500;font-size:24px;color:#d9e6ff;line-height:1.55;letter-spacing:-.9px}
.reply{top:474px;left:62px;width:657px;height:268px;background:white}
.reply img{width:1420.8px;position:absolute;top:-362px;left:-383px}
.wave{width:399px;top:32px;right:72px}
.setup{--bg:#e8efff;--ink:#10245e;--accent:#244edc}
.setup p{color:#3c517d}
.settings{width:439px;right:70px;top:57px}
.interest{width:620px;height:274px;left:63px;top:465px}
.interest img{position:absolute;left:0;top:-130px;width:1250px}
.filter{--bg:#ffdd50;--ink:#14204b;--accent:#244bdb}
.dark{--bg:#1d1e49;--accent:#c4bbff}
.dark .full{outline:1px solid #e1deff33}
.promo{display:flex;align-items:center;--bg:#244ade}
.promo section{position:absolute;left:94px;top:120px}
.promo h1{font-size:98px;margin-top:37px;letter-spacing:-6px;line-height:1.18}
.promo .logo{font-size:48px;letter-spacing:-3px;gap:15px}
.promo .logo svg{width:52px;height:52px}
.promo .art{position:absolute;width:653px;right:25px;top:3px}
.small section{left:31px;top:50px}
.small h1{font-size:37px;line-height:1.23;letter-spacing:-2px;margin-top:23px}
.small .logo{font-size:25px;letter-spacing:-1.5px;gap:7px}
.small .logo svg{width:27px;height:27px}
.small .art{width:235px;right:-6px;top:38px}
.small:before{background-size:10px 10px;opacity:.11;mask-image:radial-gradient(ellipse 270px 180px at 90% 3%,#000,transparent),radial-gradient(ellipse 180px 140px at 0 100%,#000,transparent)}
`;
const logo = `<div class="logo"><svg viewBox="0 0 40 40"><rect width="40" height="40" rx="9" fill="currentColor"/><path d="M7 12h7M7 28h7" stroke="var(--bg,#2249dc)" stroke-width="3.6" stroke-linecap="round" opacity=".55"/><path d="M7 20h7" stroke="var(--bg,#2249dc)" stroke-width="3.6" stroke-linecap="round"/><path d="M19 10Q19 8 21 8H29L34 13V30Q34 32 32 32H21Q19 32 19 30Z" fill="var(--bg,#2249dc)"/><path d="M29 8V13H34Z" fill="currentColor" opacity=".6"/></svg>디시뷰</div>`;
const pointer = (x,y) => `<div class="pointer" style="top:${y}px;left:${x}px"><svg viewBox="0 0 60 62"><path d="M6 5L52 29 32 33 44 53 34 58 21 37 8 52Z" stroke="white" stroke-width="11" stroke-linejoin="round" fill="#10245e"/><path d="M6 5L52 29 32 33 44 53 34 58 21 37 8 52Z" stroke="#10245e" stroke-width="4" stroke-linejoin="round" fill="#ffdf44"/></svg></div>`;
const star=(x,y,size,fill='#ffe559')=>`<svg class="stamp" style="top:${y}px;left:${x}px;width:${size}px" viewBox="0 0 56 56"><path fill="${fill}" d="M28 0C31 19 37 25 56 28Q33 30 28 56Q25 32 0 28Q23 24 28 0Z"/></svg>`;
const art=`<svg class="art" viewBox="0 0 650 550">
  <path d="M121 376C-91 424 23 218 335 160S770 161 502 295" fill="none" stroke="#769dff" stroke-width="6"/>
  <path fill="#ffe752" d="M92 24Q92 73 142 76Q98 79 91 129Q87 84 39 77Q86 70 92 24Z"/>
  <g transform="rotate(-9 296 272)" stroke="#101f60" stroke-width="10" stroke-linejoin="round">
  <rect x="120" y="127" width="395" height="290" rx="34" fill="#101f60"/>
  <rect x="111" y="112" width="395" height="290" rx="34" fill="white"/>
  <path d="M114 169H505M253 170V402"/>
  <g stroke="none"><circle cx="148" cy="141" r="9" fill="#ff6057"/><circle cx="177" cy="141" r="9" fill="#ffdf42"/><circle cx="206" cy="141" r="9" fill="#719bff"/>
  <rect x="132" y="260" width="101" height="49" rx="13" fill="#264cdd"/>
  <path stroke="#a9bded" stroke-width="17" stroke-linecap="round" d="M149 223H214M149 343H214"/><path d="M150 284H209" stroke="white" stroke-width="12" stroke-linecap="round"/>
  <rect x="280" y="195" width="197" height="118" rx="16" fill="#bddaff"/>
  <circle cx="423" cy="229" r="21" fill="#ffed64"/>
  <path fill="#6993f2" d="M280 274L330 226L420 310H296Q280 310 280 295Z"/>
  <path fill="#2852cc" d="M345 313L403 258 L477 301 Q477 313 461 313Z"/>
  <path d="M291 343H423M291 370H370" stroke="#91aff0" stroke-width="13" stroke-linecap="round"/>
  </g></g>
  <g transform="rotate(9 488 359)" stroke="#101f60" stroke-width="10" stroke-linejoin="round">
  <path d="M395 300H531A72 72 0 0 1 531 444H473L419 489L422 444H395A72 72 0 0 1 395 300Z" fill="#101f60"/>
  <path d="M392 289H528A72 72 0 0 1 528 433H468L414 477L417 433H392A72 72 0 0 1 392 289Z" fill="#ffdf3f"/>
  <path d="M375 351V371M405 334V388M435 317V405M465 341V381M495 326V396M525 346V376M555 355V367" fill="none" stroke-width="16" stroke-linecap="round"/></g>
  <path d="M196 324L285 379 246 383 267 427 240 439 221 395 191 421Z" fill="white" stroke="#101f60" stroke-width="9" stroke-linejoin="round"/>
  <path d="M554 160L579 131M566 187L601 180M539 137L547 99" stroke="#ffdf3f" stroke-width="12" stroke-linecap="round"/>
  <path d="M78 414Q77 450 43 457Q77 458 85 495Q86 461 121 454Q87 451 78 414Z" fill="white"/>
  <circle cx="46" cy="195" r="10" fill="#ff6068"/><circle cx="313" cy="478" r="12" fill="#89edff"/></svg>`;

export async function compose({context,samples,output}) {
  const page=await context.newPage();
  const crops={};
  for(const name of ['split','wave','reply','filter','settings','dark','interest']) {
    const data=await readFile(path.join(samples,name+'@2x.png'));
    crops[name]=(kind=name)=>'<div class="shot '+kind+'"><img src="data:image/png;base64,'+data.toString('base64')+'"></div>';
  }
  async function shoot(name,cls,body,width=1280,height=800) {
    await page.setViewportSize({width,height});
    await page.setContent('<!doctype html><html lang="ko"><meta charset="utf-8"><style>'+css+'</style><main class="'+cls+'">'+body+'</main></html>');
    await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()));});
    await page.screenshot({path:path.join(output,name+'.png'),scale:'css'});
  }
  const heading=text=>'<header class="title">'+logo+'<h1>'+text+'</h1></header>';
  await shoot('01-split','split',heading('목록은 그대로, <b>다음 글은 바로.</b>')+crops.split('full')+pointer(276,426)+star(264,43,28));
  await shoot('02-voice','voice',logo+'<h1>보플 달려고<br><b>폰 찾지 마세요.</b></h1><p>PC 댓글창에서 바로 녹음하고<br>미리 들어본 뒤 첨부하세요.</p>'+star(625,142,55)+star(676,121,24,'white')+crops.reply()+crops.wave()+pointer(297,693));
  await shoot('03-filter','filter',heading('여행 가기 전엔 <b>정보랑 후기만.</b>')+crops.filter('full')+'<div style="position:absolute;left:119px;top:255px;width:82px;height:48px;border:3px solid #244bdb;border-radius:11px"></div>'+star(264,43,28,'#244bdb'));
  await shoot('04-dark','dark',heading('해가 지면 <b>다크 모드로.</b>')+crops.dark('full')+star(257,52,36,'#c4bbff')+star(306,41,17,'white'));
  await shoot('05-settings','setup',logo+'<h1>바다는 보고,<br><b>스포는 거르고.</b></h1><p>관심 키워드와 숨길 키워드를 정해 보세요.</p>'+crops.interest()+crops.settings()+star(629,119,47,'#2451cc')+pointer(288,482));
  const promo='<section>'+logo+'<h1>글은 옆으로.<br><b>보플은 PC로.</b></h1></section>'+art;
  await shoot('promo-440x280','promo small',promo,440,280);
  await shoot('marquee-1400x560','promo',promo,1400,560);
}
