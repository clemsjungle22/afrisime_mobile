import { MarketList } from '@afrisime/shared';
import { listMarket, segmentOf } from '@/server/catalog/service';
import { PUBLIC_CACHE } from '@/server/http/params';
import { route } from '@/server/http/route';

export const dynamic = 'force-dynamic';

/** Marché local : produits vendus au montant choisi par le client. */
export const GET = route(
  {
    auth: 'optional',
    response: MarketList,
    headers: PUBLIC_CACHE,
    privateWhenAuthenticated: true,
  },
  ({ auth }) => listMarket(segmentOf(auth)),
);
