# 숨은 보석

주민 추천으로 동네 가게를 발견하고, 현장 접근성 사진과 방문 정보를 확인하며, 옆가게 쿠폰과 단골 도장으로 골목 상권을 잇는 로컬 큐레이션 웹입니다. 주 메뉴는 **발견·지도·가는 길·내 활동**입니다. 발견에서 가게 소개와 주민 추천을 읽고, 지도에서 등록된 가게의 위치와 상세 정보를 살펴봅니다. 내 활동에는 **저장한 가게·내 쿠폰·가본 가게·내 추천글·내 제보·사진 제보**가 있습니다. 현장 기록 작성은 내 활동에 모으고, 가게 상세에서는 사진과 현장 확인일을 읽거나 선택한 가게의 작성 화면으로 이동합니다. 기본 주소와 조별 공유 주소는 같은 피드로 열립니다.

## 기본 가게 목록과 공개 정보

기본 카탈로그([worker/shops.json](worker/shops.json))는 총 **7곳**입니다.

- **실제 공개 가게 3곳**: **전야제(부평동)·진수선실(구월동)·커피퐁당(만수동)**. 네이버 장소 ID, 공개 주소, 확인한 운영정보·거리뷰 안내와 출처 URL, 확인일(2026-12-02)을 함께 둡니다. 메뉴는 공개된 일부만 옮겼으며 확인되지 않은 시간·전화·가격·접근성은 임의로 채우지 않습니다.
- **부평동 인근 추가 가게 4곳(스테이징·시연용 가상 매장)**: **모퉁이 로스터스(카페)·달빛 골목책방(책방)·손끝 도예공방(공방)·부평 봄날꽃집(꽃집)**. 전야제 기준 도보 생활권의 업종 필터·제휴 쿠폰·접근성 흐름을 검증하기 위한 카탈로그 항목이며, 네이버 거리뷰 출처(`© NAVER`)는 실제 거리뷰가 있는 3곳에만 표시합니다. 불특정 다수 대상 공개 배포 전에는 실제 제휴 매장으로 교체해야 합니다.

초기 소개의 `catalog_post`는 **공개 가게 소개**이며 방문 후기나 주민 추천 수에 포함하지 않습니다. 발견 목록은 `/api/gems.cards`를 사용해 **가게당 카드 한 개**만 표시합니다. 같은 가게에 추천을 추가하면 최신 추천 문장과 전체 추천 수를 카드에 반영하고, `/api/gems.posts`의 모든 원문은 가게 상세와 내 활동에 보존합니다. 저장·방문 반응은 가게별 고유 계정 수로 집계하며 예전 추천글 반응도 포함합니다. 외부 리뷰는 복제하지 않습니다.

## 옆가게 쿠폰과 단골 도장

옆가게 쿠폰은 한 가게에서 구매한 손님에게 같은 동네 또는 같은 생활권의 다른 업종 제휴 가게를 소개하는 1회성 할인권입니다.

