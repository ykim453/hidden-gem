# 숨은 보석

주민 추천에서 가게를 발견하고, 접근성 사진과 방문 정보를 확인하는 모바일 웹입니다. 메뉴는 **발견·지도·내 활동**입니다. 발견에서 가게 소개와 주민 추천을 읽고, 지도에서 등록된 가게의 위치와 상세 정보를 살펴봅니다. 내 활동에는 **저장한 가게·가본 가게·내 추천글·내 제보·사진 제보·내 쿠폰**이 있습니다. 현장 기록 작성은 내 활동에 모으고, 가게 상세에서는 사진과 현장 확인일을 읽거나 선택한 가게의 작성 화면으로 이동합니다. 기본 주소와 조별 공유 주소는 같은 피드로 열립니다.

## 실제 가게와 공개 정보

기본 목록은 사용자가 지정한 실제 가게 **전야제·진수선실·한뼘서점·커피퐁당** 네 곳입니다. `worker/shops.json`에 네이버 장소 ID, 공개 주소, 확인한 운영정보와 출처 URL, 확인일(2026-11-30)을 함께 둡니다. 메뉴는 공개된 일부만 옮겼으며, 확인되지 않은 시간·전화·가격·접근성은 임의로 채우지 않습니다. 실제 제휴가 수락되기 전에는 쿠폰을 만들지 않습니다.

초기 소개의 `catalog_post`는 **공개 가게 소개**이며 방문 후기나 주민 추천 수에 포함하지 않습니다. 발견 목록은 `/api/gems.cards`를 사용해 **가게당 카드 한 개**만 표시합니다. 같은 가게에 추천을 추가하면 최신 추천 문장과 전체 추천 수를 카드에 반영하고, `/api/gems.posts`의 모든 원문은 가게 상세와 내 활동에 보존합니다. 저장·방문 반응은 가게별 고유 계정 수로 집계하며 예전 추천글 반응도 포함합니다. 외부 리뷰는 복제하지 않습니다. 기존 예시 가게의 추천·관심·점주 승인·쿠폰을 실제 가게에 연결하지 않으며 기존 DB 기록도 삭제하지 않습니다.

## 구매 확인과 재방문 쿠폰

전야제에서 구매 확인을 시연하면 커피퐁당 방문 쿠폰을 받습니다. 커피퐁당에서 구매·쿠폰 사용을 확인하면 처음 손님에게 전야제 재방문 쿠폰을 한 장 지급합니다. 재방문 쿠폰 사용 시 흐름이 끝나며 추가 보상은 없습니다. 가게별 포인트 적립은 재방문 연결 집계로 교체했습니다.

시연 소개 연결은 전야제 → 커피퐁당 → 진수선실 → 한뼘서점 → 전야제입니다. 다른 지역의 가게를 포함하는 기능 시연이며 실제 할인 계약이나 결제 인증이 아닙니다. 실제 운영은 가까운 가게끼리 제휴하고 승인된 점주가 구매를 확인해야 합니다. 각 가게가 자기 쿠폰 할인만 부담하는 구상으로 현금 송금·가게 간 정산은 없습니다. 기존 실제 제휴 G-쿠폰과 D-/R-시연 쿠폰은 분리합니다.

| 사용 가게 업종 | 시연 할인액 | 최소 구매액 |
|---|---:|---:|
| 음식점 | 2,000원 | 20,000원 |
| 카페 | 1,000원 | 5,000원 |
| 옷수선 | 2,000원 | 10,000원 |
| 책방 | 1,500원 | 15,000원 |

