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

## 연동 확인과 업데이트

[Chrome Web Store 워크플로](https://github.com/yechankun/dcinside-view/actions/workflows/webstore.yml)에서 `main`과 `check`를 선택하면 첫 게시 전에도 연동을 확인할 수 있습니다. GitHub CLI에서는 다음 명령을 사용하세요.

```sh
gh workflow run webstore.yml -R yechankun/dcinside-view --ref main -f mode=check
```

검사에는 읽기 전용 범위의 단기 토큰을 사용합니다. 빌드와 업로드를 건너뛰고 `fetchStatus`로 게시자와 항목 ID를 대조합니다. 나머지 모드는 최신 GitHub 릴리스가 main 이력에 있는지 확인하고 해당 태그에서 패키지를 빌드합니다. 스토어에서 첫 버전을 게시한 뒤에만 더 높은 버전으로 업데이트할 수 있습니다.

| 모드 | 결과 |
| --- | --- |
| build | 기본값입니다. 파일만 만들고 스토어에 연결하지 않습니다. |
| check | 기존 항목을 조회하고 결과를 로그에 남깁니다. 초안은 바뀌지 않습니다. |
| upload | 기존 항목의 미제출 초안을 새 ZIP으로 교체합니다. 검토를 시작하지 않습니다. |
| review | 새 ZIP을 올리고 심사를 요청합니다. 승인이 나도 직접 게시하기 전까지 공개를 보류합니다. |

동일한 버전을 두 모드로 반복 업로드하지 마세요. 이미 업로드한 초안은 대시보드에서 확인 후 심사를 요청하세요. 제출 중이거나 승인 대기, 정책 경고, 버전 충돌, 업로드 결과 불명 상태라면 직접 상태를 확인하세요. [업로드](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/media/upload) · [상태 조회](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/publishers.items/fetchStatus) · [심사 요청](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/publishers.items/publish)

**선택 사항**으로 저장소 수준의 Actions 변수 `CWS_AUTO_UPLOAD`를 `true`로 설정하면 main 푸시의 테스트와 GitHub 릴리스가 성공하고 해당 커밋에 새 태그가 생겼을 때 초안만 자동 교체합니다. 수동 편집한 초안이 있으면 덮어쓸 수 있으니 필요한 경우에만 켜세요. 비어 있거나 `false`이면 자동 전송은 꺼집니다. 스토어 심사 요청은 수동 review에서만 가능합니다.

## 서비스 계정과 GitHub 인증 설정

1. [Chrome 웹 스토어 서비스 계정 안내](https://developer.chrome.com/docs/webstore/service-accounts)에 따라 전용 Google Cloud 프로젝트에서 Chrome Web Store API를 켜고 서비스 계정을 만듭니다. 게시자 설정에 이 계정을 등록하면 해당 게시자의 모든 항목에 접근할 수 있습니다. 프로젝트 수준의 관리 역할과 비공개 키는 필요하지 않습니다.
2. [Google Cloud 워크로드 아이덴티티 제휴](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines)를 사용합니다. GitHub OIDC 공급업체에 저장소와 소유자의 숫자 ID, `refs/heads/main`, `chrome-web-store` 환경, 해당 저장소의 `.github/workflows/webstore.yml@refs/heads/main`, GitHub 호스팅 실행기와 두 실행 이벤트(`workflow_dispatch`, `workflow_run`) 조건을 모두 적용합니다. 서비스 계정에 대한 `roles/iam.workloadIdentityUser`는 그 풀의 `attribute.repository_id`가 해당 저장소 ID인 주 구성원에만 부여합니다.
3. GitHub 저장소의 Settings → Environments에서 `chrome-web-store` 환경에 `main` 브랜치만 허용하고 다음 네 환경 변수를 등록합니다. 워크플로는 매번 10분짜리 토큰을 요청합니다. Google 비밀번호, 갱신 토큰, 서비스 계정 키 파일은 GitHub에 저장하지 않습니다.

| 환경 변수 | 값 |
| --- | --- |
| CWS_PUBLISHER_ID | 스토어 게시자 설정의 ID |
| CWS_ITEM_ID | 스토어 초안의 32자리 확장 ID |
| CWS_WORKLOAD_IDENTITY_PROVIDER | `projects/프로젝트번호/locations/global/workloadIdentityPools/풀ID/providers/공급업체ID` |
| CWS_SERVICE_ACCOUNT | 게시자에 연결한 서비스 계정 이메일 |

연동을 해제하려면 스토어 게시자 설정에서 해당 서비스 계정 연결을 삭제하고 Google Cloud에서 전용 공급업체를 사용 중지하세요. GitHub 환경 변수 삭제만으로는 Google 쪽 권한이 회수되지 않습니다.
