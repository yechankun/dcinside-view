import { summary } from '../tools/webstore.mjs';

export const project = 'https://github.com/yechankun/dcinside-view';
export const privacy = project + '/blob/main/PRIVACY.md';
export const screenshots = ['01-split','02-voice','03-filter','04-dark','05-settings'];
export const graphics = ['icon-128', ...screenshots, 'promo-440x280','marquee-1400x560'];

export const description = `글 하나 읽고 뒤로 갔더니 보던 데가 어디였더라?
디시뷰를 켜고 왼쪽에서 다음 글을 눌러 보세요. 페이지 전체를 새로고침하지 않고 오른쪽 본문과 댓글을 바로 바꿔 읽을 수 있습니다.

• 목록과 본문을 한 화면에
보던 목록을 남겨 두고 위아래 화살표로 글을 넘겨 보세요. 댓글 수를 누르면 댓글로 바로 이동합니다. 목록만 새로고침해도 읽던 글은 그대로입니다.

• PC에서 보이스리플
댓글이나 답글 옆의 ‘보이스리플’을 누르세요. 최대 60초까지 녹음하거나 음성 파일을 골라 미리 들어볼 수 있습니다. 첨부 후 원래 댓글창에서 ‘등록’을 눌러야 게시됩니다.

• 읽고 싶은 글만 가볍게
정보와 후기를 모아 보거나 관심 키워드가 담긴 글을 골라 보세요. 숨길 키워드, 다크 모드, 글자 크기와 배율도 원하는 대로 바꿀 수 있습니다.

처음 설치했다면
열어 둔 디시인사이드 탭을 한 번 새로고침하고 디시뷰 아이콘에서 ‘디시 화면 개선’을 켜세요. 분할 보기는 가로 900px보다 넓은 창에서 동작합니다. 화면 개선을 켜지 않아도 보이스리플을 쓸 수 있습니다.

개인정보 안내
개발자 서버로 개인정보를 따로 수집하지 않습니다. 설정과 책갈피는 현재 Chrome 프로필에, 목록 복원에 필요한 제목·주소·검색어와 위치는 탭 세션에 저장합니다. 마이크는 녹음할 때만 사용합니다. 음성을 첨부할 때 Google과 디시인사이드에서 앱 인증을 진행하고 기기 인증 정보를 로컬에 보관합니다. 첨부하는 순간 음성과 닉네임이 디시인사이드로 전송됩니다. Google에는 음성을 보내지 않습니다.

PC Chrome 126 이상에서 이용하는 비공식 확장 프로그램입니다. 디시인사이드와 제휴 관계가 없습니다. 녹음과 파일 변환은 브라우저와 운영체제의 오디오 지원에 따라 달라질 수 있습니다.`;

export const reviewer = `Unofficial Korean desktop enhancement for DCInside. No extension account or payment is needed. Use desktop Chrome 126+ with a window wider than 900 CSS px. Windows with AAC support is recommended.

1. Open https://gall.dcinside.com/mgallery/board/lists/?id=thesingularity and allow the listed DCInside site access. In the extension popup turn on 디시 화면 개선 (off by default). Reload a tab that was already open at install.
2. Click a normal public post with comments enabled, then another post in the left list. The article and comments change while the list remains. Try 정보·후기 (information/reviews) on the list and 다크 (dark) in the popup.
3. Click 보이스리플 by the comment box. Click 녹음 시작, allow microphone access, record briefly and click 녹음 마치기. Alternatively select a short, non-sensitive audio file under 20 MB with 음성 파일 선택. Listen locally. There is no automatic upload or comment submission.
4. Stop here to avoid sending audio. Only 댓글에 음성 첨부 (attach) requests the six optional authentication/upload origins. Cancel the permission prompt to retain the recording without sending it. If granted, attaching uploads audio and nickname to DCInside immediately, before comment submission. Do not post a test comment. Registration requires a separate action on the original site.
5. The six optional hosts support DCInside mobile-app authentication and audio upload. Only extension-initiated requests to those hosts have compatibility headers adjusted. Google registration endpoints receive no audio. The extension stores device credentials locally. There is no developer analytics endpoint, remotely hosted executable code or custom updater in this package.`;