- 내 활동 → 내 쿠폰에서 소개 가게의 구매 금액과 구매 확인 시연을 입력한 뒤 방문 쿠폰을 발급합니다. 같은 손님·방·소개 가게·사용처 조합은 한 장이며 반복 발급으로 기한이 연장되지 않습니다.
- 방문·재방문 쿠폰 모두 발급 후 14일입니다. 서버가 사용처·최소 금액·유효기간·미사용 상태를 검사합니다. 금액·보상 조건은 서버 규칙을 사용합니다.
- D-방문 쿠폰 사용과 R-재방문 쿠폰 발급을 원자적 배치로 처리합니다. 원래 손님의 계정으로만 지급하고, parent_coupon_id 고유 제약으로 중복 지급을 차단합니다. 확인 담당자의 쿠폰함으로 보내지 않습니다.
- R-쿠폰은 원래 가게에서 한 번 사용하며 또 다른 쿠폰을 만들지 않습니다. 가게별 재방문 쿠폰 지급 장수와 재방문 사용 건수를 따로 집계합니다.
- 0005_return_coupons.sql은 기존 추천·G쿠폰·D쿠폰·예전 포인트 원장을 삭제하지 않습니다. 예전 포인트 기록은 보존하지만 새 포인트를 적립하거나 현황에 표시하지 않습니다. 과거 사용 완료 쿠폰에 재방문 쿠폰을 소급 지급하지 않습니다.
- 테스트: node build.mjs 후 node --test tests/coupon-loop.test.mjs. 개인/방 격리, 최초 구매 조건, A→B→A, 만료, 중복 사용·발급, 원래 손님 귀속, 배치 실패 롤백과 기존 자료 보존을 검증합니다.

## 실행

Node.js 22.13 이상에서 `npm start`를 실행하고 http://localhost:3000 을 엽니다. 로컬은 React, Node.js, SQLite를 사용하고 공개 사이트는 React, Cloudflare Workers, D1에서 실행됩니다. 기존 DB에는 추가 마이그레이션만 적용합니다.

## 기능별 파일 찾기

브라우저에서 보이는 화면은 `public/features/`, 요청을 처리하고 DB를 읽고 쓰는 코드는 `worker/features/`에 있습니다. 두 폴더에서 **같은 파일명**을 한 쌍으로 찾으세요. API는 브라우저가 호출하는 주소입니다.

