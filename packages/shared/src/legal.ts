/**
 * Conditions générales d'utilisation et de vente, et politique de confidentialité d'AfriSime.
 * Source unique : affichées dans l'app mobile et sur les pages web publiques (exigées par Google Play).
 *
 * Les mentions entre crochets sont à compléter par AfriSime avant la mise en ligne publique.
 */

export const LEGAL_TBD = '[à compléter]';

/** Identité de l'éditeur : à compléter avec les informations officielles de la société. */
export const LEGAL_ENTITY = {
  name: 'AfriSime',
  legalForm: '[forme juridique et capital à compléter]',
  address: '[adresse du siège à compléter], Lomé, Togo',
  rccm: '[RCCM à compléter]',
  nif: '[NIF à compléter]',
  email: '[adresse e-mail de contact à compléter]',
  privacyEmail: '[adresse e-mail dédiée aux données personnelles à compléter]',
  phone: '[numéro du service client à compléter]',
} as const;

export const LEGAL_VERSION_DATE = '6 décembre 2026';

export type LegalBlock = string | { list: string[] };
export interface LegalSection {
  title: string;
  blocks: LegalBlock[];
}
export interface LegalDocument {
  slug: 'cgu' | 'confidentialite';
  title: string;
  shortTitle: string;
  updatedAt: string;
  intro: string[];
  sections: LegalSection[];
}

const E = LEGAL_ENTITY;
const EDITOR = `${E.name}, ${E.legalForm}, dont le siège est situé ${E.address}, immatriculée au RCCM sous le n° ${E.rccm}, NIF ${E.nif}`;

// ─── Conditions générales ────────────────────────────────────────────────────

