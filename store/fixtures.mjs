// Invented text, local vector landscapes and synthetic audio. No real accounts or posts.
export const posts = [
  ['일반', '지금 다들 어디 가는 중이냐', '창가자리', 7],
  ['질문', '기차에서 일출 보려면 어느 쪽에 앉음?', 'ㅇㅇ', 12],
  ['후기', '첫차 타고 바다 보고 왔다', '파도', 23],
  ['정보', '혼자 가기 좋은 바닷가 산책로 5곳', '소금빵', 36],
  ['일반', '저기 파도 소리도 들려주라', 'ㅇㅇ', 4],
  ['후기', '해 지고 나서가 더 예쁘더라', '달맞이', 16],
  ['정보', '기차 창문에 안 비치게 찍는 팁', '창가자리', 8],
  ['후기', '내가 제일 좋아하는 동네 책방', '산책중', 3],
  ['질문', '여행 가면 사진 몇 장씩 찍음?', 'ㅇㅇ', 45],
  ['후기', '하루에 버스 두 번 오는 마을 가봄', '느린우체통', 14],
  ['정보', '이번 주말에 걷기 좋은 길 정리', '파도', 28],
  ['일반', '여기서 한 달만 살고 싶다', '낮잠', 6],
  ['일반', '사진 정리하다가 또 떠나고 싶어짐', '달맞이', 11],
  ['후기', '우리 동네에 이런 데가 있었네', '창가자리', 9],
  ['정보', '바다 보이는 작은 역 모음', '여행중', 57],
];
export const board = 'https://gall.dcinside.com/mgallery/board/';
export const listing = board + 'lists/?id=weekend';
export const number = i => 1028 - i;
const link = i => board + 'view/?id=weekend&no=' + number(i);
function random(seed) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

