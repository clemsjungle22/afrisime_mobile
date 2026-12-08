import { formatFCFA, marketAmount, marketQuantity, MARKET_STEP, type MarketProduct, type Variant } from '@afrisime/shared';
import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useCart } from '@/features/cart/store';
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
 * `open(produit)` affiche la fiche ; `sheet` est à placer dans l'écran.
 */
export function useMarketPicker() {
  const [selected, setSelected] = useState<MarketProduct | null>(null);
  const inCart = useMarketAmountInCart();

  const onConfirm = (amount: number) => {
    if (!selected) return;
    const quantity = marketQuantity(amount);
    const cart = useCart.getState();
    const already = cart.lines.some((l) => l.variantId === selected.variantId);
    // Comme au marché, le montant choisi REMPLACE le précédent (pas de cumul).
    if (already) cart.setQuantity(selected.variantId, quantity);
    else
      cart.add(
        { slug: selected.slug, name: selected.name, brand: 'Marché local', color: selected.color, imageUrl: selected.imageUrl },
        toMarketVariant(selected),
        quantity,
      );
    showSnackbar({
      message: `${selected.name} pour ${formatFCFA(amount)} ${already ? 'mis à jour' : 'ajouté au panier'}.`,
      actionLabel: 'Voir le panier',
      onAction: () => router.navigate('/panier'),
    });
    setSelected(null);
  };

  const current = selected ? inCart(selected.variantId) : null;
  const sheet = (
    <MarketAmountSheet
      visible={selected !== null}
      name={selected?.name ?? ''}
      unitHint={selected?.unitHint ?? ''}
      minAmount={selected?.minAmount ?? MARKET_STEP}
      initialAmount={current ?? undefined}
      confirmLabel={current !== null ? 'Mettre à jour' : 'Ajouter au panier'}
      onConfirm={onConfirm}
      onClose={() => setSelected(null)}
    />
  );

  return { open: setSelected, inCart, sheet };
}
