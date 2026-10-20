/**
 * Mémorise, dans ce navigateur, si un encadré est déplié ou replié, pour que la page s'ouvre comme la
 * personne l'a laissée. Sans stockage (navigation privée, données bloquées), l'encadré garde son état par défaut.
 */
const PREFIX = 'tabaxi.encadre.';

export function readOpen(key: string, fallback = false): boolean {
  try {
    const value = localStorage.getItem(PREFIX + key);
    return value === null ? fallback : value === '1';
  } catch {
    return fallback;
  }
}

export function saveOpen(key: string, open: boolean): void {
  try {
    localStorage.setItem(PREFIX + key, open ? '1' : '0');
  } catch {
    // Pas de stockage : l'état n'est simplement pas retenu.
  }
}
