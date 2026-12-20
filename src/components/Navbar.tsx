
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, ShoppingCart, Settings, QrCode, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useCart } from '@/hooks/useCart';
import { Badge } from '@/components/ui/badge';
import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';

export function Navbar() {
  const pathname = usePathname();
  const { cartItems, isClientReady } = useCart();
  const { currentUser } = useAuth();
  const [isMounted, setIsMounted] = useState(false);
  const [isAdminRoute, setIsAdminRoute] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    setIsAdminRoute(pathname.startsWith('/admin'));
  }, [pathname]);

  const currentItemCount = isMounted && isClientReady
    ? cartItems.reduce((count, item) => count + item.quantity, 0)
    : 0;
  
  const navItems = [
    { href: '/', label: 'Home', icon: Home },
    { href: '/cart', label: 'Cart', icon: ShoppingCart, badge: currentItemCount },
    { href: currentUser ? '/settings' : '/login', label: 'Business', icon: currentUser ? Settings : User },
    { href: currentUser ? '/qr-card' : '/login', label: 'Share', icon: QrCode },
  ];

  if (!isMounted || isAdminRoute) {
    return null;
  }

  // This navbar is intended for mobile only, so it will be fixed to the bottom.
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t bg-background/95 backdrop-blur md:hidden">
      <div className="container mx-auto grid grid-cols-4 items-center gap-1 p-1">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={cn(
                'relative flex flex-col items-center justify-center rounded-md px-1 py-2 text-xs font-medium transition-colors mobile-nav-item',
                isActive ? 'text-primary' : 'text-foreground/60 hover:text-primary'
              )}
            >
              <item.icon className="h-6 w-6" />
              <span className="mt-1">{item.label}</span>
               {item.badge && item.badge > 0 && (
                <Badge
                  variant="destructive"
                  className="absolute top-0.5 right-1.5 h-4 min-w-[1rem] p-0.5 flex items-center justify-center rounded-full text-[10px]"
                >
                  {item.badge}
                </Badge>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
