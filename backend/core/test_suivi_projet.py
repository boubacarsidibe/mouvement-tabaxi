"""Le suivi du projet (PLANNING, BACKLOG, compte rendu des sprints) reste cohérent (#24).

Les issues GitHub font foi et ne sont pas lisibles pendant les tests ; ces tests vérifient
que les trois documents disent la même chose : mêmes tâches, mêmes états, mêmes totaux.
"""

import re
from pathlib import Path

from django.conf import settings
from django.test import SimpleTestCase

ROOT = Path(settings.BASE_DIR).parent
STATES = {'Fait', 'Livré, issue à fermer', 'En cours', 'À faire'}
DELIVERED = {'Fait', 'Livré, issue à fermer'}


def read(name):
    return (ROOT / name).read_text(encoding='utf-8')


def backlog():
    """Tâches du backlog : numéro → (taille, état)."""
    rows = re.findall(r'^\| \[#(\d+)\]\([^)]+\) \| [^|]+ \| [^|]+ \| [^|]+ \| [^|]+ \| ([SML]) \| ([^|]+) \|$', read('docs/BACKLOG.md'), re.M)
    return {int(n): (size, state.strip()) for n, size, state in rows}


def planning():
    """Tâches du planning, par sprint : titre → {numéro: (taille, état)}."""
    sprints = {}
    for section in re.split(r'\n## ', read('docs/PLANNING.md'))[1:]:
        title = section.split('\n', 1)[0]
        items = re.findall(r'^- \[#(\d+)\]\([^)]+\) .+ \(([SML])\) : \*\*(.+?)\*\*$', section, re.M)
        if items:
            sprints[title] = {int(n): (size, state) for n, size, state in items}
    return sprints


class SuiviProjetTests(SimpleTestCase):
    def test_memes_taches_tailles_et_etats(self):
        tasks = {}
        for items in planning().values():
            tasks.update(items)
        self.assertEqual(len(tasks), 49)
        self.assertEqual(tasks, backlog())

    def test_etats_connus(self):
        self.assertLessEqual({state for _, state in backlog().values()}, STATES)

    def test_tableau_d_avancement_du_planning(self):
        sprints = planning()
        groups = {
            'Sprint 0': [t for t in sprints if t.startswith('Sprint 0')],
            'Sprints 1 à 4': [t for t in sprints if re.match(r'Sprint [1-4] ', t)],
            'Sprint 5': [t for t in sprints if t.startswith('Sprint 5')],
            'Après le rendu': ['Après le rendu'],
        }
        table = dict(
            (label, (int(total), int(done)))
            for label, total, done in re.findall(r'^\| ([^|]+?) \| (\d+) \| (\d+) \|', read('docs/PLANNING.md'), re.M)
        )
        for label, titles in groups.items():
            items = {n: s for title in titles for n, (_, s) in sprints[title].items()}
            delivered = sum(state in DELIVERED for state in items.values())
            self.assertEqual(table[label], (len(items), delivered), label)

    def test_totaux_du_compte_rendu(self):
        states = [state for _, state in backlog().values()]
        delivered = sum(state in DELIVERED for state in states)
        closed = states.count('Fait')
        remaining = sorted(n for n, (_, state) in backlog().items() if state not in DELIVERED)
        text = read('docs/COMPTE-RENDU-SPRINTS.md')
        self.assertIn(f'{delivered} sur {len(states)} sont livrées', text)
        self.assertIn(f'{closed} issues sont fermées', text)
        self.assertIn(f'Il reste {len(remaining)} tâches', text)
        for number in remaining:
            self.assertIn(f'#{number}', text)
        open_delivered = sorted(n for n, (_, state) in backlog().items() if state == 'Livré, issue à fermer')
        self.assertIn(', '.join(f'#{n}' for n in open_delivered[:-1]) + f' et #{open_delivered[-1]}', text)

    def test_liens_entre_documents(self):
        for name in ('docs/PLANNING.md', 'docs/BACKLOG.md', 'docs/COMPTE-RENDU-SPRINTS.md', 'docs/ARCHITECTURE.md', 'docs/HYPOTHESES.md'):
            for target in re.findall(r'\]\(([^)#:]+\.md)\)', read(name)):
                self.assertTrue(((ROOT / name).parent / target).exists(), f'{name} : {target}')
