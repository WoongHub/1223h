import { notFound } from "next/navigation";
import { ReportForm } from "@/components/report/ReportForm";
import { getPlace } from "@/lib/places";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const place = getPlace((await params).id);
  if (!place) notFound();
  return <ReportForm place={place} />;
}