function sea(night) {
  const rnd = random(669);
  const colors = night ? ['#151a52','#6047b5','#ff8a91','#463784','#111331','#fff8c9','#413b92','#292961','#121339']
    : ['#698aef','#ffae95','#ffe59e','#5086b9','#144d89','#fffaae','#7779be','#3f599a','#122d58'];
  const [sky,mid,warm,water,deep,sun,hill,mount,land] = colors;
  const repeat = (n, f) => Array.from({length:n},(_,i)=>f(i)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="560" viewBox="0 0 1200 560">
    <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset=".67" stop-color="${mid}"/><stop offset="1" stop-color="${warm}"/></linearGradient>
    <linearGradient id="water" x2=".1" y2="1"><stop stop-color="${water}"/><stop offset="1" stop-color="${deep}"/></linearGradient>
    <radialGradient id="glow"><stop stop-color="${sun}" stop-opacity=".8"/><stop offset="1" stop-color="${warm}" stop-opacity="0"/></radialGradient>
    <linearGradient id="path" x2="0" y2="1"><stop stop-color="${warm}"/><stop offset="1" stop-color="${warm}" stop-opacity="0"/></linearGradient></defs>
    <path fill="url(#sky)" d="M0 0H1200V355H0z"/>
    ${night ? repeat(100,()=>`<circle cx="${rnd()*1200}" cy="${rnd()*230}" r="${rnd()*2}" fill="#fff" opacity="${.3+rnd()*.7}"/>`):''}
    <ellipse cx="734" cy="270" rx="385" ry="260" fill="url(#glow)"/>
    <circle cx="734" cy="${night?130:249}" r="${night?52:78}" fill="${sun}"/>
    ${repeat(15,()=>`<path d="M${rnd()*1200} ${rnd()*276+34}l${rnd()*240+50} -3 -42 4 -31 1 -12 2z" fill="#fff6ec" opacity=".42"/>`)}
    <path fill="${hill}" d="M0 172L98 161 165 201 234 198 303 248 355 263 380 260 446 279 496 282 550 310 635 331 0 345ZM865 341L976 288 1007 285 1076 243 1140 236 1200 212V342Z"/>
    <path fill="${mount}" d="M0 155L84 202 124 211 184 261 275 280 294 296 358 298 455 334H0ZM964 338L1099 305 1144 271 1200 263V338Z"/>
    <path fill="url(#water)" d="M0 333H1200V560H0z"/>
    <path fill="url(#path)" d="M695 333H770L923 560H540Z" opacity=".5"/>
    ${repeat(180,i=>{const t=rnd();return `<rect fill="${i%2?sun:sky}" x="${rnd()*1200}" y="${334+t*226}" width="${rnd()*80+8}" height="${t*2.4+.5}" opacity="${rnd()*.4}"/>`})}
    ${repeat(118,()=>{const t=rnd();return `<rect fill="${sun}" x="${705+(rnd()-.5)*(t*300+110)}" y="${334+t*235}" width="${rnd()*75+12}" height="${t*2+2}" opacity="${1-t*.8}"/>`})}
    <path fill="${land}" d="M0 248L34 280 100 299 116 297 160 324 228 332 243 345 296 353 257 360 0 379ZM1200 333L1114 339 1068 349 909 367 963 371 1200 374Z"/>
    <g transform="translate(1038 274)"><path d="M-17 74L-8 0H8L17 74Z" fill="#fff5e4"/><path fill="#fc615a" d="M-15 51L-12 29H12L15 51ZM-14 -1V-8H14V-1ZM-14 -28L0 -41L14 -28Z"/><path fill="${land}" d="M-10 -8V-28H10V-8ZM-19 0H19V4H-19Z"/><rect x="-6" y="-24" width="12" height="12" fill="${sun}"/></g>
    <g stroke="${land}" fill="none" stroke-width="4" stroke-linecap="round">${[[350,148,1.1],[402,103,.72],[465,135,.6],[501,98,.46]].map(([x,y,s])=>`<path transform="translate(${x} ${y}) scale(${s})" d="M-28 -13 Q-9 -13 0 0Q10 -14 33 -17"/>`).join('')}</g>
    <path d="M0 508L70 485 145 523 196 517 212 529 277 527 327 560H0Z" fill="${land}"/></svg>`;
}

const nav = '<header class="dcheader"><div class="dchead"><div class="area_links"></div></div></header><div class="gnb_bar"><nav class="gnb"><ul class="gnb_list">'+
  ['갤러리','마이너갤','미니갤','인물갤'].map(n=>'<li><a href="/">'+n+'</a></li>').join('')+'</ul></nav></div><div class="visit_bookmark"></div>';
const head = '<div class="page_head"><div class="fl"><h2><a href="'+listing+'">주말여행 갤러리</a></h2></div></div>';
function table() {
  return `<main id="container" class="listwrap"><section class="left_content">${head}
  <div class="gall_listwrap"><table class="gall_list"><thead><tr>${['번호','말머리','제목','글쓴이','작성일','조회','추천'].map(s=>'<th>'+s+'</th>').join('')}</tr></thead><tbody>
  ${posts.map(([cat,title,who,count],i)=>`<tr data-no="${number(i)}"><td class="gall_num">${number(i)}</td><td class="gall_subject">${cat}</td><td class="gall_tit"><a href="${link(i)}">${title}</a><a class="reply_numbox" href="${link(i)}&t=cv"><span class="reply_num">[${count}]</span></a></td><td class="gall_writer ub-writer"><span class="nickname in"><em>${who}</em></span></td><td class="gall_date">08:${57-i*3}</td><td class="gall_count">${33+count*15+i}</td><td class="gall_recommend">${Math.round(count*.72)}</td></tr>`).join('')}
  </tbody></table></div></section><section class="right_content"></section></main>`;
}
function article(i) {
  const [cat,title,who,count] = posts[i];
  const wave = i === 4;
  return `<main id="container"><section class="left_content">
    <div class="view_content_wrap"><div class="gallview_head"><h3 class="title"><span class="title_headtext">[${cat}] </span><span class="title_subject">${title}</span></h3>
    <div class="gall_writer"><span class="nickname"><em>${who}</em></span>　<span class="gall_date">08:${57-i*3}</span><span class="gall_comment" style="float:right">댓글 ${count}　추천 ${Math.round(count*.72)}</span></div></div>
    <div class="gallview_contents"><div class="writing_view_box"><div class="write_div">
    ${wave?'':`<img width="1200" src="data:image/svg+xml,${encodeURIComponent(sea(i===5))}" alt="바다와 등대">`}
    <p>${wave?'이어폰 끼고 기다리는 중 ㅋㅋ':i===5?'다들 일몰 보고 돌아가는데 딱 20분만 더 있어 봐.':'첫차에 나밖에 없길래 잘못 탔나 했는데'}</p>
    <p>${wave?'':'이거 보려고 일찍 일어난 보람이 있다.'}</p></div></div></div></div>
    <div class="comment_wrap"><h3>전체 댓글 ${count}개</h3><div class="cmt_write_box"><div class="cmt_txt_cont"><div class="cmt_write"><textarea placeholder="댓글을 입력하세요" id="memo_123" maxlength="400"></textarea></div>
    <div class="dccon_guidebox"><button class="btn_white small">디시콘</button></div><button class="repley_add">등록</button></div></div></div>
    </section></main>`;
}
export async function fixture(route) {
  const url = new URL(route.request().url());
  if (url.origin!=='https://gall.dcinside.com' || !url.pathname.includes('/board/')) return route.abort();
  const id = url.searchParams.get('no');
  const i = 1028 - Number(id);
  if (id && !posts[i]) return route.abort();
  return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><title>${id?posts[i][1]+' - ':''}주말여행 갤러리</title>
    <style>body,ul,li,h2,h3,p{margin:0;padding:0}a{color:inherit;text-decoration:none}ul{list-style:none}em{font-style:normal}table{border-collapse:collapse;width:100%}td{text-align:center}.gall_tit{text-align:left}img{display:block;margin-bottom:20px}.comment_wrap{padding-top:36px}.cmt_write_box{margin-top:16px}.cmt_write textarea{width:100%;height:94px;box-sizing:border-box}.dccon_guidebox{display:inline-block}.repley_add{float:right}.btn_white,.repley_add{padding:6px 13px}.gall_writer{line-height:24px}</style>
    <body><div class="dcwrap ${id?'view_wrap':'list_wrap'}" id="top">${nav}${id?article(i):table()}</div></body></html>`});
}

// Short synthetic surf envelope, used for local preview only.
export function audio() {
  const rate=44100, samples=rate*8, out=Buffer.alloc(samples*2+44);
  out.write('RIFF'); out.writeUInt32LE(out.length-8,4); out.write('WAVEfmt ',8);
  out.writeUInt32LE(16,16); out.writeUInt16LE(1,20); out.writeUInt16LE(1,22);
  out.writeUInt32LE(rate,24); out.writeUInt32LE(rate*2,28); out.writeUInt16LE(2,32);
  out.writeUInt16LE(16,34); out.write('data',36); out.writeUInt32LE(samples*2,40);
  const rnd=random(72);
  let last=0;
  for(let i=0;i<samples;i++) {
    const t=i/rate;
    last=.86*last+.14*(rnd()-.5);
    const envelope=.08+.72*Math.sin(1.1*t)**4+.21*Math.sin(3.1*t)**4;
    out.writeInt16LE(Math.round(55000*last*envelope),44+2*i);
  }
  return out;
}