export const TERMS: LegalDocument = {
  slug: 'cgu',
  title: 'Conditions générales d’utilisation et de vente',
  shortTitle: 'Conditions générales',
  updatedAt: LEGAL_VERSION_DATE,
  intro: [
    `Les présentes conditions générales (les « Conditions ») régissent l’utilisation de l’application mobile AfriSime Virtual Market (l’« Application ») et les achats qui y sont effectués. L’Application est éditée par ${EDITOR} (« AfriSime », « nous »).`,
    'En créant un compte, vous déclarez avoir lu et accepté les Conditions et la Politique de confidentialité. Si vous ne les acceptez pas, vous ne pouvez pas utiliser les services réservés aux clients inscrits.',
  ],
  sections: [
    {
      title: '1. Objet et définitions',
      blocks: [
        'Les Conditions définissent les droits et obligations d’AfriSime et de toute personne qui utilise l’Application (le « Client » ou « vous »), en particulier pour :',
        {
          list: [
            'la consultation du catalogue et des prix ;',
            'la commande, le paiement, la livraison et le retrait en agence ;',
            'l’achat à crédit réservé aux comptes professionnels ;',
            'les carnets de cotisation et packs ;',
            'l’avoir, les codes promo, le programme de fidélité et le parrainage ;',
            'les réclamations et le service client.',
          ],
        },
        '« Agence » désigne un point de vente AfriSime. « Avoir » désigne un crédit d’achat utilisable sur l’Application, sans valeur monétaire remboursable. « Commande » désigne tout achat validé dans l’Application.',
      ],
    },
    {
      title: '2. Accès à l’Application et compte client',
      blocks: [
        'Le catalogue peut être consulté sans compte. La commande et les services personnalisés nécessitent un compte.',
        'Le compte est ouvert avec un numéro de téléphone mobile togolais, vérifié par un code à usage unique envoyé par SMS. Un numéro ne peut être rattaché qu’à un seul compte. Vous devez être âgé d’au moins 18 ans et avoir la capacité de contracter.',
        'Lors de l’inscription, vous indiquez vos nom et prénom, votre type de client (particulier, famille, revendeur, restaurant, entreprise…) et votre agence de rattachement. Les profils professionnels sont soumis à la validation d’AfriSime, qui peut demander des justificatifs. Le type de client et l’agence déterminent les prix, les offres et les services accessibles.',
        'Vous vous engagez à fournir des informations exactes et à les tenir à jour. Vous êtes responsable de la confidentialité de votre téléphone et des codes reçus par SMS, que vous ne devez communiquer à personne. Toute opération effectuée depuis votre compte est présumée faite par vous. Signalez sans délai toute perte de téléphone ou utilisation frauduleuse au service client.',
      ],
    },
    {
      title: '3. Vérification d’identité',
      blocks: [
        'Pour prévenir la fraude, AfriSime peut exiger une vérification d’identité lorsque le montant de vos achats sur 30 jours dépasse un seuil qu’elle fixe, ou avant l’octroi d’un crédit.',
        'La vérification consiste à transmettre, depuis l’Application, une photo d’une pièce d’identité en cours de validité (carte nationale d’identité, passeport, carte d’électeur ou permis de conduire) et une photo de votre visage. Tant que la vérification n’est pas validée, les commandes au-delà du seuil sont bloquées. AfriSime peut refuser une vérification, en indiquant le motif.',
      ],
    },
    {
      title: '4. Produits, prix et disponibilité',
      blocks: [
        'Les produits sont présentés avec la plus grande exactitude possible. Les photos sont non contractuelles.',
        'Les prix sont exprimés en francs CFA (XOF), toutes taxes comprises. Ils peuvent varier selon le conditionnement, votre type de client, votre agence et les promotions en cours. Les frais de livraison sont indiqués séparément avant la validation de la commande.',
        'Les prix et la disponibilité sont vérifiés par nos systèmes au moment de la validation du panier et du paiement. Si un prix, une quantité ou une disponibilité a changé, l’Application vous en informe et vous demande de confirmer avant de commander. Le prix applicable est celui affiché au récapitulatif final que vous validez.',
        'Un produit peut être disponible, « sur commande » (avec un délai indiqué), temporairement indisponible ou « sur devis ». Les produits sur devis font l’objet d’une offre distincte.',
        'En cas d’erreur manifeste de prix (prix dérisoire ou sans rapport avec la valeur du produit), AfriSime peut annuler la commande concernée et rembourser intégralement les sommes versées.',
      ],
    },
    {
      title: '5. Commande',
      blocks: [
        'Pour commander, vous choisissez vos produits, le mode de réception (livraison ou retrait en agence), l’adresse ou l’agence, le créneau et le moyen de paiement, puis vous validez le récapitulatif.',
        'La commande est définitive lorsque nos systèmes la confirment : après réception effective du paiement Mobile Money ou par carte, après acceptation de l’achat à crédit, ou immédiatement lorsque le paiement se fait à la livraison ou en agence. Seule la confirmation affichée dans l’Application, et non un message de l’opérateur, fait foi.',
        'Une commande payable par Mobile Money qui n’est pas payée dans le délai affiché est annulée automatiquement.',
        'AfriSime peut refuser ou annuler une commande en cas de motif légitime : rupture de stock, suspicion de fraude, défaut de paiement d’une commande antérieure, informations erronées, quantités anormales au regard d’un usage normal. Les sommes éventuellement versées sont alors remboursées.',
        'Un reçu ou un récapitulatif est disponible au format PDF dans le détail de chaque commande. Seule une commande dont le paiement est confirmé donne lieu à un reçu.',
      ],
    },
    {
      title: '6. Paiement',
      blocks: [
        'Selon votre profil et votre zone, les moyens suivants peuvent être proposés : Mixx by Yas, Moov Money (Flooz), carte bancaire, paiement à la livraison, paiement en agence, avoir et achat à crédit.',
        'Les paiements Mobile Money et par carte sont traités par des prestataires de paiement agréés. Vous validez la transaction sur votre téléphone avec votre code secret, que vous ne devez jamais communiquer, y compris à un agent AfriSime. AfriSime ne conserve aucune donnée de carte bancaire.',
        'Chaque paiement est identifié de façon unique : une même commande ne peut pas être débitée deux fois. Si un débit apparaît sans confirmation de la commande, contactez le service client : après vérification, la somme est affectée à la commande ou remboursée.',
        'Les frais éventuellement prélevés par votre opérateur pour l’utilisation de votre compte Mobile Money restent à votre charge.',
      ],
    },
    {
      title: '7. Livraison et retrait en agence',
      blocks: [
        'La livraison est assurée dans les zones desservies affichées dans l’Application, aux frais et selon les créneaux indiqués au moment de la commande. Un montant minimum de commande ou une livraison offerte au-delà d’un seuil peuvent s’appliquer.',
        'Vous devez être joignable au numéro de votre compte et présent, ou représenté, à l’adresse et au créneau choisis. Un code ou une preuve de livraison peut vous être demandé. En cas d’absence ou d’adresse erronée, la livraison peut être reprogrammée ou la commande annulée ; les frais de livraison peuvent alors rester dus.',
        'Pour un retrait en agence, présentez le code de retrait affiché dans l’Application aux horaires de l’agence. Une commande non retirée dans un délai raisonnable peut être annulée.',
        'Si un produit manque au moment de la préparation, AfriSime peut livrer la commande partiellement et rembourser la différence, ou vous proposer un produit de remplacement que vous êtes libre de refuser.',
        'Vous devez vérifier l’état et la quantité des produits à la réception, en présence du livreur ou de l’agent, et signaler immédiatement toute anomalie apparente.',
      ],
    },
    {
      title: '8. Annulation, réclamation et remboursement',
      blocks: [
        'Vous pouvez demander l’annulation d’une commande à votre agence tant qu’elle n’est pas en préparation. Au-delà, l’annulation est à l’appréciation d’AfriSime.',
        'S’agissant pour l’essentiel de denrées alimentaires et de produits de consommation courante, les produits livrés conformes ne sont ni repris ni échangés, sauf disposition légale contraire.',
        'Un produit manquant, endommagé, périmé ou non conforme doit être signalé depuis l’Application, rubrique « Signaler un problème » de la commande, dans les 48 heures suivant la réception, avec si possible des photos. AfriSime examine la réclamation et vous répond dans l’Application.',
        'Lorsqu’une réclamation est fondée, ou qu’une commande payée est annulée, AfriSime procède, à son choix et selon le cas, au remplacement du produit, à un remboursement par le moyen de paiement utilisé ou à un avoir. L’avoir utilisé pour une commande annulée est restitué sous forme d’avoir.',
      ],
    },
    {
      title: '9. Achat à crédit',
      blocks: [
        'L’achat à crédit est réservé aux comptes professionnels validés. Il fait l’objet d’une demande dans l’Application ; AfriSime est libre de l’accepter ou de la refuser, et fixe le plafond, la durée de remboursement et les conditions particulières, qui sont formalisées dans un contrat de crédit consultable dans l’Application. En cas de contradiction, le contrat de crédit prévaut sur les présentes Conditions.',
        'Une commande à crédit n’est acceptée que si votre compte crédit est actif, à jour de ses remboursements, et si le montant disponible est suffisant. Chaque achat à crédit se rembourse par versements journaliers jusqu’à l’échéance indiquée, depuis l’Application par Mobile Money ou en agence. Chaque remboursement libère à nouveau le montant correspondant.',
        'Sauf stipulation contraire du contrat de crédit, aucun intérêt n’est facturé. En cas de retard, l’achat à crédit est suspendu jusqu’à régularisation ; AfriSime peut en outre réduire le plafond, mettre fin au crédit et recouvrer les sommes dues par tout moyen légal.',
      ],
    },
    {
      title: '10. Carnets de cotisation et packs',
      blocks: [
        'Un carnet vous permet d’acquérir un pack de produits en cotisant progressivement. Le contenu du pack, son prix, la durée et le montant journalier indicatif sont figés le jour de la souscription.',
        'Vous versez vos cotisations depuis l’Application par Mobile Money ou en agence, d’un montant minimum de 100 F, à votre rythme jusqu’à l’échéance. Le nombre de carnets en cours est limité par client.',
        'Lorsque le carnet est soldé, les produits du pack vous sont remis selon les modalités indiquées (retrait en agence ou livraison). Les sommes cotisées ne produisent pas d’intérêts.',
        'Si vous abandonnez un carnet, ou s’il n’est pas soldé dans le délai maximum indiqué dans l’Application, il est clôturé et la totalité des sommes versées est convertie en avoir, utilisable sur tous les produits de l’Application.',
      ],
    },
    {
      title: '11. Avoir, codes promo, fidélité et parrainage',
      blocks: [
        'L’avoir est utilisable en déduction de vos commandes dans l’Application. Il est personnel, ne peut être ni cédé, ni échangé contre des espèces, ni transféré sur un compte Mobile Money.',
        'Les codes promo sont soumis aux conditions affichées (période, montant minimum, nombre d’utilisations, produits ou clients concernés). Ils ne sont pas cumulables sauf mention contraire.',
        'Le programme de fidélité vous permet de gagner des points sur vos commandes livrées ou retirées, selon le barème affiché dans l’Application. Aucun point n’est attribué sur une commande annulée ; les points d’une commande remboursée sont retirés. Les points peuvent être convertis en avoir à partir du seuil affiché. Ils expirent à l’issue de la durée de validité indiquée ; vous êtes prévenu avant leur expiration.',
        'Le parrainage vous permet d’inviter un proche avec votre code personnel. Le code doit être saisi par le filleul avant sa première commande. Les récompenses indiquées dans l’Application sont versées en avoir lorsque la première commande du filleul, d’un montant au moins égal au minimum affiché, est livrée ou retirée. Le nombre de parrainages récompensés par an peut être plafonné. Il est interdit de se parrainer soi-même ou de créer des comptes fictifs.',
        'AfriSime peut modifier, suspendre ou arrêter le programme de fidélité et le parrainage à tout moment, sans que cela affecte les points déjà acquis ni les avoirs déjà versés. En cas de fraude ou d’abus, AfriSime peut annuler les points, les parrainages et les avoirs indûment obtenus.',
      ],
    },
    {
      title: '12. Obligations du Client',
      blocks: [
        'Vous vous engagez à utiliser l’Application de façon loyale et conforme à la loi. Il est notamment interdit :',
        {
          list: [
            'd’utiliser l’identité, le numéro de téléphone ou le moyen de paiement d’un tiers sans son autorisation ;',
            'de fournir des documents faux ou falsifiés ;',
            'de détourner les promotions, le programme de fidélité ou le parrainage ;',
            'de perturber le fonctionnement de l’Application ou d’en extraire le contenu de manière automatisée.',
          ],
        },
        'En cas de manquement, AfriSime peut suspendre ou fermer votre compte, après vous en avoir informé lorsque c’est possible, sans préjudice de toute action en justice.',
      ],
    },
    {
      title: '13. Responsabilité',
      blocks: [
        'AfriSime met en œuvre les moyens raisonnables pour assurer l’accès à l’Application et l’exécution des commandes. L’Application peut être momentanément indisponible, notamment pour maintenance ou en raison de perturbations des réseaux de télécommunication.',
        'AfriSime n’est pas responsable des dommages résultant d’une mauvaise utilisation de l’Application, d’un manquement du Client à ses obligations, du fait d’un tiers ou d’un cas de force majeure (catastrophe naturelle, troubles, grève, coupure générale des réseaux mobiles ou d’électricité, décision des autorités…).',
        'Rien dans les Conditions ne limite la responsabilité d’AfriSime au-delà de ce que permet la loi, notamment en matière de sécurité des produits.',
      ],
    },
    {
      title: '14. Propriété intellectuelle',
      blocks: [
        'L’Application, sa marque, ses logos, textes, photos et logiciels sont la propriété d’AfriSime ou de ses partenaires. Vous bénéficiez d’un droit d’usage personnel et non commercial de l’Application. Toute reproduction ou exploitation non autorisée est interdite.',
      ],
    },
    {
      title: '15. Données personnelles',
      blocks: [
        'AfriSime traite vos données personnelles conformément à la loi togolaise n° 2019-014 du 29 octobre 2019 relative à la protection des données à caractère personnel et à sa Politique de confidentialité, consultable à tout moment dans l’Application.',
        'Les notifications liées à vos commandes, paiements, crédits et carnets vous sont envoyées dans le cadre du service. Les offres commerciales ne vous sont adressées qu’avec votre accord, que vous pouvez retirer à tout moment dans votre compte.',
      ],
    },
    {
      title: '16. Durée, fermeture du compte',
      blocks: [
        'Les Conditions s’appliquent pendant toute la durée d’utilisation de l’Application. Vous pouvez demander la suppression de votre compte à tout moment depuis l’Application ou auprès du service client.',
        'La suppression n’est possible qu’après le règlement de toutes les sommes dues, notamment au titre d’un achat à crédit, et après la clôture des commandes et carnets en cours. L’avoir et les points de fidélité non utilisés sont alors perdus. Certaines données sont conservées pour la durée imposée par la loi, comme indiqué dans la Politique de confidentialité.',
      ],
    },
    {
      title: '17. Modification des Conditions',
      blocks: [
        'AfriSime peut modifier les Conditions, notamment pour tenir compte d’une évolution des services ou de la réglementation. La version applicable est celle en vigueur à la date de votre commande. En cas de modification substantielle, vous en êtes informé dans l’Application et pouvez être invité à accepter la nouvelle version pour continuer à commander.',
      ],
    },
    {
      title: '18. Droit applicable et litiges',
      blocks: [
        'Les Conditions sont régies par le droit togolais, notamment la loi n° 2017-07 du 22 juin 2017 relative aux transactions électroniques, et par les Actes uniformes de l’OHADA applicables.',
        'En cas de difficulté, contactez d’abord le service client ou votre agence : nous nous efforçons de trouver une solution amiable dans un délai de 30 jours. À défaut d’accord, le litige est porté devant les juridictions compétentes de Lomé, sous réserve des règles impératives de compétence applicables aux consommateurs.',
      ],
    },
    {
      title: '19. Nous contacter',
      blocks: [
        {
          list: [
            `Service client : ${E.phone}`,
            `E-mail : ${E.email}`,
            `Adresse : ${E.address}`,
            'Dans l’Application : rubrique « Aide », ou votre agence de rattachement.',
          ],
        },
      ],
    },
  ],
};

