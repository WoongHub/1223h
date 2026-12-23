# 대학생 지도

한 명이 헛걸음하면, 나머지는 안 해도 되는 지도

## 실행하기

Node.js 20.9 이상이 필요합니다.

```bash
git pull
npm install
cp .env.example .env.local
npm run dev
```

http://localhost:3000 을 엽니다. 카카오 키가 없어도 임시 지도로 돌아갑니다.

## 키 넣기

- **카카오맵:** `.env.local`의 `NEXT_PUBLIC_KAKAO_MAP_KEY`에 JavaScript 키를 넣고 `npm run dev`를 다시 실행합니다. 카카오 앱의 JavaScript SDK 도메인에 `http://localhost:3000`과 배포 주소를 등록해야 합니다.
- **Supabase:** `supabase/schema.sql`을 SQL Editor에서 실행한 뒤 `lib/reports.ts`를 연결합니다. 연결하기 전에는 제보가 새로고침하면 사라지고 다른 사람에게 보이지 않습니다.
- **Vercel:** `.env.local`과 같은 값을 프로젝트 환경변수에도 넣습니다.

역할, 폴더, 데이터 규칙은 [AGENTS.md](AGENTS.md)에 있습니다.
