import test from 'node:test';
import assert from 'node:assert/strict';
import { listContext, postAddress } from '../src/reader-nav.js';
import {
  defaults, editSaved, gallerySearch, highlights, infoLabel, keywords, matches,
  MAX_SAVED, ordered, postURL, preferences, rulesFor,
} from '../src/reading.js';

test('현재 탭과 말머리를 한 번만 표시하고 다른 갤러리에 목록 조건을 넘기지 않는다', () => {
  const list = 'https://gall.dcinside.com/mgallery/board/lists/?id=sample';
  const post = 'https://gall.dcinside.com/mgallery/board/view/?id=sample&no=123';
  const options = {
    querySelector: () => null,
    querySelectorAll: () => [{ textContent:'정보', getAttribute:() => 'listSearchHead(10);' }],
  };
  assert.equal(listContext(list, 'all', null).title, '전체글');
  assert.equal(listContext(list + '&exception_mode=recommend', 'all', null).title, '개념글');
  assert.equal(listContext(list + '&search_head=10', 'all', options).title, '정보');
  assert.equal(listContext(list, 'interest', null).title, '관심글');
  const filters = '&exception_mode=recommend&search_head=10&page=3';
  const source = { list:list + filters + '&s_keyword=test' };
  assert.equal(postAddress(source, post), post + filters);
  const other = post.replace('sample', 'other');
  assert.equal(postAddress(source, other), other);
});

test('화면 개선은 설치 시 꺼져 있고 잘못된 설정·인증 정보는 제외한다', () => {
  assert.equal(defaults.enabled, false);
  assert.deepEqual(preferences({ theme: 'pink', enabled: 1, interest: 7, size: 'x', voiceDevice: 'token' }), defaults);
  assert.deepEqual(preferences(null), defaults);
  assert.equal(preferences({ exclude: 'abc'.repeat(200) }).exclude.length, 300);
});

test('목록 분류는 말머리와 제목을 읽고 질문과 요청은 제외한다', () => {
  assert.equal(infoLabel('🍯꿀팁', '처음 오셨다면'), '꿀팁');
  assert.equal(infoLabel('일반', '[정보] 새 글'), '정보');
  assert.equal(infoLabel('일반', '한 달 사용기'), '사용기');
  assert.equal(infoLabel('질문', '가이드 요청'), '');
  assert.equal(infoLabel('일반', '후기 없나'), '');
  assert.equal(infoLabel('', '신상 후기?'), '');
});

test('관심·숨김은 제목만, 페이지 내 검색은 여러 단어와 검색 요약도 지원한다', () => {
  assert.deepEqual(keywords(' 키 보 드，Key, KEY, ,'), ['키보드', 'key']);
  const classify = rulesFor({ interest: 'KEY,팁', exclude: '스포,후기' });
  const item = classify({ title: 'Ｋｅｙ 하나', subject: '팁', snippet: '후기 자세히' });
  assert.equal(item.interest, true);
  assert.equal(item.excluded, false);
  assert.equal(matches(item, 'interest', '후기  KEY'), true);
  assert.equal(matches(item, 'all', '후기 없는단어'), false);
  assert.equal(classify({ title: '후기', subject: '팁' }).interest, false);
  assert.equal(classify({ title: '스 포', subject: '일반' }).excluded, true);
});

test('정렬은 동점 순서를 유지하며 관심·정보·추천 순 후보에서 공지·숨김은 뺀다', () => {
  const posts = [
    { title: '첫글', votes: 3, replies: 0 },
    { title: '관심', votes: 0, interest: true, replies: 0 },
    { title: '정리', votes: 0, info: '정리', replies: 2 },
    { title: '둘째', votes: 3, replies: 8 },
    { title: '공지', votes: 400, notice: true },
    { title: '숨김', votes: 800, excluded: true },
  ];
  assert.deepEqual(ordered(posts, 'votes').map(p => p.title), ['숨김', '공지', '첫글', '둘째', '관심', '정리']);
  assert.deepEqual(highlights(posts).map(p => p.title), ['정리', '관심', '둘째']);
  assert.equal(ordered(posts, 'default')[0].title, '첫글');
});

test('갤러리 전체 검색은 게시물 종류와 ID를 유지하고 나머지 URL 값은 버린다', () => {
  for (const prefix of ['', 'mgallery/', 'mini/', 'person/']) {
    const base = 'https://gall.dcinside.com/' + prefix + 'board/';
    const url = new URL(gallerySearch(base + 'view/?id=abcd&no=123&page=4#reply', '한 글&x=2'));
    assert.equal(url.pathname, '/' + prefix + 'board/lists/');
    assert.deepEqual(Object.fromEntries(url.searchParams), { id: 'abcd', s_type: 'search_subject_memo', s_keyword: '한 글&x=2' });
    assert.equal(url.hash, '');
  }
  assert.equal(gallerySearch('https://search.dcinside.com/post/q/key', 'test'), null);
});

test('책갈피는 디시 PC 게시물 주소만 저장하고 중복과 최대 개수를 처리한다', () => {
  const url = 'https://gall.dcinside.com/mini/board/view/?id=test&no=123';
  assert.equal(postURL('javascript:alert(1)'), null);
  assert.equal(postURL(url.replace('gall.', 'not-gall.')), null);
  assert.equal(postURL(url.replace('view/', 'view') + '&page=1#reply'), url);
  const list = editSaved([], { save: true, url: url + '&page=2', title: '  글  제목 ', token: 'discard' });
  assert.deepEqual(Object.keys(list[0]).sort(), ['date', 'title', 'url']);
  assert.equal(list[0].title, '글 제목');
  assert.equal(editSaved(list, { save: true, url, title: '글 제목' }).length, 1);
  assert.deepEqual(editSaved(list, { save: false, url }), []);
  assert.throws(() => editSaved(Array(MAX_SAVED).fill(list[0]), { save: true, url: url + '4', title: 'a' }));
  assert.throws(() => editSaved([], { save: true, url: 'https://example.com', title: 'x' }));
});
