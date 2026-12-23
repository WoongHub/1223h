import { redirect } from "next/navigation";
import { currentUser } from "../api/auth/session";
import { CreditHistory } from "./CreditHistory";

export default async function Coins() {
  if (!(await currentUser())) redirect("/login");
  return <CreditHistory />;
}
