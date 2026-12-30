# 팔아남 — 중고거래 실마진 계산기 · 멀티 검색

중고거래 판매자가 **실제로 남는 돈(실마진)**을 바로 계산하고, 중고 3사 검색을 한 번에 여는 무료 정적 웹앱입니다.

**라이브 주소:** https://kimjk0926-collab.github.io/palanam/
**택배비 최저가 비교 계산기:** https://kimjk0926-collab.github.io/palanam/shipping/
**해외직구 관부가세·총액 계산기:** https://kimjk0926-collab.github.io/palanam/customs/

## 기능

| 기능 | 내용 |
|---|---|
| 실마진 계산기 | 판매가·매입가 + 플랫폼 수수료율·정액 수수료 + 받는 배송비·택배비·포장비·기타 비용 → **순이익·마진율·투자수익률·손익분기 판매가·목표 이익 판매가** 자동 계산 |
| 플랫폼 프리셋 | 당근마켓 0% / 번개장터 6%(일반상점) / 중고나라 2.5%(2만 원 이하 면제) / 직접 입력 — 모두 화면에서 수정 가능 |
| 중고 3사 멀티 검색 | 키워드 하나로 당근마켓·번개장터·중고나라 검색 링크 3개 생성, 개별/일괄 복사, 새 창 열기 |
| 시세 메모 | 본 가격을 기록하면 최저·중간값·평균·최고 자동 계산, 한 번에 판매가로 넣기 |
| 최근 계산 | 최대 20건 저장(localStorage), 불러오기·삭제 |
| 택배비 최저가 비교 | GS25 반값택배·CU 알뜰택배·GS25/CU 편의점 일반택배·우체국택배·CJ대한통운 방문택배 요금 비교, 최저가·추천 배지 |
| 해외직구 관부가세·총액 계산기 | 상품가(USD·JPY·CNY·EUR·KRW)+현지배송비+국제배송비+환율(수정 가능) → 목록통관(미국 $200·그 외 $150)/일반통관($150) 면세 한도 자동 판별, 예상 관세·부가세(10%)·최종 총액(KRW)·면세까지 남은/초과 금액, 인기 품목 원클릭 프리셋 |
| 저장 | 서버 없음. 입력값·메모·기록·테마 설정 전부 브라우저 localStorage에만 저장 |
| 포장용품 추천 | 택배 포장에 자주 쓰는 3종(뽁뽁이·소형박스·테이프) 쿠팡파트너스 제휴 링크 |
| 이미지 배너 | 상단(포장용품 3종)·중간(데스크 키보드 3종) 이미지 배너 6종, 접속·새로고침마다 랜덤 로테이션(`ad-rotate.js`) + ‘다른 추천 보기’ 즉시 교체 |
| 다이나믹 배너 | 하단 전용 슬롯에 쿠팡 파트너스 공식 다이나믹 배너(carousel 680×140, id=1074569 · `AF1566073`) — `coupang-dynamic.js`가 공식 엔진 `ads-partners.coupang.com/g.js`로 렌더링, 모바일 폭에 반응형 |
| 디자인 | 스티키 탭 내비(실마진·택배비·관부가세), 라이트/다크 토글(`theme.js`), 강조 숫자 카드·구성 비율 바·한 줄 요약 복사, 모바일 360px 대응, 외부 폰트/CDN 없음 |

수수료 기본값은 공개 안내를 참고한 값이며 화면에서 직접 고칠 수 있습니다. 정산 전에는 실제 플랫폼 화면의 수수료를 확인하세요.

## 파일 구성

```
index.html          # 계산기·검색·시세 메모·안내 (단일 페이지)
styles.css          # 공통 디자인 시스템 (스티키 탭·테마 토큰·강조 카드·구성 비율 바·반응형)
theme.js            # 라이트/다크 테마 토글 (localStorage `palnam.theme`, html[data-theme])
core.js             # 순수 계산/링크/포맷 로직 (DOM 의존 없음, UMD)
app.js              # DOM 연결 (계산 로직은 core.js에 위임)
shipping/           # 택배비 최저가 비교 계산기 (index.html, core.js, app.js, shipping.css)
customs/            # 해외직구 관부가세·총액 계산기 (index.html, core.js, app.js, customs.css)
privacy.html        # 개인정보처리방침 (localStorage만 사용 고지)
favicon.svg
site.webmanifest    # PWA 매니페스트
ad-rotate.js        # 이미지 배너 랜덤 로테이션(Fisher-Yates, crypto 난수·localStorage)
coupang-dynamic.js  # 쿠팡 파트너스 공식 다이나믹 배너 로더(1074569 · AF1566073 · carousel 680×140)
assets/banners/     # 배너 이미지 6종 (800×400 PNG + 경량 WebP)
```

## 개인정보

- 회원가입·로그인 없음, 서버 없음.
- 입력값·최근 계산·시세 메모는 브라우저 localStorage에만 저장되며, 화면의 ‘모두 지우기’ 또는 브라우저 사이트 데이터 삭제로 언제든 지울 수 있습니다.
- 자세한 내용은 [개인정보처리방침](privacy.html)을 참고하세요.

## 광고·제휴

- 이 페이지는 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.
- ‘택배 보낼 때 많이 쓰는 포장용품’ 링크 3종과 상단·중간 이미지 배너 6종(포장용품 3 + 데스크 키보드 3)은 쿠팡파트너스 제휴 링크이며 새 창(`rel="sponsored noopener noreferrer"`)으로 열립니다.
- 이미지 배너는 `assets/banners/` 6종(800×400 PNG + 경량 WebP)이며, `ad-rotate.js`가 접속·새로고침마다 Fisher-Yates 셔플(`crypto.getRandomValues`, 폴백 `Math.random`)로 순서를 바꾸고 `localStorage`로 직전 접속의 첫 배너를 피합니다. 각 슬롯의 ‘다른 추천 보기’ 버튼으로 즉시 새 배너로 바뀝니다.
- 공식 쿠팡 다이나믹 배너: 하단 `.ad-dyn[data-coupang-dynamic]` 슬롯에서 공식 엔진 `https://ads-partners.coupang.com/g.js`의 `PartnersCoupang.G`(id `1074569` · template `carousel` · trackingCode `AF1566073` · height `140` · tsource `''`)를 `coupang-dynamic.js`가 컨테이너 폭(300~680)에 맞춰 렌더링합니다. 광고가 없으면 슬롯은 hidden으로 돌아갑니다. 상단 `aside[data-ad-slot="top"]`·중간 `aside[data-ad-slot="mid"]`는 이미지 배너 6종 슬롯입니다.
- 디스플레이 광고(Google AdSense)는 아직 없습니다.

## 기술

- 정적 HTML/CSS/JS, 빌드 과정과 외부 의존성 없음
- GitHub Pages로 무료 배포 (`main` 브랜치 루트)
