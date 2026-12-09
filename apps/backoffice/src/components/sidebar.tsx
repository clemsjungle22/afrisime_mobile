'use client';

import {
  HandCoins,
  LayoutDashboard,
  LifeBuoy,
  type LucideIcon,
  Package,
  Settings,
  ShoppingBag,
  Smartphone,
  Star,
  TicketPercent,
  Users,
  UserX,
  Wallet,
} from 'lucide-react';
import type { AdminRole } from '@afrisime/shared';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CLAIM_VIEW_ROLES } from '@/lib/claims';
import { CUSTOMER_VIEW_ROLES } from '@/lib/customers';
import { DELETION_REQUEST_ROLES } from '@/lib/deletion';
import { PROMO_VIEW_ROLES } from '@/lib/promo';
import { LOYALTY_VIEW_ROLES } from '@/lib/loyalty';
import { cn } from '@/lib/utils';

type Item = {
  href: string;
  label: string;
  icon: LucideIcon;
  soon?: boolean;
  /** Rôles qui voient l'entrée (par défaut : tous). */
  roles?: readonly AdminRole[];
};

const ITEMS: Item[] = [
  { href: '/', label: 'Tableau de bord', icon: LayoutDashboard },
  {
    href: '/commandes',
    label: 'Commandes',
    icon: ShoppingBag,
    roles: ['admin', 'orders', 'support', 'readonly'],
  },
  { href: '/catalogue', label: 'Catalogue', icon: Package },
  { href: '/packs', label: 'Packs Famille', icon: Wallet },
  { href: '/accueil-app', label: 'Accueil de l’app', icon: Smartphone },
  { href: '/clients', label: 'Clients', icon: Users, roles: CUSTOMER_VIEW_ROLES },
  { href: '/credit', label: 'Vente à crédit', icon: HandCoins, roles: CUSTOMER_VIEW_ROLES },
  { href: '/codes-promo', label: 'Codes promo', icon: TicketPercent, roles: PROMO_VIEW_ROLES },
  { href: '/fidelite', label: 'Fidélité', icon: Star, roles: LOYALTY_VIEW_ROLES },
  { href: '/reclamations', label: 'Réclamations', icon: LifeBuoy, roles: CLAIM_VIEW_ROLES },
  {
    href: '/suppressions',
    label: 'Suppressions de compte',
    icon: UserX,
    roles: DELETION_REQUEST_ROLES,
  },
  { href: '/parametres', label: 'Paramètres', icon: Settings, roles: ['admin'] },
];

function NavLinks({ compact, role }: { compact?: boolean; role: AdminRole }) {
  const pathname = usePathname();
  return (
    <ul className={cn('flex gap-1', compact ? 'flex-row' : 'flex-col')}>
      {ITEMS.filter((item) => !item.roles || item.roles.includes(role)).map(
        ({ href, label, icon: Icon, soon }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
          const content = (
            <>
              <Icon className="size-[18px] shrink-0" aria-hidden />
              <span className="whitespace-nowrap">{label}</span>
              {soon ? (
                <span
                  className={cn(
                    'ml-auto rounded-full bg-white/10 px-1.5 py-px text-[10px] font-semibold tracking-wide uppercase',
                    compact && 'hidden',
                  )}
                >
                  Bientôt
                </span>
              ) : null}
            </>
          );
          const base =
            'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors';
          return (
            <li key={href}>
              {soon ? (
                <span
                  className={cn(base, 'cursor-not-allowed text-brand-200/50')}
                  aria-disabled
                  title="Disponible dans une prochaine étape"
                >
                  {content}
                </span>
              ) : (
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    base,
                    active
                      ? 'bg-white text-brand-900'
                      : 'text-brand-100 hover:bg-white/10 hover:text-white',
                  )}
                >
                  {content}
                </Link>
              )}
            </li>
          );
        },
      )}
    </ul>
  );
}

/** Menu latéral (grand écran) ou barre horizontale (tablette, petit écran). */
export function Sidebar({ role }: { role: AdminRole }) {
  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col bg-brand-900 px-4 py-6 lg:flex">
        <Link
          href="/"
          className="mb-8 flex flex-col items-start gap-2 px-2"
          aria-label="AfriSime back-office, tableau de bord"
        >
          <span className="inline-flex rounded-xl bg-white px-3 py-2">
            <Image src="/logo-afrisime.webp" alt="" width={134} height={38} priority />
          </span>
          <span className="pl-1 text-xs font-semibold tracking-[0.18em] text-accent-500 uppercase">
            Back-office
          </span>
        </Link>
        <nav aria-label="Navigation principale">
          <NavLinks role={role} />
        </nav>
      </aside>
      <nav
        aria-label="Navigation principale"
        className="overflow-x-auto bg-brand-900 px-3 py-2 lg:hidden"
      >
        <NavLinks compact role={role} />
      </nav>
    </>
  );
}