- **발행·수령·사용 기준**: 실제 제휴가 수락된 뒤 발행 가게에서 **5,000원 이상 결제(영수증 1건)** 마다 손님이 선택한 제휴 가게 1곳의 쿠폰 1장을 발행합니다. 혜택 등록·발행 화면에는 공통 안내(`CouponCommonTerms` · 최소 결제 금액 및 할인율/역마진 참고 기준)를 함께 표시합니다.
- **6자리 간편 코드 · 원클릭 공유 · QR 병행**: 쿠폰 발행 시 `G-XXXXXXXXXXXX` 코드와 함께 **6자리 숫자 간편 코드(예: `482 913`)**가 자동 발급됩니다. 점주는 6자리 코드 복사·공유하기(Web Share API/링크 복사)·QR 이미지 저장 중 편한 방식으로 손님께 전달할 수 있고, 손님은 **내 활동 → 내 쿠폰**에서 6자리 숫자 입력, 공유 링크(`?coupon=...`), 또는 QR 스캔으로 쿠폰함에 바로 보관합니다.
- **직원 확인용 4자리 매장 PIN (사장님 폰 없이 사용 확정)**: 승인된 점주가 **내 활동 → 매장 사용 확인**에서 숫자 4자리 매장 PIN(`GET/POST /api/coupons/pin`, 솔트 적용 SHA-256 해시 저장)을 설정해 두면, 결제 시 손님 폰 쿠폰 카드의 **직원 확인 (매장 PIN 4자리)** 화면에서 직원이 PIN만 입력해 QR 스캔 없이 바로 1회 사용 확정(`POST /api/coupons/redeem-pin`, 구매·할인액 선택 기록)할 수 있습니다. 5회 연속 오입력 시 해당 쿠폰의 PIN 입력은 잠기며(`429`), 점주의 **매장 사용 확인** 화면에서 6자리 코드 조회나 QR 스캔(`/api/coupons/lookup`, `/api/coupons/redeem`)으로 항상 대체 처리할 수 있습니다.
- **독립 체험 경로**: 주 화면(내 쿠폰·내 제휴)에는 시연 배너를 노출하지 않으며, 점주 승인 없이 발행·스캔 흐름만 단독으로 점검할 때는 별도 `?view=coupon-practice` 경로([coupon-practice.js](public/features/coupon-practice.js), [practice-coupons.js](worker/features/practice-coupons.js))를 사용할 수 있습니다. 체험 기록은 실제 제휴 쿠폰 실적과 별도 테이블(`practice_coupons`)로 격리 관리합니다.
- **단골 재방문 도장(다중 적립 지원)**: **내 활동 → 내 쿠폰**에서 가게별 보유 도장, 10개 단위 진행률, 10개 달성 시 보상 쿠폰 사용 가능 배너와 고객 도장 카드 QR/코드를 확인합니다. 승인된 점주는 **내 활동 → 매장 도장 관리**에서 도장 10개 보상 혜택을 등록하고, 고객 도장 카드 QR 스캔 또는 12자리 코드 입력 후 영수증 번호와 함께 **1회 1~10개 다중 적립** 또는 **10개 보상 차감**을 처리합니다.

### DB ERD 및 스키마 구조

