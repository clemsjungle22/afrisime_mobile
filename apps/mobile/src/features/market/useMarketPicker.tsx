import { formatFCFA, marketAmount, marketQuantity, MARKET_STEP, type MarketProduct, type Variant } from '@afrisime/shared';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useCart } from '@/features/cart/store';
import { haptics } from '@/lib/haptics';
import { showSnackbar } from '@/stores/snackbar';
import { MarketAmountSheet } from './components/MarketAmountSheet';

/** Format au montant tel que le panier l'attend (prix = palier de 25 F, quantité = paliers). */
export function toMarketVariant(p: MarketProduct): Variant {
  return {
    id: p.variantId,
    sku: '',
    label: p.unitHint,
    packaging: 'marché',
    price: MARKET_STEP,
    compareAtPrice: null,
    availability: p.available ? 'available' : 'unavailable',
    leadTimeDays: null,
    minQuantity: marketQuantity(p.minAmount),
    isPro: false,
    pricing: 'amount',
  };
}

/** Montant déjà au panier pour un produit du marché (null s'il n'y est pas). */
export function useMarketAmountInCart() {
  const lines = useCart((s) => s.lines);
  return useCallback(
    (variantId: string) => {
      const line = lines.find((l) => l.variantId === variantId);
      return line ? marketAmount(line.quantity) : null;
    },
    [lines],
  );
}

/**
 * Choix du montant d'un produit du marché, partagé par l'onglet Marché local et la recherche :
 * `open(produit)` affiche la fiche ; `setAmount` règle le montant sans fiche (boutons des cartes) ;
 * `sheet` est à placer dans l'écran.
 */
export function useMarketPicker() {
  const [selected, setSelected] = useState<MarketProduct | null>(null);
  const inCart = useMarketAmountInCart();

  /** Comme au marché, le montant choisi REMPLACE le précédent (pas de cumul). null : retirer. */
  const setAmount = useCallback((product: MarketProduct, amount: number | null) => {
    const cart = useCart.getState();
    if (amount === null) {
      const removed = cart.remove(product.variantId);
      if (!removed) return;
      haptics.tap();
      showSnackbar({
        message: `${product.name} retiré du panier.`,
        actionLabel: 'Annuler',
        onAction: () => useCart.getState().restore(removed.line, removed.index),
      });
      return;
    }
    haptics.tap();
    const quantity = marketQuantity(amount);
    if (cart.lines.some((l) => l.variantId === product.variantId)) {
      // La carte montre déjà le nouveau montant : pas de message à chaque appui.
      cart.setQuantity(product.variantId, quantity);
      return;
    }
    cart.add(
      { slug: product.slug, name: product.name, brand: 'Marché local', color: product.color, imageUrl: product.imageUrl },
      toMarketVariant(product),
      quantity,
    );
    showSnackbar({
      message: `${product.name} pour ${formatFCFA(amount)} ajouté au panier.`,
      actionLabel: 'Voir le panier',
      onAction: () => router.navigate('/panier'),
    });
  }, []);

  const current = selected ? inCart(selected.variantId) : null;
  const sheet = (
    <MarketAmountSheet
      visible={selected !== null}
      name={selected?.name ?? ''}
      unitHint={selected?.unitHint ?? ''}
      minAmount={selected?.minAmount ?? MARKET_STEP}
      initialAmount={current ?? undefined}
      confirmLabel={current !== null ? 'Mettre à jour' : 'Ajouter au panier'}
      onConfirm={(amount) => {
        if (selected) setAmount(selected, amount);
        setSelected(null);
      }}
      onClose={() => setSelected(null)}
    />
  );

  return { open: setSelected, setAmount, inCart, sheet };
}
