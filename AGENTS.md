# 대학생 지도 (헛걸음 지도)

한 명이 헛걸음하면 나머지는 안 해도 되는 지도. 가본 학생이 장소의 상태(이용 불가, 재료 소진, 혼잡도)를 제보하면 지도 핀으로 보인다.
하루짜리 해커톤 프로젝트이며 3명이 각자 LLM으로 코딩한다. 답변과 화면 문구는 한국어로 쓴다.

## 꼭 지킬 것

- **맡은 폴더 밖의 파일은 고치지 않는다.** 필요하면 고치지 말고 사용자에게 알린다.
- **`lib/types.ts`의 이름과 형식을 바꾸지 않는다.** 새로 만들지도 말고 이것을 가져다 쓴다.
- 상태의 이름, 색, 만료 규칙은 `lib/status.ts`에만 둔다. 다른 파일에 색이나 문구를 다시 적지 않는다.
- 화면은 제보를 `lib/useReports.ts`와 `lib/reports.ts`로만 읽고 쓴다. 화면에서 Supabase를 직접 부르지 않는다.
- 키는 `.env.local`에만 넣는다. 코드나 커밋에 넣지 않는다.
- 라이브러리를 새로 설치하기 전에 사용자에게 묻는다.

## 역할과 폴더

| 담당 | 할 일 | 폴더 |
|---|---|---|
| 지웅 | 지도, 핀, 장소 검색, 배포 | `app/`, `components/map/` |
| 팀원 1 | 장소 상세, 제보 화면, 닉네임 | `components/report/` |
| 팀원 2 | Supabase 연결, 만료, 위치 확인, 예시 데이터 | `lib/`, `supabase/` |

## 규칙

- 이용 불가·재료 소진: 그날 자정(한국 시간)에 사라진다.
- 혼잡도(여유·보통·혼잡): 30분 뒤에 사라진다.
- 장소 100m 안에 있고 GPS 오차가 100m 이내일 때만 제보할 수 있다. 숫자는 `lib/geo.ts`에만 둔다.
- 로그인은 없고 닉네임(12자까지)만 받는다.
- 로그인한 사람이 제보하면 10코인을 받는다. 같은 장소는 30분에 한 번만 받는다. 코인 화면은 `components/coin/`, 조회는 `app/api/coins/store.ts`, 지급은 `supabase/schema.sql`의 `add_report`에 있다.
- 첫 로그인 때 30코인을 준다. "상황 요청"은 30코인이고, 요청된 곳에 제보한 첫 회원은 15코인을 더 받는다. 30분 안에 답이 없거나 취소하면 돌려준다. 숫자는 `lib/coins.ts`, 저장은 `app/api/requests/store.ts`, 차감·보상·환불은 `supabase/03_requests.sql`에 있다.
- "헛걸음 방지"를 켠 장소에 제보가 올라오면 폰 알림을 보낸다. 화면은 `components/push/`, 저장과 전송은 `app/api/push/`, 받는 쪽은 `public/sw.js`에 있다.
- 택시팟은 이번에 만들지 않는다.

## 올리기 전에

`npm run lint`와 `npm run build`가 통과해야 한다. 작업 전 `git pull`, 끝나면 작게 자주 push.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
