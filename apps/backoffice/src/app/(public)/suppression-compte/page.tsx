import type { Metadata } from 'next';
import { Card } from '@/components/ui/card';
import { DeletionRequestForm } from './form';

export const metadata: Metadata = {
  title: { absolute: 'Supprimer mon compte AfriSime' },
  robots: { index: true, follow: true },
};

/** Page exigée par Google Play : demander la suppression de son compte sans passer par l'app. */
export default function AccountDeletionPage() {
  return (
    <div className="flex flex-col gap-8 text-[15px] leading-relaxed text-ink">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">Supprimer mon compte AfriSime</h1>
        <p className="mt-2 text-muted">Application AfriSime Virtual Market.</p>
      </header>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">Depuis l’application</h2>
        <p>
          Ouvrez l’application, allez dans <strong>Compte › Confidentialité</strong>, puis appuyez
          sur <strong>Supprimer mon compte</strong>. La suppression est immédiate.
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">Ce qui est supprimé, ce qui est conservé</h2>
        <ul className="flex list-disc flex-col gap-1.5 pl-6">
          <li>
            <strong>Supprimés :</strong> nom, prénom, e-mail, adresses, favoris, listes d’achats,
            pièce et photos d’identité, préférences, sessions sur vos appareils.
          </li>
          <li>
            <strong>Conservés sans votre nom :</strong> commandes, paiements, crédit et carnets,
            pendant 10 ans (obligation comptable), et réclamations pendant 3 ans.
          </li>
          <li>
            <strong>Perdus :</strong> l’avoir et les points de fidélité non utilisés.
          </li>
          <li>
            La suppression n’est possible qu’une fois le crédit remboursé, les commandes livrées ou
            annulées et les carnets soldés et retirés.
          </li>
        </ul>
      </section>

      <Card className="flex flex-col gap-4 p-6">
        <div>
          <h2 className="text-lg font-bold">Sans l’application</h2>
          <p className="mt-1 text-muted">
            Indiquez le numéro de votre compte. Nous vous appelons à ce numéro pour confirmer votre
            identité, puis nous supprimons le compte, au plus tard dans un délai d’un mois.
          </p>
        </div>
        <DeletionRequestForm />
      </Card>
    </div>
  );
}
