import { notFound } from "next/navigation";
import { PlaceDetail } from "@/components/report/PlaceDetail";
import { getPlace } from "@/lib/places";

export default async function PlacePage({ params }: { params: Promise<{ id: string }> }) {
  const place = getPlace((await params).id);
  if (!place) notFound();
  return <PlaceDetail place={place} />;
}
