# 숨은 보석 (Hidden Gem) — DB ERD 및 스키마 명세

SQLite (로컬 Node.js 22 `node:sqlite`) 및 Cloudflare D1 (프로덕션) 데이터베이스의 전체 엔티티-관계도(ERD)와 무결성 제약 명세입니다.  
모든 테이블·컬럼·외래키·유니크 인덱스는 [`drizzle/0000_swaps.sql`](../drizzle/0000_swaps.sql) ~ [`drizzle/0015_kakao_auth.sql`](../drizzle/0015_kakao_auth.sql) (총 **16개 순차 마이그레이션**, [`drizzle/meta/_journal.json`](../drizzle/meta/_journal.json) 동기화) 기준으로 100% 일치합니다.

- **전체 테이블**: 총 **21개** (핵심 활성 테이블 **18개** + 하위 호환 보존 테이블 **3개**: `guest_shops`, `threads`, `replies`) + 로컬 마이그레이션 이력 테이블 `migrations`
- **4대 핵심 도메인**:
  1. **인증 · 점주 · 운영자 (5)**: `members`, `member_sessions`, `oauth_states`, `ownership_requests`, `admin_sessions`
  2. **옆가게 제휴 · 쿠폰 · 매장 PIN (4)**: `proposals`, `visitor_coupons`, `shop_pins`, `practice_coupons`
  3. **단골 재방문 다중 도장 (3)**: `stamp_programs`, `stamp_cards`, `stamp_transactions`
  4. **가게 · 이웃 추천 · 배리어프리 (6)**: `discoveries_shops`, `shop_information`, `discoveries`, `discovery_reactions`, `access_reports`, `access_checks`

---

## 1. 시각적 DB ERD (Crow's Foot)

![숨은 보석 DB ERD](db-erd.png)

---

## 2. 인터랙티브 ERD (Mermaid `erDiagram`)