| 기능 | 화면 파일 | 서버 파일 | 주요 API | 사용하는 DB 테이블 |
|---|---|---|---|---|
| 주민 계정 만들기·로그인·로그아웃 | [accounts.js](public/features/accounts.js) | [accounts.js](worker/features/accounts.js) | `/api/session`, `/api/session/{join,login,logout}` | `members`, `member_sessions`. 내 점주 신청 상태는 `ownership_requests`에서 조회 |
| 가게 목록·동네와 업종 필터 | [shops.js](public/features/shops.js) | [shops.js](worker/features/shops.js) | `GET /api/shops` | `discoveries_shops`(주민 등록), `guest_shops`(기존 등록), `ownership_requests`(승인된 점주와 혜택). 기본 가게는 서버 샘플 데이터와 합쳐서 표시 |
| 가게 위치 지도·네이버/구글 지도 연결·주소 복사 | [shop-location.js](public/features/shop-location.js) | [shops.js](worker/features/shops.js)의 기존 가게 정보 사용 | `GET /api/shops`의 `address`, `district` | 기존 `discoveries_shops.address`, `district` 사용. 새 테이블 없음 |
| 메인 지도 탭·가게 검색·목록과 지도 선택 연결 | [map-explorer.js](public/features/map-explorer.js) | [shops.js](worker/features/shops.js), [discoveries.js](worker/features/discoveries.js)의 기존 응답 | `GET /api/shops`, `GET /api/gems` | 기존 가게·추천·제보·제휴 데이터 사용. 새 테이블 없음 |
| 발견 피드·추천글·관심/방문 반응 | [discoveries.js](public/features/discoveries.js) | [discoveries.js](worker/features/discoveries.js) | `/api/gems`, `/api/gems/{post,remove,react}` | `discoveries`, `discoveries_shops`, `discovery_reactions`. 피드의 제휴·접근성 요약은 `proposals`, `access_reports`, `access_checks`도 조회 |
| 취향별 가게 모음·방문 안내 FAQ | [discovery-guide.js](public/features/discovery-guide.js), 연결은 [discoveries.js](public/features/discoveries.js) | [shops.js](worker/features/shops.js), [discoveries.js](worker/features/discoveries.js)의 기존 응답 | `GET /api/shops`, `GET /api/gems`. FAQ는 파일에 정의된 안내 문구 | 기존 가게·추천 데이터 사용. 새 테이블 없음 |
| 가게 소개·추천 요약·같은 동네 가게 연결 | [shop-guide.js](public/features/shop-guide.js), 연결은 [discoveries.js](public/features/discoveries.js) | [shops.js](worker/features/shops.js), [discoveries.js](worker/features/discoveries.js)의 기존 응답 | `GET /api/shops`, `GET /api/gems` | 기존 `discoveries_shops`, `discoveries`, `discovery_reactions` 등의 조회 결과 재사용. 새 테이블 없음 |
| 가게 접근성 사진·현장 확인일·주민 확인 | [accessibility.js](public/features/accessibility.js) | [accessibility.js](worker/features/accessibility.js) | `GET /api/gems/access/:shopId`, `POST /api/gems/access`, `POST /api/gems/confirm` | `access_reports`(사진·현장 확인일), `access_checks`(다른 주민의 확인일) |
| 점주 인수 신청·운영자 승인/반려 | [shop-claims.js](public/features/shop-claims.js) | [shop-claims.js](worker/features/shop-claims.js) | `/api/claims`, `/api/management/claims` | `ownership_requests`(가게와 점주 연결), `members`(신청자 표시) |
| 이웃가게 제휴 제안·수락·사용 실적 | [partnerships.js](public/features/partnerships.js) | [partnerships.js](worker/features/partnerships.js) | `/api/swaps`, `/api/swaps/:id/accept` | `proposals`(두 가게와 제휴 상태), `visitor_coupons`(매장 사용 건수) |
| 손님별 쿠폰 발급·쿠폰함·매장 사용 확인 | [coupons.js](public/features/coupons.js) | [coupons.js](worker/features/coupons.js) | `/api/coupons`, `/api/coupons/issue`, `/api/coupons/redeem` | `proposals`(제휴 확인), `visitor_coupons`(손님·사용처·코드·사용일) |
| 구매 확인·옆가게 방문·원래 가게 재방문 쿠폰 | [coupon-loop.js](public/features/coupon-loop.js) | [coupon-loop.js](worker/features/coupon-loop.js) | `GET /api/coupons/demo`, `POST /api/coupons/demo/{issue,redeem}` | `demo_coupons`(방문 쿠폰·최초 구매액·만료일), `demo_return_coupons`(원래 손님의 재방문 쿠폰), 기존 포인트 원장은 보존 |
| 내 활동·저장/방문 가게·내 추천·내 제보·쿠폰 | [activity-overview.js](public/features/activity-overview.js) | [accessibility.js](worker/features/accessibility.js), 기존 추천·쿠폰 기능 | `GET /api/gems`, `GET /api/gems/access/mine`, `GET /api/coupons` | `discovery_reactions`, `discoveries`, `access_reports`, `access_checks`, `visitor_coupons` |
| 단골 추천·현장 기록 참여 안내 | [participation.js](public/features/participation.js), 발견에서 연결 | 기존 추천·제보 기능 재사용 | 추천 작성 또는 내 활동으로 이동 | 새 테이블 없음 |
| 주소·찾아가는 길·영업시간·전화·편의시설·메뉴·가격 | [shop-information.js](public/features/shop-information.js), 지도 연결은 [map-explorer.js](public/features/map-explorer.js) | [shops.js](worker/features/shops.js) | `GET /api/shops`, `POST /api/shops/information` | `shop_information` |

예를 들어 **“다른 손님에게 같은 쿠폰이 발급되는지”** 확인하려면 화면의 [coupons.js](public/features/coupons.js)에서 발급 버튼을 찾습니다. 이 버튼이 호출하는 `POST /api/coupons/issue`는 서버의 [coupons.js](worker/features/coupons.js)가 처리합니다. 손님·제휴·사용처 조합의 중복 발급 제한은 [쿠폰 테이블 정의](drizzle/0002_shop_visits.sql)에서 확인할 수 있습니다.

## 실행과 연결을 담당하는 파일

