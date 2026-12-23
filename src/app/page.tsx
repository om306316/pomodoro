import { Landing } from "@/components/common/landing";
import { EmulatorBadge } from "@/features/auth/emulator-badge";
import { LandingAuthCta } from "@/features/auth/landing-auth-cta";

export default function HomePage() {
  return (
    <>
      <EmulatorBadge className="relative z-10" />
      <Landing cta={<LandingAuthCta />} />
    </>
  );
}
