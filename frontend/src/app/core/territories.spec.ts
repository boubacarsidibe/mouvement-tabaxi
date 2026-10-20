import { ManagedTerritory, territoryGroups } from './territories.service';

function territory(
  id: number,
  path: string,
  kind: ManagedTerritory['kind'],
  is_active = true,
): ManagedTerritory {
  const names = path.split(' › ');
  return { id, name: names.at(-1)!, kind, kind_label: kind, path, parent: null, is_active };
}

describe('Listes déroulantes de localités', () => {
  it('regroupe les pays, puis chaque région avec ses communes', () => {
    const groups = territoryGroups([
      territory(1, 'France', 'pays'),
      territory(2, 'Sénégal', 'pays'),
      territory(3, 'Sénégal › Dakar', 'region'),
      territory(4, 'Sénégal › Dakar › Dakar', 'commune'),
      territory(5, 'Sénégal › Dakar › Pikine', 'commune'),
      territory(6, 'Sénégal › Diourbel', 'region'),
      territory(7, 'Sénégal › Diourbel › Touba', 'commune'),
    ]);
    expect(groups).toEqual([
      {
        label: 'Pays',
        options: [
          { id: 1, label: 'France — tout le pays' },
          { id: 2, label: 'Sénégal — tout le pays' },
        ],
      },
      {
        label: 'Sénégal › Dakar',
        options: [
          { id: 3, label: 'Dakar — toute la région' },
          { id: 4, label: 'Dakar' },
          { id: 5, label: 'Pikine' },
        ],
      },
      {
        label: 'Sénégal › Diourbel',
        options: [
          { id: 6, label: 'Diourbel — toute la région' },
          { id: 7, label: 'Touba' },
        ],
      },
    ]);
  });

  it('garde le nom de la région quand le périmètre ne contient qu’une commune', () => {
    // Coordonnateur d'une commune : seule sa commune est proposée, sous le nom de sa région.
    expect(territoryGroups([territory(5, 'Sénégal › Dakar › Pikine', 'commune')])).toEqual([
      { label: 'Sénégal › Dakar', options: [{ id: 5, label: 'Pikine' }] },
    ]);
  });

  it('signale une localité désactivée', () => {
    const groups = territoryGroups([
      territory(8, 'Mali', 'pays', false),
      territory(9, 'Mali › Kayes', 'region', false),
      territory(10, 'Mali › Kayes › Nioro', 'commune', false),
    ]);
    expect(groups.flatMap((group) => group.options.map((option) => option.label))).toEqual([
      'Mali — tout le pays (désactivé)',
      'Kayes — toute la région (désactivée)',
      'Nioro (désactivée)',
    ]);
  });

  it('ne crée aucun groupe vide', () => {
    expect(territoryGroups([])).toEqual([]);
  });
});
