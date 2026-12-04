import type { Metadata } from 'next';
import Link from 'next/link';
import { requireAdmin } from '@/lib/admin';
import { PROMO_EDIT_ROLES } from '@/lib/promo';
import { PromoForm } from '../promo-form';

export const metadata: Metadata = { title: 'Nouveau code promo' };

export default async function NewPromoCodePage() {
  await requireAdmin({ roles: PROMO_EDIT_ROLES });
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <Link href="/codes-promo" className="text-sm font-semibold text-brand-700 hover:underline">
          ← Codes promo
        </Link>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">Nouveau code promo</h1>
      </div>
      <PromoForm promo={null} />
    </div>
  );
}
