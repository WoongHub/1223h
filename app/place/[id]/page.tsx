import { notFound } from "next/navigation";
import { PlaceAccess } from "@/components/map/PlaceAccess";
import { getPlace } from "@/lib/places";

export default async function PlacePage({ params }: { params: Promise<{ id: string }> }) {
  const place = getPlace((await params).id);
  if (!place) notFound();
  return <PlaceAccess place={place} />;
}