```mermaid
erDiagram
    %% ===== 1. 인증 · 점주 · 운영자 =====
    members {
        TEXT id PK
        TEXT nickname "NOT NULL"
        TEXT recovery_hash UK "NOT NULL"
        TEXT kakao_id UK "부분 UNIQUE (0015)"
    }
    member_sessions {
        TEXT digest PK
        TEXT member_id FK "NOT NULL"
        TEXT expires_at "NOT NULL"
    }
    oauth_states {
        TEXT state PK
        TEXT member_id FK "NULL"
        TEXT return_to "NOT NULL DEFAULT '/'"
        TEXT expires_at "NOT NULL"
    }
    ownership_requests {
        INTEGER id PK
        TEXT room "NOT NULL"
        INTEGER shop_id "NOT NULL"
        TEXT member_id FK "NOT NULL"
        TEXT benefit "NOT NULL"
        TEXT status "NOT NULL DEFAULT 'pending'"
        TEXT created_at "NOT NULL"
    }
    admin_sessions {
        TEXT digest PK
        TEXT expires_at "NOT NULL"
    }

    %% ===== 2. 옆가게 제휴 · 쿠폰 · 매장 PIN =====
    proposals {
        INTEGER id PK
        TEXT room "NOT NULL"
        INTEGER sender "NOT NULL"
        INTEGER receiver "NOT NULL"
        TEXT message "NOT NULL"
        TEXT status "NOT NULL DEFAULT 'pending'"
        TEXT code_a "NULL"
        TEXT code_b "NULL"
        INTEGER used_a "NOT NULL DEFAULT 0"
        INTEGER used_b "NOT NULL DEFAULT 0"
    }
    visitor_coupons {
        INTEGER id PK
        TEXT room "NOT NULL"
        INTEGER proposal_id FK "NOT NULL"
        TEXT member_id FK "NULL (수령 손님)"
        TEXT issued_by FK "NULL (발행 점주)"
        INTEGER issuer_shop "NULL"
        INTEGER target_shop "NOT NULL"
        TEXT code UK "NOT NULL (G-...)"
        TEXT short_code UK "6자리 간편 코드 (0014)"
        TEXT benefit "NOT NULL"
        TEXT purchase_ref UK "영수증당 1장 (0011)"
        INTEGER issuer_purchase "NULL"
        INTEGER purchase_amount "NULL"
        INTEGER discount_amount "NULL"
        INTEGER pin_attempts "NOT NULL DEFAULT 0 (5회 잠금)"
        TEXT issuer_name "NULL"
        TEXT target_name "NULL"
        TEXT issued_at "NOT NULL"
        TEXT expires_at "NULL"
        TEXT used_at "NULL"
    }
    shop_pins {
        TEXT room PK
        INTEGER shop_id PK
        TEXT pin_hash "Salted SHA-256 (0014)"
        TEXT updated_at "NOT NULL"
    }
    practice_coupons {
        TEXT code PK
        TEXT request_id UK "NOT NULL"
        INTEGER issuer_shop "NOT NULL"
        INTEGER target_shop "NOT NULL"
        INTEGER issuer_purchase "NOT NULL"
        INTEGER face_amount "NOT NULL"
        TEXT issued_at "NOT NULL"
        TEXT expires_at "NOT NULL"
        TEXT used_at "NULL"
        INTEGER purchase_amount "NULL"
        INTEGER discount_amount "NULL"
    }

    %% ===== 3. 단골 재방문 다중 도장 =====
    stamp_programs {
        TEXT room PK
        INTEGER shop_id PK
        TEXT benefit "NOT NULL"
    }
    stamp_cards {
        TEXT code PK
        TEXT room UK "NOT NULL"
        INTEGER shop_id UK "NOT NULL"
        TEXT member_id FK "NOT NULL"
    }
    stamp_transactions {
        TEXT room PK
        INTEGER shop_id PK
        TEXT purchase_ref PK
        TEXT card_code FK "NOT NULL"
        INTEGER delta "CHECK(1..10 OR -10)"
        TEXT benefit "NOT NULL"
        TEXT created_at "NOT NULL"
    }

    %% ===== 4. 가게 · 이웃 추천 · 배리어프리 =====
    discoveries_shops {
        INTEGER id PK
        TEXT room UK "NOT NULL"
        TEXT name UK "NOT NULL"
        TEXT district UK "NOT NULL"
        TEXT category "NOT NULL"
        TEXT address "NOT NULL"
    }
    shop_information {
        TEXT room PK
        INTEGER shop_id PK
        TEXT details "JSON (운영정보·구조화 메뉴)"
        TEXT updated_at "NOT NULL"
    }
    discoveries {
        INTEGER id PK
        TEXT room "NOT NULL"
        TEXT author "NOT NULL"
        TEXT nickname "NOT NULL"
        INTEGER shop_id "NOT NULL"
        TEXT headline "NOT NULL"
        TEXT reason "NOT NULL"
        TEXT photo "NOT NULL"
        INTEGER owner_post "NOT NULL DEFAULT 0"
        TEXT created_at "NOT NULL"
    }
    discovery_reactions {
        TEXT room PK
        INTEGER post_id PK
        TEXT actor PK
        TEXT kind PK
        INTEGER shop_id "NOT NULL"
        TEXT created_at "NOT NULL"
    }
    access_reports {
        INTEGER id PK
        TEXT room "NOT NULL"
        INTEGER shop_id "NOT NULL"
        TEXT device "NOT NULL"
        TEXT details "JSON (접근성 항목)"
        TEXT photo "NOT NULL"
        TEXT observed_on "실제 현장 확인일"
        TEXT created_at "NOT NULL"
    }
    access_checks {
        INTEGER report_id PK,FK
        TEXT device PK
        TEXT checked_at "NULL"
    }

    %% ===== SQL 외래키(FK) 관계 (실선) =====
    members ||--o{ member_sessions : "member_id"
    members ||--o{ oauth_states : "member_id"
    members ||--o{ ownership_requests : "member_id"
    members ||--o{ visitor_coupons : "member_id / issued_by"
    members ||--o{ stamp_cards : "member_id"
    proposals ||--o{ visitor_coupons : "proposal_id"
    stamp_cards ||--o{ stamp_transactions : "card_code"
    access_reports ||--o{ access_checks : "report_id"

    %% ===== 논리 참조 관계 (점선) =====
    stamp_programs ||..o{ stamp_cards : "room, shop_id"
    discoveries_shops ||..o| shop_information : "room, shop_id"
    discoveries ||..o{ discovery_reactions : "post_id"
```

---

## 3. 도메인별 테이블 및 무결성 제약 요약

### 3-1. 인증 · 점주 · 운영자 (5개 테이블)

| 테이블 | 기본키 (PK) | 외래키 (FK) | 주요 유니크·보안 제약 |
|---|---|---|---|
| `members` | `id` | — | `UNIQUE(recovery_hash)`, 부분 유니크 `members_kakao_id(kakao_id) WHERE kakao_id IS NOT NULL` (`0015`) |
| `member_sessions` | `digest` | `member_id → members(id)` | 30일 `HttpOnly; SameSite=Strict` 세션 토큰의 SHA-256 해시만 저장 |
| `oauth_states` | `state` | `member_id → members(id)` | 카카오 OAuth 2.0 CSRF `state` 일회용 검증(콜백 시 즉시 삭제, 10분 만료) (`0015`) |
| `ownership_requests` | `id` | `member_id → members(id)` | 부분 유니크 3종: `approved_shop(room, shop_id)`, `approved_member(room, member_id)`, `claim_in_progress(room, shop_id, member_id)` |
| `admin_sessions` | `digest` | — | 운영자 데스크(`?manage=1`) 7일 `HttpOnly` 쿠키(`gem_admin`) 해시 저장 (`0013`) |

