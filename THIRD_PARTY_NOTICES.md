# 오픈소스 안내

이 확장프로그램은 GPL-3.0-only로 제공됩니다. 원본 소스는 배포 ZIP의 `source/`와 프로젝트의 `src/`, `static/`, `tools/` 폴더에 있습니다. `npm ci` 후 `npm run build`로 재현할 수 있습니다.

- **@green-1052/dcinside.js 2.0.2** — GPL-3.0-only. 디시인사이드 앱 인증에 사용합니다. [프로젝트와 원본 소스](https://github.com/green1052/dcinside.js), [고정 버전 패키지](https://registry.npmjs.org/@green-1052/dcinside.js/-/dcinside.js-2.0.2.tgz). 작성자: green1052 및 기여자. 배포 ZIP의 `source/third_party/dcinside.js/`에 패키지 소스를 포함합니다.
- **mp4-muxer 5.2.2** — MIT. 브라우저의 네이티브 AAC 인코더 출력을 M4A 컨테이너로 저장합니다. 작성자: Vanilagy 및 기여자. [원본 소스](https://github.com/Vanilagy/mp4-muxer), [고정 버전 패키지](https://registry.npmjs.org/mp4-muxer/-/mp4-muxer-5.2.2.tgz). 배포 ZIP의 `source/third_party/mp4-muxer/`에 라이브러리와 라이선스를 포함합니다.

포함된 두 라이브러리는 수정하지 않았습니다. Chrome에서 사용하는 네트워크 범위와 헤더는 확장프로그램 자체 코드에서 제한합니다. 빌드 도구 esbuild(MIT)와 검증 도구 Playwright(Apache-2.0)는 런타임에 포함되지 않습니다.
