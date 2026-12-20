
'use client';

import { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { Header } from './Header';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  
  // Custom shell for dashboards and landing pages
  const isDashboard = pathname.startsWith('/admin') || pathname.startsWith('/candidate');
  const isLanding = pathname === '/' || pathname === '/apply' || pathname.startsWith('/apply/form');

  if (isDashboard) {
    return <>{children}</>;
  }

  // Hides standard UI elements for pure landing/application experience
  return (
    <>
      {!isLanding && <Header />}
      <main className={!isLanding ? "container mx-auto flex-1 px-4 py-8 mb-20 md:mb-0" : ""}>
          {children}
      </main>
      {!isLanding && <Navbar />}
      {!isLanding && (
        <div className="hidden md:block">
          <Footer />
        </div>
      )}
    </>
  );
}
