import { readOpen, saveOpen } from './panel-state';

describe('État des encadrés repliables', () => {
  afterEach(() => {
    localStorage.removeItem('tabaxi.encadre.essai');
    vi.restoreAllMocks();
  });

  it('est replié par défaut quand rien n’est retenu', () => {
    expect(readOpen('essai')).toBe(false);
    expect(readOpen('essai', true)).toBe(true);
  });

  it('retient le choix de la personne', () => {
    saveOpen('essai', true);
    expect(readOpen('essai')).toBe(true);
    saveOpen('essai', false);
    expect(readOpen('essai', true)).toBe(false);
  });

  it('garde l’état par défaut sans stockage (navigation privée)', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('stockage bloqué');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('stockage bloqué');
    });
    expect(readOpen('essai', true)).toBe(true);
    expect(() => saveOpen('essai', true)).not.toThrow();
  });
});
