import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Landing } from "@/components/common/landing";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <Landing
      cta={
        <Button asChild size="lg" className="h-11 rounded-xl px-5 text-[15px]">
          <Link href="/dashboard">
            Open FocusFlow
            <ArrowRight />
          </Link>
        </Button>
      }
    />
  );
}
