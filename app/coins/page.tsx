import { redirect } from "next/navigation";
import { currentUser } from "../api/auth/session";
import { CoinPage } from "@/components/coin/CoinPage";

export default async function Coins() {
  if (!(await currentUser())) redirect("/login");
  return <CoinPage />;
}