export const sections = [
  ['스토어 등록정보',[
    ['확장 프로그램 이름','디시뷰'],
    ['요약 · 매니페스트에서 자동 반영',summary],
    ['상세 설명',description],
    ['홈페이지',project+'#readme'],
    ['지원 URL',project+'/issues'],
  ]],
  ['개인정보 보호',[
    ['단일 목적','PC에서 디시인사이드 게시글과 댓글을 한 화면에서 읽고 음성 댓글로 참여할 수 있도록 갤러리 탐색과 댓글 작성을 돕습니다.'],
    ['storage','화면 설정, 키워드와 책갈피를 현재 브라우저에 저장합니다. 탭 세션에서는 마지막 목록, 검색·스크롤 위치와 녹음 창이 연결된 댓글창을 기억합니다. 음성 첨부에 필요한 기기 인증 정보는 신뢰된 확장 프로그램 화면과 서비스 워커만 접근할 수 있는 로컬 저장소에 보관합니다.'],
    ['declarativeNetRequestWithHostAccess','PC에서 보이스리플을 첨부할 때 앱 인증과 음성 업로드에 필요한 호환성 헤더를 설정합니다. 확장 프로그램 자체가 시작한 지정 도메인 요청에만 User-Agent를 설정하고 디시인사이드 인증·업로드 요청에는 Referer도 설정합니다. 사용자의 일반 웹 요청은 변경하지 않습니다.'],
    ['호스트 권한 · 필수 및 선택','디시인사이드 메인, 갤러리, 통합검색과 여섯 카테고리에서 목록과 본문을 함께 열고, 이벤트·디시몰·디시콘에서도 테마를 적용합니다. 갤러리 댓글창에 녹음 버튼을 표시합니다. 음성 첨부를 누를 때만 추가 권한을 요청합니다. json2.dcinside.com과 msign.dcinside.com은 앱 인증, upload.dcinside.com은 음성 업로드, android.clients.google.com, android.apis.google.com과 firebaseinstallations.googleapis.com은 앱 인증에 필요한 기기·설치 등록에 사용합니다. Google에 음성을 전송하지 않습니다.'],
    ['원격 코드 · 아니요','실행 코드는 전부 ZIP 안에 포함됩니다. 목록과 글, 댓글은 디시인사이드에서 불러오며 스토어판의 확장 프로그램 업데이트는 Chrome이 관리합니다.'],
    ['개인정보처리방침 URL',privacy],
  ]],
  ['테스트 안내',[
    ['심사자용 테스트 절차 · 영어',reviewer],
    ['심사자용 테스트 절차 · 한국어',`Chrome 126 이상에서 창 너비를 900px보다 넓게 설정합니다. 확장 전용 계정이나 결제는 필요 없습니다.
1. https://gall.dcinside.com/mgallery/board/lists/?id=thesingularity 에서 디시뷰 아이콘을 누르고 ‘디시 화면 개선’을 켭니다. 설치 전에 연 탭은 한 번 새로고침합니다.
2. 일반 글을 열고 왼쪽에서 다음 글을 골라 오른쪽 본문과 댓글이 바뀌는지 봅니다. 목록에서 ‘정보·후기’, 팝업에서 ‘다크’를 눌러 봅니다.
3. 댓글을 쓸 수 있는 글에서 ‘보이스리플’을 누릅니다. 마이크를 허용해 짧게 녹음하거나 20MB 이하, 60초 이내의 샘플을 선택하고 미리 듣습니다. Windows의 AAC 지원 환경을 권장합니다.
4. 전송 없이 확인하려면 여기서 닫습니다. 첫 첨부 시 사이트 권한을 거절해도 녹음이 남습니다. 허용한 뒤 첨부하면 디시인사이드에 음성과 닉네임이 전송됩니다. 실제 댓글을 게시할 필요는 없습니다.`],
  ]],
];

export const disclosures = [
  ['개인 식별 정보','댓글 닉네임 및 앱 인증에 쓰이는 설치 식별자'],
  ['인증 정보','사용자 계정 비밀번호와 별도로 발급되는 앱·기기 인증 토큰'],
  ['개인 커뮤니케이션','사용자가 직접 선택한 음성 댓글, 첨부할 댓글 입력칸의 내용'],
  ['웹 기록','디시인사이드에서 읽던 글의 주소와 제목, 책갈피와 저장 시각'],
  ['사용자 활동','목록 위치, 검색과 필터 상태의 탭 내 복원'],
  ['웹사이트 콘텐츠','목록, 글, 댓글, 링크, 썸네일과 음성 자료'],
];

export const releaseNote = '한국어 · 소셜 미디어 및 네트워킹 · 무료 · 공개 · 대한민국 우선';
export const optionalVideo = [
  ['영상 제목','몇 년도 거요? | 디시뷰로 PC에서 글 읽고 보플 달기'],
  ['영상 설명','세 번의 내년, 딱 하나의 질문.\n\n디시인사이드 PC에서 목록은 그대로 두고 다음 글을 바로 읽어 보세요. 댓글창에서 보이스리플도 녹음할 수 있습니다.\n\n디시뷰 · Chrome 웹 스토어 출시\nhttps://chromewebstore.google.com/detail/lfobehlnbmcifmnmllhnkcmgaobgkcem\n\n비공식 확장 프로그램 디시뷰의 팬 제작 광고입니다. 캐릭터 대사에는 합성 음성을 사용했습니다.'],
];