전체 데이터베이스의 엔티티-관계도(Crow's Foot ERD), 인터랙티브 Mermaid `erDiagram`, 그리고 테이블별 기본키·외래키·유니크·CHECK 제약 명세는 [docs/DB_ERD.md](docs/DB_ERD.md)에서 확인할 수 있습니다. (총 **21개 테이블**: 활성 **18개** + 하위 호환 보존 **3개** `guest_shops`, `threads`, `replies`)

![숨은 보석 DB ERD](docs/db-erd.png)

- **1. 인증 · 점주 · 운영자 (5)**: `members` (`kakao_id` 부분 유니크), `member_sessions`, `oauth_states` (카카오 CSRF 1회용), `ownership_requests`, `admin_sessions`
- **2. 옆가게 제휴 · 쿠폰 · 매장 PIN (4)**: `proposals`, `visitor_coupons` (영수증당 1장 유니크 · 6자리 간편 코드 · PIN 5회 잠금), `shop_pins` (Salted SHA-256), `practice_coupons`
- **3. 단골 재방문 다중 도장 (3)**: `stamp_programs`, `stamp_cards`, `stamp_transactions` (`delta` `1..10` 또는 `-10` CHECK 원장)
- **4. 가게 · 이웃 추천 · 배리어프리 (6)**: `discoveries_shops`, `shop_information`, `discoveries`, `discovery_reactions`, `access_reports`, `access_checks`

### 주요 DB 마이그레이션 (`drizzle/0000` ~ `0015`)

- `0000`~`0005`: 제휴 제안(`proposals`), 주민 추천·가게 등록(`discoveries`, `discoveries_shops`, `discovery_reactions`), 접근성 제보(`access_reports`, `access_checks`), 가게 운영정보(`shop_information`), 쿠폰 루프 기초 테이블.
- `0006`: 구 시연 전용 쿠폰 테이블 정리(회원·주민 등록 가게·후기·실제 제휴·발급 쿠폰 보존).
- `0007`: 가게별 도장 프로그램(`stamp_programs`), 회원 도장 카드(`stamp_cards`), 거래 내역(`stamp_transactions`).
- `0008`~`0011`: 옆가게 쿠폰 상세·사용처 결제/할인액 검증, 독립 체험 쿠폰(`practice_coupons`), 매출(영수증) 기반 1건당 1장 발행 제약.
- `0012_multi_stamps.sql`: `stamp_transactions.delta` 제약을 `1..10` 다중 적립 및 `-10` 보상 사용으로 확장.
- `0013_admin_sessions.sql`: 운영자 데스크 `HttpOnly` 세션 쿠키(`gem_admin`) 저장용 `admin_sessions` 테이블 추가.
- `0014_shop_pin_and_short_code.sql`: 매장 직원 확인 4자리 PIN 해시 테이블(`shop_pins`)과 쿠폰 6자리 간편 코드(`short_code`)·PIN 오입력 횟수(`pin_attempts`) 컬럼 추가.
- `0015_kakao_auth.sql`: `members.kakao_id`(부분 유니크 인덱스)와 OAuth 2.0 CSRF `state` 일회용 검증 테이블(`oauth_states`) 추가.

## 실행 및 배포

Node.js **22.13 이상**에서 별도 외부 패키지 설치 없이 바로 실행할 수 있습니다.

- `npm start`: `node build.mjs && node server.mjs`를 실행해 번들을 생성하고 `http://127.0.0.1:3000`에서 서버를 엽니다.
- `npm run build`: `public/` 정적 자산과 `worker/` 서버 코드를 단일 번들 `dist/server/index.js`로 빌드합니다.
- `npm test`: `node build.mjs && node --test tests/*.test.mjs`로 전체 **21개** 단위·통합 테스트를 실행합니다.

### 환경변수 및 운영 설정 (`server.mjs` · `worker/router.js`)

로컬 실행 시 프로젝트 루트의 `.env` 파일이 있으면 `server.mjs`가 자동으로 읽어 환경변수로 주입합니다(`.env`는 `.gitignore`에 포함되어 저장소에 커밋되지 않습니다).

| 항목 | 기본값 / 동작 | 설명 |
|---|---|---|
| `PORT` | `3000` | 로컬 HTTP 서버 포트 |
| `HOST` | `127.0.0.1` | 같은 Wi-Fi 스마트폰 QR 테스트 시 `HOST=0.0.0.0` 지정 |
| `DB_PATH` | `data/gems.sqlite` | 로컬 SQLite 파일 경로 (시작 시 `drizzle/*.sql` 자동 적용) |
| `KAKAO_REST_API_KEY` | 필수 (카카오 로그인 활성화) | Kakao Developers 앱의 **REST API 키** (카카오 OAuth 2.0 전용 로그인) |
| `KAKAO_CLIENT_SECRET` | 선택(미설정 허용) | Kakao Developers 보안 설정에서 Client Secret을 활성화한 경우 입력 |
| `KAKAO_REDIRECT_URI` | 미설정 시 `{요청 origin}/api/auth/kakao/callback` | 배포 도메인이 고정된 경우 명시 지정 가능 |
| `GEM_ADMIN_KEY` | 미설정 시 `data/admin-key.txt`에 64자 hex 자동 생성 | 운영자 데스크(`?manage=1`) 로그인 키. 서버는 SHA-256 해시(`ADMIN_KEY_HASH`)로만 검증 |
| `GET /healthz` | `200 {"ok":true}` | 배포 환경 헬스체크 엔드포인트 |
| 보안·캐시 헤더 | `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: no-referrer` | `/images/*`·`/vendor/*`는 `public, max-age=3600`, HTML/JS/CSS는 `no-cache`, API는 `no-store` |
| 프록시·종료 처리 | `X-Forwarded-Proto: https` 감지, `SIGINT`/`SIGTERM` 안전 종료 | HTTPS 요청에는 세션 쿠키 `Secure` 자동 적용, 종료 시 SQLite 정상 닫기 |

#### 카카오 로그인(OAuth 2.0) 설정 방법
1. [Kakao Developers](https://developers.kakao.com)에서 애플리케이션을 생성하고 **앱 키 → REST API 키**를 복사합니다.
2. **제품 설정 → 카카오 로그인**을 **활성화(ON)**하고, **Redirect URI**에 `http://localhost:3000/api/auth/kakao/callback`과 `http://127.0.0.1:3000/api/auth/kakao/callback`(배포 도메인이 있으면 해당 도메인 포함)을 등록합니다. **동의항목**에서 `닉네임(profile_nickname)`을 설정합니다.
3. 프로젝트 루트에 `.env` 파일을 만들어 `KAKAO_REST_API_KEY=발급받은_REST_API_키`(Client Secret 사용 시 `KAKAO_CLIENT_SECRET=...` 추가)를 저장한 뒤 `npm start`로 재시작합니다. Cloudflare Workers 배포 시에는 `wrangler secret put KAKAO_REST_API_KEY`로 등록합니다.

로컬은 React, Node.js(`node:sqlite`), SQLite를 사용하고 공개 사이트는 React, Cloudflare Workers, D1에서 실행됩니다.

## 기능별 파일 찾기

브라우저에서 보이는 화면은 `public/features/`(공통 유틸은 `public/shared/`), 요청을 처리하고 DB를 읽고 쓰는 코드는 `worker/features/`에 있습니다. 두 폴더에서 **같은 파일명**을 한 쌍으로 찾으세요.

| 기능 | 화면 파일 | 서버 파일 | 주요 API | 사용하는 DB 테이블 |
|---|---|---|---|---|
| 카카오 OAuth 2.0 전용 로그인·닉네임 변경·로그아웃 | [accounts.js](public/features/accounts.js) | [accounts.js](worker/features/accounts.js) | `/api/auth/kakao/{start,callback}`, `/api/session`, `/api/session/{logout,nickname}` | `members`, `member_sessions`, `oauth_states`, `ownership_requests` |
| 가게 목록·동네와 업종 필터 | [shops.js](public/features/shops.js) | [shops.js](worker/features/shops.js) | `GET /api/shops` | `discoveries_shops`(주민 등록), `guest_shops`, `ownership_requests`, `shop_information`, `stamp_programs` |
| 가게 위치 지도·네이버/구글 지도 연결·주소 복사 | [shop-location.js](public/features/shop-location.js), [shop-location.js](public/shared/shop-location.js) | [shops.js](worker/features/shops.js) | `GET /api/shops` | 기존 `address`, `district` 사용 |
| 메인 지도 탭·가게 검색·목록과 지도 선택 연결 | [map-explorer.js](public/features/map-explorer.js) | [shops.js](worker/features/shops.js), [discoveries.js](worker/features/discoveries.js) | `GET /api/shops`, `GET /api/gems` | 기존 가게·추천·제보·제휴 데이터 사용 |
| 발견 피드·주소 검색 추천 등록·관심/방문 반응 | [discoveries.js](public/features/discoveries.js), [address-search.js](public/shared/address-search.js) | [discoveries.js](worker/features/discoveries.js) | `/api/gems`, `/api/gems/{post,remove,react}`, `/api/gems/shop/react` | `discoveries`, `discoveries_shops`, `discovery_reactions`, `proposals`, `access_reports`, `access_checks` |
| 방문 안내 FAQ | [discovery-guide.js](public/features/discovery-guide.js) | 기존 응답 재사용 | `GET /api/shops`, `GET /api/gems` | 새 테이블 없음 |
| 가게 소개·추천 요약·같은 동네 가게 연결 | [shop-guide.js](public/features/shop-guide.js) | 기존 응답 재사용 | `GET /api/shops`, `GET /api/gems` | 새 테이블 없음 |
| 가게 접근성 사진·현장 확인일·주민 확인 | [accessibility.js](public/features/accessibility.js), [visit-tools.js](public/features/visit-tools.js) | [accessibility.js](worker/features/accessibility.js) | `GET /api/gems/access/:shopId`, `GET /api/gems/access/mine`, `POST /api/gems/access`, `POST /api/gems/confirm` | `access_reports`, `access_checks` |
| 점주 연결 신청·운영자 데스크(승인/반려/해제·모더레이션) | [shop-claims.js](public/features/shop-claims.js) | [shop-claims.js](worker/features/shop-claims.js) | `/api/claims`, `/api/management/{session,login,logout,overview,claims,discoveries/delete,access/delete}` | `ownership_requests`, `admin_sessions`, `members`, `discoveries`, `access_reports` |
| 이웃가게 제휴 제안·수락·사용 실적 | [partnerships.js](public/features/partnerships.js) | [partnerships.js](worker/features/partnerships.js) | `/api/swaps`, `/api/swaps/:id/accept` | `proposals`, `visitor_coupons` |
| 손님별 쿠폰 발급·6자리 코드/QR 수령·직원 PIN/매장 사용 확인 | [coupons.js](public/features/coupons.js), [coupon-ticket.js](public/features/coupon-ticket.js), [coupon-scanner.js](public/features/coupon-scanner.js) | [coupons.js](worker/features/coupons.js) | `/api/coupons`, `/api/coupons/{issued,issue,claim,pin,redeem-pin,lookup,redeem}` | `proposals`, `visitor_coupons`, `shop_pins` |
| 가게별 다중 도장 적립·재방문 할인 | [stamp-wallet.js](public/features/stamp-wallet.js), [stamp-counter.js](public/features/stamp-counter.js) | [stamps.js](worker/features/stamps.js) | `/api/stamps`, `/api/stamps/{card,program,transaction}` | `stamp_programs`, `stamp_cards`, `stamp_transactions` |
| 내 활동·저장/방문 가게·내 추천·내 제보·쿠폰 | [activity-overview.js](public/features/activity-overview.js) | 기존 추천·접근성·쿠폰 기능 | `GET /api/gems`, `GET /api/gems/access/mine`, `GET /api/coupons` | `discovery_reactions`, `discoveries`, `access_reports`, `access_checks`, `visitor_coupons` |
| 단골 추천·현장 기록 참여 안내 | [participation.js](public/features/participation.js) | 기존 추천·제보 기능 재사용 | 추천 작성 또는 내 활동으로 이동 | 새 테이블 없음 |
| 주소·찾아가는 길·영업시간·전화·편의시설·메뉴·가격 | [shop-information.js](public/features/shop-information.js) | [shops.js](worker/features/shops.js) | `GET /api/shops`, `POST /api/shops/information` | `shop_information` |

예를 들어 **“매출 1건당 쿠폰이 1장씩만 발행되는지”** 확인하려면 점주 제휴 화면의 [partnerships.js](public/features/partnerships.js)에서 발행 폼을 찾습니다. 이 폼이 호출하는 `POST /api/coupons/issue`는 서버의 [coupons.js](worker/features/coupons.js)가 처리하며, 발행 가게·영수증 번호 조합의 매출당 1장 제한은 [0011_sales_based_coupons.sql](drizzle/0011_sales_based_coupons.sql)에서 확인할 수 있습니다.

## 실행과 연결을 담당하는 파일

- [public/index.html](public/index.html)이 파비콘·OG 메타태그·초기 로딩 화면과 React를 불러오고 [public/app.js](public/app.js)가 발견·지도·가는 길·가게 상세·내 활동 화면과 에디토리얼 푸터를 연결합니다.
- [public/shared/api.js](public/shared/api.js)는 같은 방의 API 요청을 보내며, `public/shared/`에는 주소 검색([address-search.js](public/shared/address-search.js)), QR 생성·파싱([coupon-qr.js](public/shared/coupon-qr.js)), 사진 처리([photos.js](public/shared/photos.js)), 위치 검색([shop-location.js](public/shared/shop-location.js)), 날짜 표시([dates.js](public/shared/dates.js)) 유틸이 있습니다.
- [worker/router.js](worker/router.js)는 `/healthz`, 정적 자산(보안·캐시 헤더 포함), API 요청 방식과 세션을 확인한 뒤 해당 기능의 서버 함수로 전달합니다. [worker/shared/http.js](worker/shared/http.js)에 공통 JSON 응답·보안 헤더·입력 검사 함수가 있습니다.
- [build.mjs](build.mjs)는 브라우저 파일과 서버 기능 파일들을 하나의 배포용 `dist/server/index.js`로 묶습니다. 수정할 파일은 `public/` 또는 `worker/` 안의 원본입니다.
- [server.mjs](server.mjs)는 로컬 Node.js 서버를 띄우고 SQLite를 연결합니다. [drizzle/](drizzle/)의 SQL(`0000`~`0015`, [drizzle/meta/_journal.json](drizzle/meta/_journal.json) 동기화)을 번호 순서대로 적용하고 이미 적용한 파일명은 `migrations`에 기록합니다.

## 주민과 점주

- **카카오 계정 전용 로그인**: 상단 **로그인** 버튼을 누르면 **카카오로 로그인(OAuth 2.0)**으로 접속합니다. 기존 원클릭 이웃 계정·로그인 키 전환(`/api/session/join`, `/api/session/login`)은 비활성화(`403`)되어 오로지 카카오 계정으로만 로그인할 수 있습니다. 처음 로그인하면 카카오 닉네임으로 계정이 생성되며, 같은 카카오 계정으로 다른 기기에서 로그인하면 보유 쿠폰함·단골 도장·추천글·점주 연결 상태가 그대로 이어집니다.
- **주소 검색으로 가게 추천하기**: 발견 피드의 **가게 추천하기**를 누르면 기존 가게 목록 드롭다운 대신 **카카오 우편번호(도로명·지번) 인라인 주소 검색**([address-search.js](public/shared/address-search.js), `t1.kakaocdn.net`)으로 가게 위치를 찾습니다. 주소를 선택하면 도로명 주소와 동네가 자동 입력되며, 외부 스크립트가 차단된 환경에서는 직접 입력으로 자동 전환됩니다. 입력한 `가게 이름 + 동네`가 이미 등록된 매장과 일치하면 중복 매장을 만들지 않고 기존 가게에 새 추천글이 자연스럽게 추가됩니다. 이미 보고 있는 가게에 추천을 남길 때는 가게 상세의 **이 가게 추천하기** 버튼을 사용합니다.
- **점주 연결 및 가게 정보 관리**: 가게 상세에서 **점주 연결 신청**을 제출하면 운영자 승인 후 해당 계정이 점주 권한을 얻습니다. 승인된 점주는 가게 상세나 지도 패널 홈의 **가게 정보 수정**에서 주소·찾아가는 길·영업시간·전화번호·편의시설·구조화된 메뉴/가격을 직접 수정할 수 있습니다. (저장된 영업시간 문장을 그대로 표시하며 자동 영업상태 계산은 제공하지 않습니다.)
- **제휴·쿠폰·도장 운영**: 두 점주가 같은 동네 또는 같은 생활권(광역시·시/군)의 다른 업종 가게끼리 제안·수락한 뒤, 발행 가게 점주가 **내 활동 → 내 제휴**에서 5,000원 이상 매출 1건당 옆가게 쿠폰(6자리 간편 코드·공유 링크·QR) 1장을 발행합니다. 사용처 점주는 **내 활동 → 매장 사용 확인**에서 4자리 매장 PIN을 설정해 손님 화면에서 바로 사용 확정하거나, 6자리 코드·QR 조회로 사용 처리합니다. 단골 도장은 제휴 여부와 무관하게 **내 활동 → 매장 도장 관리**에서 단독 운영(1회 1~10개 적립, 10개 보상 차감)할 수 있습니다.
- **접근성(가는 길)**: 현장 사진, 실제 현장 확인일, 등록일, 다른 주민의 최근 확인일을 구분합니다. 확인일이 없는 이전 제보는 미기록으로 표시합니다. 발견 피드에서 업종·동네·접근성 조건 필터와 관심순 정렬을 사용할 수 있으며, **가는 길** 탭은 기본 가게뿐 아니라 주민이 새로 등록한 모든 가게를 함께 표시합니다.

## 운영자 데스크 (`?manage=1`)

사이트 주소에 `?manage=1`을 붙이거나 하단 푸터의 **운영자 관리** 링크로 이동합니다(별도 공유 공간이면 기존 `#room=...` 부분 유지).

- **인증 방식**: 비공개 64자 운영자 키로 로그인하면 서버가 SHA-256 해시를 검증한 뒤 7일 유효 `HttpOnly` 세션 쿠키(`gem_admin`, [0013_admin_sessions.sql](drizzle/0013_admin_sessions.sql))를 발급합니다. 로컬 실행 시 `GEM_ADMIN_KEY` 환경변수가 없으면 `server.mjs`가 `data/admin-key.txt`에 키를 자동 생성합니다(저장소에는 커밋하지 않음).
- **관리 기능**: 공간 요약 KPI(승인 대기·승인 점주·추천글·접근성 제보·쿠폰 현황) 조회, 점주 연결 신청 **승인·반려**, 기존 승인 점주 **승인 해제(`revoked`)**, 부적절한 **주민 추천글 삭제** 및 **접근성 제보 삭제**(연관 확인 기록 포함 정리).
- 점주 신청과 승인은 카카오 인증이나 자동 사업자 인증을 제공하지 않으며, 운영자가 매장 방문 또는 독립 연락처로 소유를 확인한 뒤 승인합니다.

## 화면 디자인 수정

발견 첫 화면은 오프화이트 마스트헤드([discovery-cover.js](public/features/discovery-cover.js)) 아래 바로 직선형 카테고리 탭·필터와 4열 에디토리얼 가게 갤러리([discoveries.js](public/features/discoveries.js))가 이어지도록 구성합니다. 스타일은 [index.html](public/index.html)에서 **4개 계층 파일**([tokens.css](public/styles/tokens.css), [layout.css](public/styles/layout.css), [pages.css](public/styles/pages.css), [coupons.css](public/styles/coupons.css))로 통합 로드하며 `!important` 없이 오프화이트·딥 차콜·테라코타(쿠폰)·슬레이트(접근성) 팔레트와 고딕 타이포그래피, 통합 SVG 하단 탭바를 적용합니다.

- [discovery-cover.js](public/features/discovery-cover.js)에서 상단 검색 마스트헤드를, [discoveries.js](public/features/discoveries.js)에서 필터·정렬, 주소 검색 추천 폼, 가게 추천 카드 갤러리를 수정합니다.
- [editorial-motion.js](public/features/editorial-motion.js)와 [pages.css](public/styles/pages.css)는 스크롤 리빌과 사진 인터랙션을 담당합니다.
- [map-explorer.js](public/features/map-explorer.js)는 지도 목록과 상세창에 가게 사진을 표시합니다. 기본 가게 사진의 출처와 촬영 시기는 [shops.json](worker/shops.json)에 있습니다.
- [visit-tools.js](public/features/visit-tools.js)에서 가는 길의 전체 등록 가게 카드를 수정합니다. 실제 쿠폰 발급과 사용 확인은 [worker/features/coupons.js](worker/features/coupons.js)에서 처리합니다.

## 위치 지도

메인 메뉴의 **지도**는 검색/목록+지도 배치를 참고한 탐색 화면입니다. PC는 왼쪽 검색·가게 목록과 오른쪽 큰 지도를 함께 표시하고, 모바일은 검색·지도·선택 가게·목록 순서로 보여줍니다. 목록을 누르면 해당 가게 주소 또는 동네로 지도가 바뀌고, 별도의 '전체 상세'로 추천·입구·쿠폰 화면을 엽니다.

[map-explorer.js](public/features/map-explorer.js)가 화면과 검색 상태를, [pages.css](public/styles/pages.css)가 배치를 담당합니다. 검색 대상은 숨은 보석에 등록된 가게이며 네이버 전체 장소 검색을 연동한 것은 아닙니다. 가게 이름, 동네, 주소, 소개와 추천글로 검색하며 결과가 없으면 빈 상태를 표시합니다. Google 공개 지도 iframe과 기존 위치 검색 규칙을 재사용하며 임의의 가게 좌표나 다중 핀을 생성하지 않습니다.

가게 상세의 '위치 보기'를 누르면 지도 구역으로 이동합니다. [shop-location.js](public/features/shop-location.js)는 Google 공개 지도를 iframe으로 표시하고, 네이버 지도·구글 지도 검색 및 주소 복사를 제공합니다. 검색어/URL 구성은 [public/shared/shop-location.js](public/shared/shop-location.js)에서 관리합니다.

- 등록된 주소를 검색어로 사용하며 외부 지도와 화면 내 지도가 같은 검색어를 사용합니다. 주소를 별도로 지오코딩하거나 검증한 것은 아닙니다.
- '(시연용)' 등 예시 표기가 포함된 주소는 정확한 매장 핀으로 표시하지 않고 동네 주변 지도로 구분합니다. 상세 주소가 없으면 등록된 동네로 검색합니다.
- 현재 위치 권한을 요청하지 않습니다. 지도 API 키나 결제 설정을 추가하지 않았으며, 외부 지도의 로딩이 막힌 환경에서도 지도 검색 버튼과 주소는 사용할 수 있습니다.
- 구글 지도 검색 링크는 [Maps URLs 형식](https://developers.google.com/maps/documentation/urls/get-started)을 사용합니다.

## 기능 구성과 검증

메인은 **숨은 보석**(가게 발견·주소 검색 추천·검색·지도·상세), 서브는 **옆가게**(교차 방문 쿠폰: 4자리 매장 PIN·6자리 코드·QR · 다중 재방문 도장)와 **배리어프리**(가는 길), 그리고 **운영자 데스크**(`?manage=1`)입니다. 세부 기능 명세는 [개발계획서_기능목록.txt](개발계획서_기능목록.txt)에도 동기화되어 있습니다. 독립 커뮤니티 메뉴·게시판은 범위에서 제외하며, 기존 DB 호환을 위해 과거 마이그레이션 테이블(`threads`, `replies`, `guest_shops`)은 파괴적으로 삭제하지 않고 보존합니다.

- **배리어프리**: 등록된 전체 가게의 현장 기록 유무·확인 날짜, 휠체어·경사로·유아차 조건 필터, 카드별 매장 주차 안내를 제공합니다. 제보 항목은 휠체어, 문턱/계단, 유아차, 주문 방식에 더해 경사로, 출입문 종류, 층간 이동, 장애인 화장실, 장애인 주차구역, 직접 측정한 문 통과 폭(cm), 오는 길 구간 장애물 메모를 지원합니다. 서버는 선택값·측정값·문턱/경사로 모순·확인 날짜·사진을 검증하며, 실제 현장 확인 날짜가 최근인 제보를 우선 표시하고 90일이 지난 기록에는 재확인을 권합니다.
- **자동 검증 (`npm test`)**: [tests/accessibility.test.mjs](tests/accessibility.test.mjs)(3개)와 [tests/coupons.test.mjs](tests/coupons.test.mjs)(18개) 총 **21개 테스트**를 통해 접근성 추가 시설·모순 차단·확인일 우선, 주소 기반 신규 등록 및 기존 가게 중복 추천 연결, 5,000원 기준 매출당 1장 옆가게 쿠폰·생활권 매칭·단일 사용, 6자리 간편 코드·4자리 매장 PIN 확인 및 5회 오입력 잠금, 1~10개 다중 도장 적립·10개 사용, 구조화 메뉴 저장, 통합 CSS `!important` 금지, 운영자 데스크 세션·승인/해제·모더레이션·로그아웃, 그리고 **카카오 OAuth 2.0 인가·CSRF/재사용 방어·재로그인·비회원 로그인 API 차단(403)**을 검증합니다.

## 프로젝트 산출물 및 문서

| 산출물 | 경로 | 설명 |
|---|---|---|
| DB ERD 문서 · 다이어그램 | [docs/DB_ERD.md](docs/DB_ERD.md), [docs/db-erd.png](docs/db-erd.png) | `drizzle/0000`~`0015` 기반 활성 18 테이블 Crow's Foot ERD · Mermaid `erDiagram` · 무결성 제약 명세 |
| 프로젝트 발표 자료 | [presentation/숨은보석_프로젝트_발표자료.pptx](presentation/%EC%88%A8%EC%9D%80%EB%B3%B4%EC%84%9D_%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8_%EB%B0%9C%ED%91%9C%EC%9E%90%EB%A3%8C.pptx) | 중복 슬라이드를 제거·병합해 핵심 흐름으로 압축한 **25슬라이드** 발표 자료 (4인 팀 · 최신 Crow's Foot ERD 반영) |
| 프로젝트 발표 대본 | [presentation/발표_대본.md](presentation/%EB%B0%9C%ED%91%9C_%EB%8C%80%EB%B3%B8.md) | 25슬라이드 1:1 매칭 구어체 대본(11~12분) · 4인 파트 배분표 · 53초 시연 영상 실시간 내레이션 큐 · 예상 Q&A 6종 |
| 화면 시연 영상 | [demo-video/hidden-gem-demo.mp4](demo-video/hidden-gem-demo.mp4) | 카카오 로그인 → 발견·주소 검색 → 지도·배리어프리 → 4자리 PIN 쿠폰 → 다중 도장 → 운영자 데스크 53초 FHD(1920×1080 · 60fps) 데모 |
| 기능 상세 명세서 | [개발계획서_기능목록.txt](%EA%B0%9C%EB%B0%9C%EA%B3%84%ED%9A%8D%EC%84%9C_%EA%B8%B0%EB%8A%A5%EB%AA%A9%EB%A1%9D.txt) | 최신 구현(카카오 OAuth 2.0, 4자리 매장 PIN, 다중 도장, 운영자 데스크)과 동기화된 기능 명세 |