- [public/index.html](public/index.html)이 포함된 React를 불러오고 [public/app.js](public/app.js)가 발견·지도·가게 상세·내 활동 화면을 연결합니다. 내 활동은 손님 쿠폰함과 승인된 점주의 제휴·사용 확인을 모읍니다.
- [public/shared/api.js](public/shared/api.js)는 같은 방의 API 요청을 보냅니다. `public/shared/`에는 공통 입력 화면·사진 처리·날짜 표시도 있습니다.
- [worker/router.js](worker/router.js)는 요청 방식과 세션을 확인한 뒤 해당 기능의 서버 함수로 전달합니다. [worker/shared/http.js](worker/shared/http.js)에 공통 응답과 입력 검사 함수가 있습니다.
- [build.mjs](build.mjs)는 브라우저 파일과 서버 기능 파일들을 하나의 배포용 `dist/server/index.js`로 묶습니다. 수정할 파일은 `public/` 또는 `worker/` 안의 원본입니다.
- [server.mjs](server.mjs)는 로컬 Node.js 서버를 띄우고 SQLite를 연결합니다. [drizzle/](drizzle/)의 SQL을 번호 순서대로 적용하고 이미 적용한 파일명은 `migrations`에 기록합니다. 제출 ZIP을 실행하면 `dist/`와 `data/`가 생성됩니다.

## 주민과 점주

- 시연용 로그인 버튼을 누르면 자동 닉네임으로 주민 계정이 생성됩니다. 같은 브라우저에서 새로고침하면 세션이 유지됩니다. 새 계정 생성 직후 상단 닉네임 → 내 로그인 키 보관하기에서 키를 보관할 수 있습니다. 다른 기기에서는 로그인 후 닉네임 → 기존 계정으로 전환에서 보관한 키를 입력하면 같은 쿠폰함이 열립니다.
- 주민이 가게를 추천하면 상세 화면에 ‘점주 연결 신청’이 생깁니다. 신청자는 제공할 혜택을 입력하고 신청번호를 받습니다. 운영자는 매장 방문 또는 독립적으로 확인한 연락처로 소유를 검증한 뒤 신청번호를 대조하고 승인합니다. 승인된 계정만 해당 가게를 운영하며 기존 추천과 관심 기록은 그대로 이어집니다.
- 발급 과정은 두 점주가 같은 동네의 다른 업종 가게끼리 제안·수락한 뒤 시작합니다. 손님은 가게 상세의 이웃가게 혜택에서 쿠폰을 받습니다. 한 계정은 같은 제휴·같은 사용처에서 한 장을 받습니다. 내 쿠폰에 표시된 코드를 혜택 제공 매장의 점주가 입력하면 사용 처리됩니다. 다른 매장, 손님, 이미 사용한 코드는 처리할 수 없습니다.
- 접근성은 현장 사진, 실제 현장 확인일, 등록일, 다른 주민의 최근 확인일을 구분합니다. 확인일이 없는 이전 제보는 미기록으로 표시합니다. 발견 피드에서 진입·문턱·주문 방식 등의 조건으로 필터링할 수 있습니다.

## 운영자 화면

가게 상세의 홈에 주소·찾아가는 길·영업시간·전화번호·편의시설을 표시합니다. 별도의 정보 탭은 사용하지 않습니다. 메뉴에는 이름과 가격, 리뷰에는 실제 등록된 추천글, 사진에는 추천글의 사진을 모읍니다. 승인된 점주는 홈이나 전체 상세에서 ‘가게 정보 수정’으로 운영정보와 메뉴를 저장합니다. 저장된 영업시간 문장을 보여주며 자동 영업상태 계산은 제공하지 않습니다.

사이트 주소에 `?manage=1`을 붙입니다. 별도 체험방이면 기존 `#room=...` 부분도 유지합니다. 비공개 운영자 키로 대기 신청을 조회·승인·반려합니다. 점주 신청과 승인은 카카오 인증이나 자동 사업자 인증을 제공하지 않습니다.

별도로 운영자 기능을 실행하려면 32바이트 난수를 64자리 16진수 문자열로 만들어 운영자 키로 사용합니다. 이 **문자열**의 SHA-256 해시(소문자 16진수)를 로컬 환경 변수 또는 Cloudflare Worker 시크릿 `GEM_ADMIN_APPROVAL_HASH`에 설정하세요. 설정 전에도 일반 기능을 실행할 수 있고 운영자 승인 요청은 거부됩니다.

