import type { Quote, QuoteRequest } from '@afrisime/shared';
import { mockError } from '@/api/mock/simulate';
import { checkoutApi } from '../api';
import { fetchQuote } from '../hooks';

const body = { promoCode: 'FAUX10', lines: [] } as unknown as QuoteRequest;
const quote = { quoteId: 'qte_1', total: 9500, promo: null } as unknown as Quote;

afterEach(() => jest.restoreAllMocks());

describe('code promo refusé au checkout', () => {
  it('total recalculé sans le code, raison gardée pour le champ', async () => {
    const spy = jest
      .spyOn(checkoutApi, 'quote')
      .mockRejectedValueOnce(mockError('VALIDATION_ERROR', 'Code promo inconnu.', 422, { field: 'promoCode' }))
      .mockResolvedValueOnce(quote);
    const result = await fetchQuote(body);
    expect(result).toMatchObject({ quoteId: 'qte_1', promoRefusal: 'Code promo inconnu.' });
    expect(spy.mock.calls[1]![0]).not.toHaveProperty('promoCode');
  });

  it('les autres erreurs du devis remontent telles quelles', async () => {
    jest.spyOn(checkoutApi, 'quote').mockRejectedValueOnce(mockError('SLOT_UNAVAILABLE', 'Complet.', 409));
    await expect(fetchQuote(body)).rejects.toMatchObject({ code: 'SLOT_UNAVAILABLE' });
  });
});
