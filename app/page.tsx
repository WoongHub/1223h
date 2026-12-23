import { currentUser } from "./api/auth/session";
import { MapScreen } from "@/components/map/MapScreen";

export default async function Home() {
  return <MapScreen user={await currentUser()} />;
}
