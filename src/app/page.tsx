import { PrmsApp } from "@/components/PrmsApp";
import { getServerSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const initialUser = getServerSession();
  return <PrmsApp initialUser={initialUser} />;
}
