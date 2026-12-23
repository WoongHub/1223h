import Image from "next/image";
import Link from "next/link";
import logo from "./walking-h.png";

const messages = {
  setup: "카카오 로그인 설정이 필요합니다.",
  cancelled: "로그인을 취소했습니다.",
  failed: "로그인에 실패했습니다. 다시 시도해 주세요.",
};

export default async function Login({searchParams}: {
  searchParams: Promise<{error?: string; from?: string}>
}) {
  const {error, from} = await searchParams;
  const back = typeof from === "string" && /^\/(place|report)\/[a-z0-9-]+$/.test(from) ? from : "/";
  const message = error && Object.hasOwn(messages, error) ? messages[error as keyof typeof messages] : null;
  return (
    <main style={{height:"100%", display:"grid", placeContent:"center", background:"white"}}>
      <Link href={back} replace aria-label="뒤로 가기" className="back"
        style={{position:"absolute", top:"max(12px, env(safe-area-inset-top))", left:8, justifyContent:"center"}}>
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Link>
      <Image
        src={logo}
        alt="헛걸음"
        loading="eager"
        sizes="(max-width: 400px) 60vw, 240px"
        style={{ width: "min(240px, 60vw)", height: "auto", justifySelf: "center", marginBottom: 32 }}
      />
      <form action="/api/auth/kakao/start"><button type="submit" style={{border:0,display:"flex", alignItems:"center", justifyContent:"center", gap:10, width:"min(320px, 84vw)", height:50, background:"#FEE500", color:"#191919", borderRadius:10, fontWeight:600}}>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20">
          <path d="M10 2C5 2 1 5.1 1 9c0 2.5 1.7 4.7 4.4 6L4.3 18.5 9 16h1c5 0 9-3.1 9-7s-4-7-9-7Z"/>
        </svg>
        카카오 로그인
      </button></form>
      {message && <p role="alert" style={{textAlign:"center", marginTop:16, fontSize:14}}>{message}</p>}
    </main>
  );
}
