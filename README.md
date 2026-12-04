# 숨은 보석

주민 추천에서 가게를 발견하고, 접근성 사진과 방문 정보를 확인하는 모바일 웹입니다. 메뉴는 **발견·지도·가는 길·내 활동**입니다. 발견에서 가게 소개와 주민 추천을 읽고, 지도에서 등록된 가게의 위치와 상세 정보를 살펴봅니다. 내 활동에는 **저장한 가게·내 쿠폰·가본 가게·내 추천글·내 제보·사진 제보**이 있습니다. 현장 기록 작성은 내 활동에 모으고, 가게 상세에서는 사진과 현장 확인일을 읽거나 선택한 가게의 작성 화면으로 이동합니다. 기본 주소와 조별 공유 주소는 같은 피드로 열립니다.

## 실제 가게와 공개 정보

기본 목록은 인천 중심 개발 단계에 맞춰 실제 가게 **전야제(부평동)·진수선실(구월동)·커피퐁당(만수동)** 세 곳입니다. `worker/shops.json`에 네이버 장소 ID, 공개 주소, 확인한 운영정보와 출처 URL, 확인일(2026-12-02)을 함께 둡니다. 메뉴는 공개된 일부만 옮겼으며, 확인되지 않은 시간·전화·가격·접근성은 임의로 채우지 않습니다. 실제 제휴가 수락된 뒤 5,000원 이상 결제(영수증 1건)부터 옆가게 쿠폰을 발행합니다.

초기 소개의 `catalog_post`는 **공개 가게 소개**이며 방문 후기나 주민 추천 수에 포함하지 않습니다. 발견 목록은 `/api/gems.cards`를 사용해 **가게당 카드 한 개**만 표시합니다. 같은 가게에 추천을 추가하면 최신 추천 문장과 전체 추천 수를 카드에 반영하고, `/api/gems.posts`의 모든 원문은 가게 상세와 내 활동에 보존합니다. 저장·방문 반응은 가게별 고유 계정 수로 집계하며 예전 추천글 반응도 포함합니다. 외부 리뷰는 복제하지 않습니다. 기존 예시 가게의 추천·관심·점주 승인·쿠폰을 실제 가게에 연결하지 않으며 기존 DB 기록도 삭제하지 않습니다.

## 제휴 쿠폰과 기존 데이터

옆가게 쿠폰은 한 가게에서 구매한 손님에게 다른 가게를 소개하는 할인권입니다. 종이 쿠폰 대신 React 화면에서 QR 이미지를 발급하고, 손님은 이미지를 저장해 제시할 수 있습니다.

