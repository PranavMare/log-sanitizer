import { Navbar } from '@/components/Navbar';
import { SanitizerWorkspace } from '@/components/SanitizerWorkspace';
import { TrustSection } from '@/components/TrustSection';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Navbar />
      <main>
        <SanitizerWorkspace />
        <TrustSection />
      </main>
    </div>
  );
}
