# 디시뷰 Chrome 웹 스토어 배포

처음에는 [개발자 대시보드](https://chrome.google.com/webstore/devconsole)에서 직접 새 항목을 만듭니다. [Google의 API v2](https://developer.chrome.com/docs/webstore/using-api)는 이미 만든 항목의 업데이트를 지원합니다. 이 프로젝트의 자동화는 최초 등록 및 자동 공개를 수행하지 않습니다.

## 처음 제출할 때

1. [Test and release](https://github.com/yechankun/dcinside-view/actions/workflows/release.yml)의 해당 릴리스에서 `chrome-store-버전` 아티팩트를 받아 풀고 **index.html**을 엽니다. 로컬에서는 `artifacts/webstore/kit/index.html`입니다. 안내는 인터넷 연결 없이 열리며 복사 버튼은 선택한 항목만 클립보드에 넣습니다.
2. **01-upload/dcview-store.zip**만 대시보드에 올립니다. 이 파일에는 스토어 전용 매니페스트와 실행 파일, 아이콘, 라이선스가 들어 있습니다. GitHub 수동 설치판, 전체 자료 묶음, 소스 아카이브는 이 칸에 사용하지 않습니다.
3. **02-images**의 128px 아이콘과 01~05 순서의 실제 화면 예시, 작은 홍보 타일과 대형 타일을 사용합니다. 캡처에는 로컬 예시 글과 직접 그린 풍경이 들어 있습니다. [등록정보 규격](https://developer.chrome.com/docs/webstore/cws-dashboard-listing)을 참고하세요.
4. **03-text**에 등록 문구와 영어·한국어 심사 절차를 넣었습니다. 개인정보처리방침에는 [공개 원문](https://github.com/yechankun/dcinside-view/blob/main/PRIVACY.md) 주소를 사용합니다. 개인정보 보호 답변과 실제 운영 방식을 대조한 뒤 게시자가 직접 확인합니다. [데이터 공개 안내](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) · [최소 권한과 데이터 처리](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)
5. 스토어판은 첫 음성 첨부 시에만 인증과 업로드용 사이트 6곳에 접근을 요청합니다. 앱 호환 인증은 비공식 방식입니다. [디시인사이드 이용약관](https://nstatic.dcinside.com/dc/w/policy/policy_index.html)과 해당 서비스의 이용 조건을 확인하고 필요한 경우 권리자나 운영자의 허락을 받으세요. 외부 서비스가 이 경로를 승인했다는 보장은 없습니다.
6. **04-optional-video**에는 기존 27초 광고와 한국어 SRT가 들어 있습니다. 그림·음성의 홍보 사용 권한을 확인하기 전에는 [스토어의 지식재산 정책](https://developer.chrome.com/docs/webstore/program-policies/impersonation-and-intellectual-property)을 고려해 동영상 URL을 비워 두는 편을 권합니다.
7. 추천 초깃값은 한국어, 무료, 공개, 대한민국입니다. [심사 후 공개 보류](https://developer.chrome.com/docs/webstore/publish)를 원하면 심사 요청 화면에서 자동 게시 체크를 해제하세요. 기존 압축해제 설치본과 스토어판은 ID와 로컬 데이터가 분리됩니다. 둘을 동시에 켜지 말고 이전 설정과 책갈피가 필요하면 기존 설치본을 삭제하기 전에 따로 기록하세요.

## 빌드와 검증

저장소의 배포 태그를 체크아웃한 환경에서 Node.js 24와 npm을 사용합니다. 버전은 태그 또는 환경 변수 `DC_RELEASE_VERSION`으로 정합니다. 태그가 없는 개발 커밋에서 버전을 지정하지 않으면 package.json의 개발 기준 버전을 사용하므로 임의로 제출하지 마세요. GitHub 릴리스의 태그별 소스와 라이선스 링크가 스토어판에 포함됩니다.

```powershell
npm ci
npm test
npm run store:kit
node node_modules/playwright-core/cli.js install chromium --no-shell
$env:DC_VIEW_BROWSER = 'chromium'
npm run test:browser
npm run test:store:browser
```

- `npm run package:store`는 스토어판과 SHA-256을 생성합니다. `npm run store:kit`는 ZIP, 권한, 개인정보 링크, 암호화, 이미지 규격, 모의 API 응답을 검증하고 로컬 안내 페이지와 `artifacts/webstore/dcview-store-kit.zip`을 만듭니다.
- `npm run store:images`는 스토어판 빌드 후 Windows, Noto Sans KR 환경에서 캡처와 홍보 이미지를 재생성합니다. 글과 음성을 외부로 전송하지 않습니다. 재생성 후 화면을 확인하고 `npm run store:kit`로 다시 묶습니다.
- 스토어판은 GitHub 업데이트 로직, 폴더 접근, 알람과 GitHub 호스트 권한을 제외합니다. Chrome이 버전 갱신을 담당합니다. 기존 GitHub 수동 설치판은 자체 업데이트 경로와 설정 형식을 유지합니다.

## 두 번째 버전부터 자동화 연결

1. 첫 항목이 게시되면 개발자 대시보드에서 게시자 ID와 항목 ID를 확인합니다. Chrome 웹 스토어 API를 Google Cloud에서 활성화하고 [OAuth 등록 절차](https://developer.chrome.com/docs/webstore/using-api)에 따라 권한이 있는 계정으로 `https://www.googleapis.com/auth/chromewebstore` 범위의 갱신 토큰을 발급합니다. OAuth 동의 화면이 테스트 상태이면 토큰 수명이 제한될 수 있습니다.
2. GitHub 저장소의 Settings → Environments 에 `chrome-web-store` 환경을 만들고 main 배포만 허용합니다. 공개 저장소에서는 승인자를 지정할 수 있습니다. 아래 값은 해당 환경의 Variables와 Secrets로 분리합니다. 민감한 값을 채팅이나 코드에 넣지 마세요.

| 구분 | 이름 | 값 |
| --- | --- | --- |
| Variable | CWS_PUBLISHER_ID | 게시자 설정의 ID |
| Variable | CWS_ITEM_ID | 기존 항목의 소문자 32자리 확장 ID |
| Secret | CWS_CLIENT_ID | Google OAuth 클라이언트 ID |
| Secret | CWS_CLIENT_SECRET | Google OAuth 클라이언트 보안 비밀번호 |
| Secret | CWS_REFRESH_TOKEN | 스토어 갱신 토큰 |

3. [Chrome Web Store 워크플로](https://github.com/yechankun/dcinside-view/actions/workflows/webstore.yml)의 Run workflow에서 main을 고릅니다. 최신 GitHub 릴리스 태그가 main의 이력에 있는지 검증하고 그 버전을 빌드합니다.

| 모드 | 결과 |
| --- | --- |
| build | 기본값입니다. 파일만 만들고 스토어에 연결하지 않습니다. |
| upload | 기존 항목의 미제출 초안을 새 ZIP으로 교체합니다. 검토를 시작하지 않습니다. |
| review | 새 ZIP을 올리고 심사를 요청합니다. 승인이 나도 직접 게시하기 전까지 공개를 보류합니다. |

동일한 버전을 두 모드로 반복 업로드하지 마세요. 이미 업로드한 초안은 대시보드에서 확인 후 심사를 요청하세요. 제출 중이거나 승인 대기, 정책 경고, 버전 충돌, 업로드 결과 불명 상태라면 직접 상태를 확인하세요. [업로드](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/media/upload) · [상태 조회](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/publishers.items/fetchStatus) · [심사 요청](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/publishers.items/publish)

**선택 사항**으로 저장소 수준의 Actions 변수 `CWS_AUTO_UPLOAD`를 `true`로 설정하면 main 푸시의 테스트와 GitHub 릴리스가 성공하고 해당 커밋에 새 태그가 생겼을 때 초안만 자동 교체합니다. 수동 편집한 초안이 있으면 덮어쓸 수 있으니 필요한 경우에만 켜세요. 비어 있거나 `false`이면 자동 전송은 꺼집니다. 스토어 심사 요청은 수동 review에서만 가능합니다.
