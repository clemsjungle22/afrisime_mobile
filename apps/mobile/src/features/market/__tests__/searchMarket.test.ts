import { mockMarketProducts } from '@afrisime/fixtures';
import { searchMarket } from '@afrisime/shared';

const slugs = (q: string) => searchMarket(mockMarketProducts, q).map((p) => p.slug);

describe('searchMarket', () => {
  it('trouve un produit par son nom, sans les accents', () => {
    expect(slugs('gombo')).toContain('gombo');
    expect(slugs('ademe')).toContain('ademe');
    expect(slugs('Adémè')).toContain('ademe');
  });

  it('accepte un début de mot et une faute de frappe', () => {
    expect(slugs('gom')).toContain('gombo');
    expect(slugs('gonbo')).toContain('gombo');
    expect(slugs('voanzu')).toContain('voanzou');
  });

  it('ne renvoie rien pour une saisie trop courte ou sans rapport', () => {
    expect(slugs('g')).toEqual([]);
    expect(slugs('riz')).toEqual([]);
  });
});
