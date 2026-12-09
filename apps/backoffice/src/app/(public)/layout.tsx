import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';

/** Pages publiques (sans connexion) : documents légaux et demande de suppression de compte (Google Play). */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-5 py-4">
          <Image src="/logo-afrisime.webp" alt="AfriSime" width={127} height={36} priority />
          <span className="text-xs font-semibold tracking-wider text-muted uppercase">
            Virtual Market
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">{children}</main>
      <footer className="mx-auto flex max-w-3xl flex-wrap gap-x-5 gap-y-2 px-5 pb-10 text-sm text-muted">
        <Link href="/cgu" className="hover:text-ink hover:underline">
          Conditions générales
        </Link>
        <Link href="/confidentialite" className="hover:text-ink hover:underline">
          Politique de confidentialité
        </Link>
        <Link href="/suppression-compte" className="hover:text-ink hover:underline">
          Supprimer mon compte
        </Link>
      </footer>
    </div>
  );
}