### 3-2. 옆가게 제휴 · 쿠폰 · 매장 PIN (4개 테이블)

| 테이블 | 기본키 (PK) | 외래키 (FK) | 주요 유니크·CHECK 제약 |
|---|---|---|---|
| `proposals` | `id` | — | `open_pair(room, min(sender,receiver), max(sender,receiver)) WHERE status <> 'completed'` 로 중복 진행 제휴 차단 |
| `visitor_coupons` | `id` | `proposal_id → proposals(id)`<br>`member_id → members(id)`<br>`issued_by → members(id)` | `UNIQUE(code)`, 부분 유니크 `visitor_coupons_short_code_unique(room, short_code)`, 부분 유니크 `visitor_coupons_sale_unique(room, issuer_shop, purchase_ref)` (매출 영수증 1건당 1장 강제), 결제·할인액 범위 `CHECK`, `pin_attempts` 5회 오입력 잠금(`429`), 원자적 `UPDATE ... WHERE used_at IS NULL` |
| `shop_pins` | `(room, shop_id)` | — | 직원 확인용 4자리 매장 PIN을 솔트 적용 SHA-256 해시(`pin_hash`)로만 저장 (`0014`) |
| `practice_coupons` | `code` | — | `UNIQUE(request_id)`, `CHECK(target_shop != issuer_shop)`, 할인액 `<= min(face_amount, purchase_amount)` (`0010`, 실제 제휴 실적과 격리) |

### 3-3. 단골 재방문 다중 도장 (3개 테이블)

| 테이블 | 기본키 (PK) | 외래키 (FK) | 주요 유니크·CHECK 제약 |
|---|---|---|---|
| `stamp_programs` | `(room, shop_id)` | — | 매장별 도장 10개 달성 시 보상 혜택 문구 저장 (`0007`) |
| `stamp_cards` | `code` | `member_id → members(id)` | `UNIQUE(room, member_id, shop_id)` — 회원×매장당 12자리 도장 카드 1장 고정 |
| `stamp_transactions` | `(room, shop_id, purchase_ref)` | `card_code → stamp_cards(code)` | `CHECK((delta BETWEEN 1 AND 10) OR delta = -10)` (`0012`), 영수증 번호 복합 PK로 중복 적립 멱등성 보장, 보유 잔액은 원장 합계 `SUM(delta)`로 계산 |

### 3-4. 가게 · 이웃 추천 · 배리어프리 (6개 테이블)

| 테이블 | 기본키 (PK) | 외래키 (FK) | 주요 유니크·도메인 규칙 |
|---|---|---|---|
| `discoveries_shops` | `id` | — | `UNIQUE(room, name, district)` — 주소 검색 신규 등록 시 기존 매장과 자동 연결 (기본 카탈로그 7곳 `worker/shops.json`과 통합 조회) |
| `shop_information` | `(room, shop_id)` | — | 승인 점주가 수정한 주소·찾아가는 길·영업시간·전화·편의시설·구조화 메뉴/가격 JSON (`0003`) |
| `discoveries` | `id` | — | 주민 추천글 원문 보존 (`owner_post`로 공개 소개와 주민 추천 구분), 인덱스 `discovery_room(room, id)` |
| `discovery_reactions` | `(room, post_id, actor, kind)` | — | 가보고 싶어요(`want`)·가봤어요(`visited`) 중복 반응 방지 및 가게별 고유 계정 집계 |
| `access_reports` | `id` | — | 현장 입구 사진·접근성 세부 JSON·실제 현장 확인일(`observed_on`) 저장, 문턱/경사로 모순 입력 서버 차단 |
| `access_checks` | `(report_id, device)` | `report_id → access_reports(id)` | 타인 제보 현장 재확인(`checked_at`) 1회 제한 |

### 3-5. 하위 호환 보존 테이블 및 런타임 테이블

| 테이블 | 마이그레이션 | 비고 |
|---|---|---|
| `guest_shops` | `0000` | 초기 게스트 가게 스키마 호환 보존 (읽기/호환용) |
| `threads`, `replies` | `0001`, `0002` | 독립 게시판은 서비스 범위에서 제외되었으나 기존 DB 호환을 위해 파괴적 삭제 없이 보존 (`replies.thread_id → threads.id`) |
| `migrations` | `server.mjs` | 로컬 SQLite 기동 시 `drizzle/0000`~`0015` 적용 이력 자동 기록 |