손님은 가게가 등록한 혜택을 받고 **내 활동 → 내 쿠폰**에서 받은 제휴 쿠폰을 열어 매장에 보여줍니다. 매장 역할은 별도 [쿠폰 시연 화면](https://yeopgage-swap-demo.buzzytune8193.chatgpt.site/?view=coupon-practice)에서 진행합니다.

예를 들어 첫 번째 폰에서 전야제 구매 금액 20,000원과 커피퐁당 할인액 1,000원을 입력해 체험 쿠폰을 만듭니다. QR 이미지를 카카오톡으로 보내면 조원은 다른 폰에서 기본 카메라로 QR을 읽거나, 그 폰에 저장한 이미지를 매장 시연의 QR 사진 선택으로 불러올 수 있습니다. 사용처에서 구매 금액 5,000원과 할인액 1,000원을 입력하고 사용을 확정하면 결제 예정액은 4,000원입니다. 서버가 쿠폰의 사용처·기한·사용 상태를 확인하며 체험 기록은 실제 결제 및 제휴 쿠폰 실적과 별도로 관리합니다. 업데이트 전에 한 기기에만 저장한 체험 쿠폰은 새로 발행해야 다른 기기에서 사용할 수 있습니다.

실제 제휴 쿠폰은 승인된 사용처 점주가 QR을 읽고 사용을 확정합니다. 추후 POS 영수증과 연결하면 발급 대비 사용률, 쿠폰을 사용한 주문 금액과 할인액을 집계할 수 있습니다. 매출 증가 효과를 판단하려면 쿠폰 사용 기록과 비교 기간의 매출을 함께 살펴야 합니다.

내 활동 → 내 쿠폰에서 가게별로 사용 가능한 재방문 할인과 발급받은 제휴 쿠폰을 확인합니다. 재방문 할인은 해당 가게 도장 10개를 사용하며, 할인 내용은 점주가 등록한 혜택을 따릅니다. 각 가게의 카드에서 보유 도장과 매장에 제시할 코드를 확인할 수 있습니다.

기존 설치는 서버 시작 시 0006 마이그레이션을 적용합니다. 시연 전용 쿠폰 테이블 세 개를 정리하며 회원, 사용자가 등록한 가게와 후기, 실제 제휴와 발급 쿠폰은 보존합니다. 0007은 가게별 할인 혜택, 회원 도장 카드, 거래 내역 테이블을 추가합니다.

## 실행

Node.js 22.13 이상에서 `npm start`를 실행하고 http://localhost:3000 을 엽니다. 같은 Wi-Fi의 스마트폰으로 QR 스캔 등을 테스트할 때는 `HOST=0.0.0.0 npm start`로 실행해 로컬 네트워크 IP로 접속할 수 있습니다(로컬 HTTP 요청에는 세션 쿠키의 `Secure` 속성을 조건부로 생략하며, HTTPS 환경에서는 항상 `Secure`가 적용됩니다). 로컬은 React, Node.js, SQLite를 사용하고 공개 사이트는 React, Cloudflare Workers, D1에서 실행됩니다. 기존 DB에는 추가 마이그레이션만 적용합니다.

## 기능별 파일 찾기

브라우저에서 보이는 화면은 `public/features/`, 요청을 처리하고 DB를 읽고 쓰는 코드는 `worker/features/`에 있습니다. 두 폴더에서 **같은 파일명**을 한 쌍으로 찾으세요. API는 브라우저가 호출하는 주소입니다.

| 기능 | 화면 파일 | 서버 파일 | 주요 API | 사용하는 DB 테이블 |
|---|---|---|---|---|
| 주민 계정 만들기·로그인·로그아웃 | [accounts.js](public/features/accounts.js) | [accounts.js](worker/features/accounts.js) | `/api/session`, `/api/session/{join,login,logout}` | `members`, `member_sessions`. 내 점주 신청 상태는 `ownership_requests`에서 조회 |
| 가게 목록·동네와 업종 필터 | [shops.js](public/features/shops.js) | [shops.js](worker/features/shops.js) | `GET /api/shops` | `discoveries_shops`(주민 등록), `guest_shops`(기존 등록), `ownership_requests`(승인된 점주와 혜택). 기본 가게는 서버 샘플 데이터와 합쳐서 표시 |
| 가게 위치 지도·네이버/구글 지도 연결·주소 복사 | [shop-location.js](public/features/shop-location.js) | [shops.js](worker/features/shops.js)의 기존 가게 정보 사용 | `GET /api/shops`의 `address`, `district` | 기존 `discoveries_shops.address`, `district` 사용. 새 테이블 없음 |
| 메인 지도 탭·가게 검색·목록과 지도 선택 연결 | [map-explorer.js](public/features/map-explorer.js) | [shops.js](worker/features/shops.js), [discoveries.js](worker/features/discoveries.js)의 기존 응답 | `GET /api/shops`, `GET /api/gems` | 기존 가게·추천·제보·제휴 데이터 사용. 새 테이블 없음 |
| 발견 피드·추천글·관심/방문 반응 | [discoveries.js](public/features/discoveries.js) | [discoveries.js](worker/features/discoveries.js) | `/api/gems`, `/api/gems/{post,remove,react}` | `discoveries`, `discoveries_shops`, `discovery_reactions`. 피드의 제휴·접근성 요약은 `proposals`, `access_reports`, `access_checks`도 조회 |
| 방문 안내 FAQ | [discovery-guide.js](public/features/discovery-guide.js), 연결은 [discoveries.js](public/features/discoveries.js) | [shops.js](worker/features/shops.js), [discoveries.js](worker/features/discoveries.js)의 기존 응답 | `GET /api/shops`, `GET /api/gems`. FAQ는 파일에 정의된 안내 문구 | 기존 가게·추천 데이터 사용. 새 테이블 없음 |
| 가게 소개·추천 요약·같은 동네 가게 연결 | [shop-guide.js](public/features/shop-guide.js), 연결은 [discoveries.js](public/features/discoveries.js) | [shops.js](worker/features/shops.js), [discoveries.js](worker/features/discoveries.js)의 기존 응답 | `GET /api/shops`, `GET /api/gems` | 기존 `discoveries_shops`, `discoveries`, `discovery_reactions` 등의 조회 결과 재사용. 새 테이블 없음 |
| 가게 접근성 사진·현장 확인일·주민 확인 | [accessibility.js](public/features/accessibility.js) | [accessibility.js](worker/features/accessibility.js) | `GET /api/gems/access/:shopId`, `POST /api/gems/access`, `POST /api/gems/confirm` | `access_reports`(사진·현장 확인일), `access_checks`(다른 주민의 확인일) |
| 점주 인수 신청·운영자 승인/반려 | [shop-claims.js](public/features/shop-claims.js) | [shop-claims.js](worker/features/shop-claims.js) | `/api/claims`, `/api/management/claims` | `ownership_requests`(가게와 점주 연결), `members`(신청자 표시) |
| 이웃가게 제휴 제안·수락·사용 실적 | [partnerships.js](public/features/partnerships.js) | [partnerships.js](worker/features/partnerships.js) | `/api/swaps`, `/api/swaps/:id/accept` | `proposals`(두 가게와 제휴 상태), `visitor_coupons`(매장 사용 건수) |
| 손님별 쿠폰 발급·쿠폰함·매장 사용 확인 | [coupons.js](public/features/coupons.js), [partnerships.js](public/features/partnerships.js) | [coupons.js](worker/features/coupons.js) | `/api/coupons`, `/api/coupons/issued`, `/api/coupons/issue`, `/api/coupons/claim`, `/api/coupons/lookup`, `/api/coupons/redeem` | `proposals`(제휴 확인), `visitor_coupons`(발행처·사용처·영수증·구매액·코드·사용일) |
| 가게별 도장 적립·재방문 할인 | [손님 적립함](public/features/stamp-wallet.js), [점주 도장 관리](public/features/stamp-counter.js) | [도장 처리](worker/features/stamps.js) | `/api/stamps`, `/api/stamps/card`, `/api/stamps/program`, `/api/stamps/transaction` | stamp_programs(매장 혜택), stamp_cards(회원별 카드), stamp_transactions(영수증별 적립·사용) |
| 내 활동·저장/방문 가게·내 추천·내 제보·쿠폰 | [activity-overview.js](public/features/activity-overview.js) | [accessibility.js](worker/features/accessibility.js), 기존 추천·쿠폰 기능 | `GET /api/gems`, `GET /api/gems/access/mine`, `GET /api/coupons` | `discovery_reactions`, `discoveries`, `access_reports`, `access_checks`, `visitor_coupons` |
| 단골 추천·현장 기록 참여 안내 | [participation.js](public/features/participation.js), 발견에서 연결 | 기존 추천·제보 기능 재사용 | 추천 작성 또는 내 활동으로 이동 | 새 테이블 없음 |
| 주소·찾아가는 길·영업시간·전화·편의시설·메뉴·가격 | [shop-information.js](public/features/shop-information.js), 지도 연결은 [map-explorer.js](public/features/map-explorer.js) | [shops.js](worker/features/shops.js) | `GET /api/shops`, `POST /api/shops/information` | `shop_information` |

예를 들어 **“매출 1건당 쿠폰이 1장씩만 발행되는지”** 확인하려면 점주 제휴 화면의 [partnerships.js](public/features/partnerships.js)에서 발행 폼을 찾습니다. 이 폼이 호출하는 `POST /api/coupons/issue`는 서버의 [coupons.js](worker/features/coupons.js)가 처리합니다. 발행 가게·영수증 번호 조합의 매출당 1장 제한은 [매출 기반 쿠폰 마이그레이션](drizzle/0011_sales_based_coupons.sql)에서 확인할 수 있습니다.

## 실행과 연결을 담당하는 파일

- [public/index.html](public/index.html)이 포함된 React를 불러오고 [public/app.js](public/app.js)가 발견·지도·가게 상세·내 활동 화면을 연결합니다. 내 활동은 손님 쿠폰함과 승인된 점주의 제휴·사용 확인을 모읍니다.
- [public/shared/api.js](public/shared/api.js)는 같은 방의 API 요청을 보냅니다. `public/shared/`에는 공통 입력 화면·사진 처리·날짜 표시도 있습니다.
- [worker/router.js](worker/router.js)는 요청 방식과 세션을 확인한 뒤 해당 기능의 서버 함수로 전달합니다. [worker/shared/http.js](worker/shared/http.js)에 공통 응답과 입력 검사 함수가 있습니다.
- [build.mjs](build.mjs)는 브라우저 파일과 서버 기능 파일들을 하나의 배포용 `dist/server/index.js`로 묶습니다. 수정할 파일은 `public/` 또는 `worker/` 안의 원본입니다.
- [server.mjs](server.mjs)는 로컬 Node.js 서버를 띄우고 SQLite를 연결합니다. [drizzle/](drizzle/)의 SQL을 번호 순서대로 적용하고 이미 적용한 파일명은 `migrations`에 기록합니다. 제출 ZIP을 실행하면 `dist/`와 `data/`가 생성됩니다.

## 주민과 점주

- 로그인 버튼을 누르면 자동 닉네임으로 주민 계정이 생성됩니다. 같은 브라우저에서 새로고침하면 세션이 유지됩니다. 새 계정 생성 직후 상단 닉네임 → 내 로그인 키 보관하기에서 키를 보관할 수 있습니다. 다른 기기에서는 로그인 후 닉네임 → 기존 계정으로 전환에서 보관한 키를 입력하면 같은 쿠폰함이 열립니다.
- 주민이 가게를 추천하면 상세 화면에 ‘점주 연결 신청’이 생깁니다. 제휴 혜택은 선택 사항이며 승인 후에도 내 제휴에서 등록할 수 있습니다. 운영자는 매장 방문 또는 독립적으로 확인한 연락처로 소유를 검증한 뒤 신청번호를 대조하고 승인합니다. 승인된 계정만 해당 가게를 운영하며 기존 추천과 관심 기록은 그대로 이어집니다.
- 발급 과정은 두 점주가 같은 동네 또는 같은 생활권(광역시·시/군)의 다른 업종 가게끼리 제안·수락한 뒤 시작합니다. 발행 가게의 승인된 점주가 ‘내 활동 → 내 제휴’에서 매출 1건(영수증 번호·구매 금액)마다 손님이 원하는 제휴 가게 1곳의 QR 쿠폰 1장을 발행합니다. 손님이 2번 결제하면 원하는 제휴 가게로 총 2장을 발행할 수 있으며, 손님은 QR 이미지를 그대로 매장에 제시하거나 ‘내 활동 → 내 쿠폰’에 코드를 등록해 보관할 수 있습니다. 사용처 점주가 QR을 스캔하거나 코드를 입력해 구매·할인액을 기록하면 1회 사용 처리됩니다. 다른 매장, 발행 가게, 손님, 이미 사용한 코드는 사용 처리할 수 없습니다. 내 활동의 ‘내 쿠폰’ 및 ‘내 제휴’에서 별도 매장 QR 시연 화면(`?view=coupon-practice`)으로도 바로 이동할 수 있습니다.
- 접근성은 현장 사진, 실제 현장 확인일, 등록일, 다른 주민의 최근 확인일을 구분합니다. 확인일이 없는 이전 제보는 미기록으로 표시합니다. 발견 피드에서 업종·동네·접근성 조건 필터와 관심순 정렬을 사용할 수 있으며, ‘가는 길’ 탭은 기본 가게 4곳뿐 아니라 주민이 새로 등록한 모든 가게를 함께 표시합니다.

## 운영자 화면

가게 상세의 홈에 주소·찾아가는 길·영업시간·전화번호·편의시설을 표시합니다. 별도의 정보 탭은 사용하지 않습니다. 메뉴에는 이름과 가격, 리뷰에는 실제 등록된 추천글, 사진에는 추천글의 사진을 모읍니다. 승인된 점주는 홈이나 전체 상세에서 ‘가게 정보 수정’으로 운영정보와 메뉴를 저장합니다. 저장된 영업시간 문장을 보여주며 자동 영업상태 계산은 제공하지 않습니다.

사이트 주소에 `?manage=1`을 붙입니다. 별도 공유 공간이면 기존 `#room=...` 부분도 유지합니다. 비공개 운영자 키로 대기 신청을 조회·승인·반려합니다. 공유용 소스에는 검증용 SHA-256 해시만 들어 있습니다. 점주 신청과 승인은 카카오 인증이나 자동 사업자 인증을 제공하지 않습니다.

## 화면 디자인 수정

발견 첫 화면은 정갈한 오프화이트 마스트헤드([discovery-cover.js](public/features/discovery-cover.js)), 직선형 카테고리 탭·필터와 4열 에디토리얼 가게 갤러리([discoveries.js](public/features/discoveries.js))로 구성됩니다. 스타일은 [index.html](public/index.html)에서 **4개 계층 파일**([tokens.css](public/styles/tokens.css), [layout.css](public/styles/layout.css), [pages.css](public/styles/pages.css), [coupons.css](public/styles/coupons.css))로 통합 로드하며 `!important` 없이 오프화이트·딥 차콜·테라코타(쿠폰)·슬레이트(접근성) 팔레트와 고딕 타이포그래피, 통합 SVG 하단 탭바를 적용합니다.

- [discovery-cover.js](public/features/discovery-cover.js)에서 상단 검색 마스트헤드를, [discoveries.js](public/features/discoveries.js)에서 필터·정렬과 가게 추천 카드 갤러리를 수정합니다.
- [editorial-motion.js](public/features/editorial-motion.js)와 [pages.css](public/styles/pages.css)는 스크롤 리빌과 사진 인터랙션을 담당합니다.
- [map-explorer.js](public/features/map-explorer.js)는 지도 목록과 상세창에 가게 사진을 표시합니다. 기본 가게 사진의 출처와 촬영 시기는 [shops.json](worker/shops.json)에 있습니다.
- [visit-tools.js](public/features/visit-tools.js)에서 가는 길의 전체 등록 가게 카드를 수정합니다. 실제 쿠폰 발급과 사용 확인은 [서버 쿠폰 기능](worker/features/coupons.js)에서 처리합니다.

## 위치 지도

메인 메뉴의 **지도**는 네이버 지도의 검색/목록+지도 배치를 참고한 탐색 화면입니다. PC는 왼쪽 검색·가게 목록과 오른쪽 큰 지도를 함께 표시하고, 모바일은 검색·지도·선택 가게·목록 순서로 보여줍니다. 목록을 누르면 해당 가게 주소 또는 동네로 지도가 바뀌고, 별도의 '가게 상세 보기'로 추천·입구·쿠폰 화면을 엽니다.

`public/features/map-explorer.js`가 화면과 검색 상태를, `public/styles/pages.css`가 배치를 담당합니다. 검색 대상은 숨은 보석에 등록된 가게이며 네이버 전체 장소 검색을 연동한 것은 아닙니다. 가게 이름, 동네, 주소, 소개와 추천글로 검색하며 결과가 없으면 빈 상태를 표시합니다. Google 공개 지도 iframe과 기존 위치 검색 규칙을 재사용하며 임의의 가게 좌표나 다중 핀을 생성하지 않습니다.

지도 탭에서 가게를 누르면 PC는 목록 옆에, 모바일은 지도 아래에 상세 패널을 엽니다. 패널에서 옆가게 쿠폰과 배리어프리 정보를 확인하거나 전체 상세로 이동합니다. 접근성 제보에는 확인 지점과 오는 길의 계단·턱·기타 장애물, 설명을 추가할 수 있습니다. 이 정보는 기존 `access_reports.details`에 저장합니다.

가게 상세의 '위치 보기'를 누르면 지도 구역으로 이동합니다. `public/features/shop-location.js`는 Google 공개 지도를 iframe으로 표시하고, 네이버 지도·구글 지도 검색 및 주소 복사를 제공합니다. 지도 구역의 디자인은 `public/styles/pages.css`, 검색어/URL 구성은 `public/shared/shop-location.js`에서 관리합니다.

- 주민이 등록한 주소를 검색어로 사용하며 외부 지도와 화면 내 지도가 같은 검색어를 사용합니다. 주소를 별도로 지오코딩하거나 검증한 것은 아닙니다.
- '(시연용)' 등 예시 주소는 정확한 매장 핀으로 표시하지 않고 동네 주변 지도로 구분합니다. 상세 주소가 없으면 등록된 동네로 검색합니다.
- 현재 위치 권한을 요청하지 않습니다. API 키나 결제 설정을 추가하지 않았으며, 외부 지도의 로딩이 막힌 환경에서도 지도 검색 버튼과 주소는 사용할 수 있습니다.
- 구글 지도 검색 링크는 [Maps URLs 형식](https://developers.google.com/maps/documentation/urls/get-started)을 사용합니다. 외부 지도 검색 결과에 따라 주소 핀 또는 주변 검색 결과가 표시될 수 있습니다.

## 기능 구성과 방문 도구 (2026-12-04 정비)

메인은 숨은 보석(가게 발견·추천·검색·지도·상세), 서브는 옆가게(교차 방문 QR 쿠폰·재방문 도장)와 배리어프리(가는 길)입니다. 독립 커뮤니티 메뉴·게시판은 범위에서 제외하며, 기존 DB 호환을 위해 과거 마이그레이션 테이블(`threads`, `replies`, `guest_shops`)은 파괴적으로 삭제하지 않고 보존합니다. 가게 추천과 저장·방문 표시는 메인 기능으로 유지합니다.

- 내 활동의 ‘내 쿠폰’에서 **받은 옆가게 쿠폰(교차 방문)** 과 **단골 재방문 도장(같은 가게 10회)** 을 구분해 확인하고, 매장 QR 시연 화면으로도 바로 이동할 수 있습니다. 승인된 점주는 매장 도장 관리에서 할인 혜택을 등록하고 영수증 번호로 적립 또는 할인을 확인합니다.
- 배리어프리: 등록된 전체 가게의 현장 기록 유무·확인 날짜, 휠체어·경사로·유아차 조건 필터, 카드별 매장 주차 안내. 선택한 가게의 사진·이전 제보·직접 확인 기능과 새 기록 작성으로 연결합니다.
- 제보 항목: 휠체어, 문턱/계단, 유아차, 주문 방식에 경사로, 출입문 종류, 층간 이동, 장애인 화장실, 장애인 주차구역, 직접 측정한 문 통과 폭(cm)을 추가합니다. 추가 항목은 선택 사항이며 이전 제보에 없는 값은 미확인/미측정입니다. 실제 측정이나 현장 기록 없이 수치를 채우지 않습니다. 문 폭만으로 진입 가능을 자동 판정하지 않습니다.
- 서버는 추가 시설 선택값·측정값·문턱/경사로 모순·확인 날짜·사진을 검증합니다. 가게 카드는 등록 순서보다 실제 현장 확인 날짜가 최근인 제보를 우선하고 이전 기록을 보존합니다. 확인 후 90일이 지난 기록에는 재확인을 권합니다. DB 변경 없이 기존 details JSON에 추가 시설을 저장합니다.
- 검증: `npm test` (`node build.mjs && node --test tests/*.test.mjs`). 추가 시설 저장, 이전 형식 호환, 잘못된 입력 차단, 가게/방 격리, 현장 확인 날짜 우선, 생활권 제휴 매칭과 기존 쿠폰·도장 검증을 수행합니다.