// ─── Politique de confidentialité ────────────────────────────────────────────

export const PRIVACY: LegalDocument = {
  slug: 'confidentialite',
  title: 'Politique de confidentialité',
  shortTitle: 'Confidentialité',
  updatedAt: LEGAL_VERSION_DATE,
  intro: [
    `La présente politique explique quelles données personnelles nous collectons lorsque vous utilisez l’application AfriSime Virtual Market, pourquoi, avec qui nous les partageons, combien de temps nous les gardons et comment exercer vos droits. Elle s’applique conformément à la loi togolaise n° 2019-014 du 29 octobre 2019 relative à la protection des données à caractère personnel.`,
    'Nous ne vendons pas vos données. Nous n’utilisons dans l’Application aucun outil de publicité ciblée ni de pistage par des tiers.',
  ],
  sections: [
    {
      title: '1. Responsable du traitement',
      blocks: [
        `Le responsable du traitement est ${EDITOR}.`,
        `Pour toute question relative à vos données : ${E.privacyEmail}, ou par courrier à l’adresse du siège.`,
      ],
    },
    {
      title: '2. Données que nous collectons',
      blocks: [
        'Selon les services que vous utilisez :',
        {
          list: [
            'Compte : numéro de téléphone, nom, prénom, adresse e-mail (facultative), type de client, agence de rattachement, code de parrainage, date d’acceptation des conditions.',
            'Connexion et sécurité : codes envoyés par SMS (conservés quelques minutes), sessions, type et modèle d’appareil, version du système et de l’Application, journaux techniques (date, heure, action, adresse IP).',
            'Adresses de livraison : adresse, quartier, repères, instructions et, si vous l’autorisez, la position GPS de l’adresse.',
            'Commandes et paiements : produits achetés, montants, créneaux, historique des statuts, moyen de paiement, numéro Mobile Money débité, références de transaction. Nous ne recevons ni votre code secret Mobile Money ni les données de votre carte bancaire.',
            'Vérification d’identité : type et numéro de la pièce, photos du recto et du verso de la pièce, photo de votre visage (selfie), décision et motif éventuel de refus.',
            'Crédit : demande, montant souhaité, informations sur votre activité, pièces justificatives, plafond accordé, achats à crédit, remboursements et retards.',
            'Carnets, avoir, fidélité et parrainage : souscriptions, cotisations, mouvements d’avoir, points gagnés et utilisés, parrain et filleuls.',
            'Service client : réclamations, photos jointes, échanges avec nos équipes.',
            'Préférences : consentement aux offres commerciales, autorisations de notification et de localisation.',
          ],
        },
        'Les champs obligatoires sont signalés dans l’Application. Sans eux, nous ne pouvons pas vous fournir le service concerné.',
      ],
    },
    {
      title: '3. Pourquoi nous les utilisons',
      blocks: [
        {
          list: [
            'Créer et sécuriser votre compte, vous authentifier par SMS : exécution du contrat.',
            'Afficher les prix et offres adaptés à votre profil et à votre agence, traiter vos commandes, paiements, livraisons et retraits, établir vos reçus : exécution du contrat.',
            'Gérer le crédit, les carnets, l’avoir, la fidélité et le parrainage : exécution du contrat.',
            'Traiter vos réclamations et demandes au service client : exécution du contrat.',
            'Vérifier votre identité, prévenir et détecter la fraude, les impayés et les abus de promotions : intérêt légitime d’AfriSime et, le cas échéant, obligation légale.',
            'Tenir notre comptabilité et répondre aux demandes des autorités : obligation légale.',
            'Améliorer nos services et notre catalogue à partir de statistiques globales (par exemple les recherches sans résultat) : intérêt légitime.',
            'Vous envoyer des offres et promotions : votre consentement, que vous pouvez retirer à tout moment dans Compte › Confidentialité.',
            'Utiliser la position de votre téléphone pour situer une adresse : votre consentement, donné dans les réglages de votre téléphone.',
          ],
        },
        'Aucune décision de refus de crédit ou de vérification d’identité n’est prise de façon entièrement automatisée : elle est toujours examinée par un membre de notre équipe.',
      ],
    },
    {
      title: '4. Qui peut accéder à vos données',
      blocks: [
        'Vos données sont accessibles uniquement aux personnes qui en ont besoin :',
        {
          list: [
            'les équipes d’AfriSime (agence, service client, préparation, crédit, administration), chacune selon son rôle, avec des accès nominatifs et tracés ;',
            'les livreurs, pour les seules informations utiles à la livraison (nom, téléphone, adresse, contenu et montant à encaisser) ;',
            'les opérateurs et prestataires de paiement (Mixx by Yas, Moov Money et nos prestataires agréés), pour exécuter vos paiements et remboursements ;',
            'notre prestataire d’envoi de SMS, pour les codes de connexion et messages de service ;',
            'nos prestataires d’hébergement informatique, qui stockent les données pour notre compte sans pouvoir les utiliser pour eux-mêmes ;',
            'les autorités administratives ou judiciaires, lorsque la loi l’exige.',
          ],
        },
        'Nos prestataires sont tenus par contrat à la confidentialité et à la sécurité de vos données.',
      ],
    },
    {
      title: '5. Hébergement et transferts hors du Togo',
      blocks: [
        'Les serveurs de l’Application sont situés dans l’Union européenne. Ce transfert est encadré conformément à la loi n° 2019-014 : les pays concernés assurent un niveau de protection des données suffisant, et nos prestataires sont soumis au Règlement général sur la protection des données (RGPD). Les communications entre l’Application et nos serveurs sont chiffrées.',
      ],
    },
    {
      title: '6. Durée de conservation',
      blocks: [
        {
          list: [
            'Compte : tant qu’il est actif, puis 3 ans après votre dernière activité, au terme desquels il est supprimé ou anonymisé.',
            'Commandes, paiements, reçus, crédit et carnets : 10 ans à compter de la clôture de l’exercice, durée de conservation des pièces comptables prévue par l’Acte uniforme OHADA relatif au droit comptable.',
            'Pièce d’identité et photos de vérification : pendant la durée du compte ; elles sont supprimées avec le compte.',
            'Réclamations et photos jointes : 3 ans après la clôture de la réclamation.',
            'Codes de connexion par SMS : quelques minutes. Journaux techniques : 12 mois.',
            'Consentement aux offres : jusqu’à son retrait ; les messages cessent dès le retrait.',
          ],
        },
      ],
    },
    {
      title: '7. Sécurité',
      blocks: [
        'Nous protégeons vos données par des mesures techniques et organisationnelles adaptées : chiffrement des échanges, stockage des sessions dans la zone sécurisée de votre téléphone, photos stockées dans un espace privé accessible uniquement par nos serveurs, accès des équipes limités selon leur rôle et protégés par une double authentification, journalisation des opérations sensibles.',
        'En cas de violation de données susceptible d’engendrer un risque pour vous, nous en informons l’Instance de protection des données à caractère personnel (IPDCP) et, lorsque la loi l’exige, les personnes concernées.',
      ],
    },
    {
      title: '8. Vos droits',
      blocks: [
        'Vous disposez des droits suivants sur vos données :',
        {
          list: [
            'droit d’accès et d’obtenir une copie de vos données ;',
            'droit de rectification des données inexactes ou incomplètes : depuis votre compte ou auprès de votre agence ;',
            'droit à l’effacement, dans les limites des obligations légales de conservation ;',
            'droit d’opposition, pour motif légitime, et à tout moment pour les offres commerciales ;',
            'droit de retirer votre consentement, sans effet sur les traitements déjà effectués.',
          ],
        },
        `Pour exercer ces droits, écrivez à ${E.privacyEmail} ou adressez-vous à votre agence. Nous pouvons vous demander de justifier de votre identité. Nous répondons dans un délai d’un mois.`,
        'Si vous estimez que vos droits ne sont pas respectés, vous pouvez saisir l’Instance de protection des données à caractère personnel (IPDCP) du Togo.',
      ],
    },
    {
      title: '9. Suppression de votre compte',
      blocks: [
        `Vous pouvez supprimer votre compte depuis l’Application, dans Compte › Confidentialité. Sans l’Application, faites la demande sur la page « Supprimer mon compte AfriSime » de notre site ou en écrivant à ${E.privacyEmail} : nous vous appelons au numéro du compte pour confirmer votre identité avant de procéder.`,
        'La suppression est effectuée après règlement des sommes dues (achat à crédit) et clôture des commandes et carnets en cours. Vos données de profil, adresses, favoris, listes, préférences, pièce et photos d’identité sont alors supprimées, et vous êtes déconnecté de tous vos appareils. Les données de commandes et de paiements sont conservées, sous forme dissociée de votre profil, pour la durée imposée par la loi (voir section 6). L’avoir et les points non utilisés sont perdus.',
      ],
    },
    {
      title: '10. Permissions du téléphone',
      blocks: [
        'L’Application ne demande l’accès qu’aux fonctions nécessaires, au moment où vous les utilisez :',
        {
          list: [
            'appareil photo et photos : pour la vérification d’identité et les photos jointes à une réclamation ;',
            'localisation : pour placer une adresse de livraison sur la carte ;',
            'notifications : pour suivre vos commandes, paiements et échéances.',
          ],
        },
        'Vous pouvez retirer ces autorisations à tout moment dans les réglages de votre téléphone.',
      ],
    },
    {
      title: '11. Mineurs',
      blocks: [
        'L’Application est réservée aux personnes âgées d’au moins 18 ans. Nous ne collectons pas sciemment de données concernant des mineurs. Si vous constatez qu’un mineur a créé un compte, contactez-nous pour que nous le supprimions.',
      ],
    },
    {
      title: '12. Modification de la politique',
      blocks: [
        'Nous pouvons modifier cette politique pour tenir compte de l’évolution de nos services ou de la réglementation. La date de mise à jour figure en tête du document. En cas de changement important, vous en êtes informé dans l’Application.',
      ],
    },
  ],
};

export const LEGAL_DOCUMENTS = { cgu: TERMS, confidentialite: PRIVACY } as const;
export type LegalDocumentSlug = keyof typeof LEGAL_DOCUMENTS;
