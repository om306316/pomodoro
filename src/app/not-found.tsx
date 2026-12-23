import { Compass } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="relative grid min-h-dvh place-items-center px-5">
      <div className="app-backdrop" aria-hidden="true" />
      <EmptyState
        className="w-full max-w-lg"
        icon={Compass}
        title="Lost in thought?"
        description="This page doesn't exist. Let's get you back to your focus."
        action={
          <Button asChild>
            <Link href="/dashboard">Back to dashboard</Link>
          </Button>
        }
      />
    </div>
  );
}