## 화면 디자인 수정

최종 디자인은 **남색의 입자 표지 + 밝은 잡지 편집면**입니다. 사용자가 제공한 [디자인 포트폴리오](https://personal-portfolio-515014.netlify.app/)의 큰 명조 제목, 넓은 여백과 어두운 표지/밝은 본문의 대비를 참고했습니다. 원본 사이트의 코드나 작품 이미지는 복사하지 않았습니다.

CSS는 `public/index.html` 순서대로 적용됩니다. `public/neighborhood.css`, `public/gazette.css`, `public/magazine-theme.css`는 기존 기본 배치이고, 아래 CSS 파일들이 뒤에 적용하는 현재 디자인입니다.

사용자가 제공한 `index_1 (1).zip`의 라일락·웜 화이트 테마를 `public/theme-lilac.css`로 적용했습니다. 이 파일은 마지막 스타일시트로 읽으며 발견 화면의 표지 아래 배경·카드·버튼·모바일 메뉴와 내 활동의 프로필·집계·선택 탭·쿠폰·제보 양식을 라벤더로 꾸밉니다. 내 활동 전용 범위로 적용해 지도와 표지를 바꾸지 않습니다. ZIP에는 테마와 진입 HTML만 있으므로 기존 React 화면·이미지·서버 파일을 함께 사용합니다.

- `public/night-editorial.css`: 공통 색상, 메뉴, 밤의 표지, 동네 소개, 추천 사진과 반응 버튼, 모바일 배치.
- `public/night-details.css`: 가게 상세의 입구 사진·확인 날짜, 쿠폰, 내 활동, 가게 목록, 지도 검색 화면.
- `public/neighborhood-guide.css`: 카페·책방·공방 취향 모음, 방문 안내 FAQ, 가게 추천 요약과 같은 동네 가게 카드. 모바일에서는 모음과 관련 가게를 한 열로 배치합니다.
- `public/features/night-scene.js`: 남색·세이지색 입자의 물결과 빛을 Canvas로 직접 그리는 배경입니다. 기본 질감은 크기 변경 때만 계산하고, 흐르는 곡선과 입자는 최대 30fps로 갱신합니다. 화면 밖·숨긴 탭·가게 상세·일시정지 상태에서는 멈춥니다. 외부 라이브러리·API·DB가 필요하지 않습니다.
- `public/gem-style.css`: 표지의 밝기와 확대 모션, 회녹색 본문, 둥근 가게 카드와 저장 버튼을 꾸밉니다. 현재 표지는 사용자가 제공한 골목·돋보기 이미지 `public/images/alley-gem-cover.png`입니다. 원본 파일을 그대로 사용하며 CSS로 명암과 은은한 반짝임을 더합니다.
- `public/activity-dashboard.css`: 내 활동의 실제 개인 집계, 여섯 기록 메뉴, 제보 양식과 모바일 배치, 메인의 참여 안내 카드를 꾸밉니다. `public/features/participation.js`의 버튼은 기존 추천 작성과 내 활동의 사진 제보로 연결됩니다.
- `public/features/editorial-motion.js`와 `public/editorial-motion.css`: 발견 화면의 제목 등장과 스크롤에 따른 카드·문장 등장 효과입니다. `discoveries.js`의 화면 루트에 연결하고, 키보드로 이동한 내용은 즉시 표시합니다. 처음에는 기기의 동작 줄이기 설정을 따르며, 표지의 ‘모션 재생’을 직접 누르면 배경과 등장 효과를 켤 수 있습니다. ‘모션 일시정지’로 다시 멈출 수 있습니다.

- `public/features/discovery-cover.js`: 발견 첫 화면과 동네 소개. 표지에서 추천 목록·지도로 바로 이동합니다. 추천된 가게 수는 중복 가게를 제외하고 집계하며 가게 버튼은 상세로 연결됩니다. 입구 카드는 `/api/gems`의 제보 요약과 `/api/gems/access/:shopId`의 실제 사진·현장 확인일을 보여줍니다. 옆가게 카드는 수락된 제휴와 점주의 혜택으로 연결됩니다. 제보나 제휴가 없으면 대기 상태를 표시합니다. 새로운 DB 테이블을 만들지 않습니다.
- `public/features/discoveries.js`: 위 표지와 주민 추천 목록을 연결합니다. 검색·동네·업종·접근성 필터와 관심/방문 반응은 기존 API를 사용합니다.
- `public/features/discovery-guide.js`: `TasteCollections`는 카페·책방·공방별로 추천된 가게 수를 중복 없이 집계합니다. 선택은 `discoveries.js`의 업종 필터로 연결되며 다른 검색 조건은 초기화됩니다. `VisitGuide`는 추천·접근성·쿠폰·위치·점주 연결 방법을 펼쳐 보는 고정 FAQ입니다. 문답은 사이트 사용법을 설명하는 고정 안내문입니다.
- `public/features/shop-guide.js`: `ShopSummary`는 기존 소개글, 첫 추천 문장, 추천글 수, 관심 반응 합계를 표시합니다. 관심 합계는 반응 건수이며 고유 방문자 수가 아닙니다. `RelatedShops`는 같은 동네 문자열을 가진 다른 가게를 최대 세 곳 연결합니다. 거리 계산이나 방문 가능 여부 판정은 하지 않으며 시연용 가게는 별도 표시합니다.
- `public/app.js`: 발견에만 남색 표지 위 투명 헤더를 적용합니다. 휴대폰 하단 메뉴는 발견·지도·옆가게·배리어프리·내 활동 다섯 개이며, 기존 가게 찾기는 '모든 가게 보기'로 이동합니다. 지도에서 상세를 열었다가 돌아오면 검색과 선택 상태가 유지됩니다.
- `public/images/neighborhood-mist.jpg`, `gem-cover.jpg`: 이전 디자인 이미지입니다. 현재 첫 화면은 `alley-gem-cover.png`와 CSS 조명을 사용하며 실제 접근성 사진은 이용자가 올린 제보만 사용합니다.

PC에서는 큰 제목과 짧은 소개가 있는 표지 다음에 동네 정보 세 칸, 높낮이를 달리한 두 열의 추천 사진을 표시합니다. 휴대폰에서는 한 열로 정리하고 '가게 둘러보기'로 추천 목록에 바로 이동할 수 있습니다. 로그인·추천·접근성·제휴·쿠폰 API와 DB 테이블은 디자인 변경 전과 같습니다. 구글 공개 지도 iframe을 유지하며 네이버 SDK나 지도 결제 계정은 연결하지 않습니다.

## 위치 지도

메인 메뉴의 **지도**는 네이버 지도의 검색/목록+지도 배치를 참고한 탐색 화면입니다. PC는 왼쪽 검색·가게 목록과 오른쪽 큰 지도를 함께 표시하고, 모바일은 검색·지도·선택 가게·목록 순서로 보여줍니다. 목록을 누르면 해당 가게 주소 또는 동네로 지도가 바뀌고, 별도의 '가게 상세 보기'로 추천·입구·쿠폰 화면을 엽니다.

`public/features/map-explorer.js`가 화면과 검색 상태를, `public/map-explorer.css`가 배치를 담당합니다. 검색 대상은 숨은 보석에 등록된 가게이며 네이버 전체 장소 검색을 연동한 것은 아닙니다. 동네·업종·입구 제보·수락된 옆가게 제휴로 필터링하며, 검색 결과가 없으면 지도도 빈 상태로 바뀝니다. Google 공개 지도 iframe과 기존 위치 검색 규칙을 재사용하며 임의의 가게 좌표나 다중 핀을 생성하지 않습니다.

지도 탭에서 가게를 누르면 PC는 목록 옆에, 모바일은 지도 아래에 상세 패널을 엽니다. 패널에서 옆가게 쿠폰과 배리어프리 정보를 확인하거나 전체 상세로 이동합니다. 접근성 제보에는 확인 지점과 오는 길의 계단·턱·기타 장애물, 설명을 추가할 수 있습니다. 이 정보는 기존 `access_reports.details`에 저장합니다.

가게 상세의 '위치 보기'를 누르면 지도 구역으로 이동합니다. `public/features/shop-location.js`는 Google 공개 지도를 iframe으로 표시하고, 네이버 지도·구글 지도 검색 및 주소 복사를 제공합니다. 지도 구역의 디자인은 `public/location.css`, 검색어/URL 구성은 `public/shared/shop-location.js`에서 관리합니다.

- 주민이 등록한 주소를 검색어로 사용하며 외부 지도와 화면 내 지도가 같은 검색어를 사용합니다. 주소를 별도로 지오코딩하거나 검증한 것은 아닙니다.
- 기본 샘플 가게와 '(시연용)' 등 예시 주소는 정확한 매장 핀으로 표시하지 않고 동네 주변 지도로 구분합니다. 상세 주소가 없으면 등록된 동네로 검색합니다.
- 현재 위치 권한을 요청하지 않습니다. API 키나 결제 설정을 추가하지 않았으며, 외부 지도의 로딩이 막힌 환경에서도 지도 검색 버튼과 주소는 사용할 수 있습니다.
- 구글 지도 검색 링크는 [Maps URLs 형식](https://developers.google.com/maps/documentation/urls/get-started)을 사용합니다. 외부 지도 검색 결과에 따라 주소 핀 또는 주변 검색 결과가 표시될 수 있습니다.

## 기능 구성과 방문 도구 (2026-12-01)

메인은 숨은 보석(가게 발견·추천·검색·지도·상세), 서브는 옆가게와 배리어프리입니다. 독립 커뮤니티 메뉴·게시판은 범위에서 제외합니다. 가게 추천과 저장·방문 표시는 메인 기능으로 유지합니다.

- public/features/visit-tools.js: 네 기본 가게를 연결한 옆가게 화면과 배리어프리 비교 화면. public/app.js가 전용 메뉴를 연결하고 public/visit-tools.css가 라벤더 스타일과 5개 모바일 메뉴를 적용합니다.
- 옆가게: 실제 네 가게의 시연 소개 연결, 업종별 방문/재방문 할인액·기한·최소 구매 조건, 가게 정보로 이동, 시작 가게 선택, 구매→방문 쿠폰→재방문 쿠폰→사용 완료의 개인 진행 단계. 사용 가능·재방문·사용 완료/만료 필터와 내 쿠폰 사용 시 할인 후 예상 금액을 표시합니다. 시연 담당자가 다른 손님의 코드를 입력할 때는 서버 검증과 처리 결과로 확인합니다.
- 배리어프리: 네 가게의 현장 기록 유무·확인 날짜, 휠체어·경사로·유아차 조건 필터, 전체 시설 비교표. 선택한 가게의 사진·이전 제보·직접 확인 기능과 새 기록 작성으로 연결합니다.
- 제보 항목: 휠체어, 문턱/계단, 유아차, 주문 방식에 경사로, 출입문 종류, 층간 이동, 장애인 화장실, 장애인 주차구역, 직접 측정한 문 통과 폭(cm)을 추가합니다. 추가 항목은 선택 사항이며 이전 제보에 없는 값은 미확인/미측정입니다. 실제 측정이나 현장 기록 없이 수치를 채우지 않습니다. 문 폭만으로 진입 가능을 자동 판정하지 않습니다.
- 서버는 추가 시설 선택값·측정값·문턱/경사로 모순·확인 날짜·사진을 검증합니다. 비교표는 등록 순서보다 실제 현장 확인 날짜가 최근인 제보를 우선하고 이전 기록을 보존합니다. 확인 후 90일이 지난 기록에는 재확인을 권합니다. DB 변경 없이 기존 details JSON에 추가 시설을 저장합니다.
- 검증: node build.mjs 후 node --test tests/accessibility.test.mjs tests/coupon-loop.test.mjs. 추가 시설 저장, 이전 형식 호환, 잘못된 입력 차단, 가게/방 격리, 현장 확인 날짜 우선과 기존 쿠폰 검증을 수행합니다.
