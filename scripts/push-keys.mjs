// 알림용 키를 만들어 .env.local 에 넣는다. 값은 화면에 보여주지 않는다. 사용법: node scripts/push-keys.mjs
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { generateVAPIDKeys } from "web-push";

const file = ".env.local";
const current = existsSync(file) ? readFileSync(file, "utf8") : "";
if (/^(NEXT_PUBLIC_VAPID_PUBLIC_KEY|VAPID_PRIVATE_KEY)=\S/m.test(current)) {
  console.log("이미 알림 키가 있어요. 바꾸면 기존 알림이 끊기므로 그대로 둡니다.");
} else {
  const { publicKey, privateKey } = generateVAPIDKeys();
  appendFileSync(
    file,
    `${current && !current.endsWith("\n") ? "\n" : ""}NEXT_PUBLIC_VAPID_PUBLIC_KEY=${publicKey}\nVAPID_PRIVATE_KEY=${privateKey}\n`,
  );
  console.log("알림 키 2개를 .env.local 에 넣었어요.");
}
