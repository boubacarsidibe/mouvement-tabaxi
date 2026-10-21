// Vérifie le site construit (`npm run build`, puis `npm run verifier:index`) :
// 1. chaque page HTML charge la feuille de style normalement : pas de media="print", pas d'attribut onload, pas de
//    <script> exécutable écrit dans la page (seuls les scripts à `src` et les blocs de données JSON sont admis).
//    Une CSP script-src 'self' laisse alors le site s'afficher avec son CSS ;
// 2. les pages publiques sont écrites en dur dans le HTML (pré-rendu) avec leurs balises de référencement :
//    titre, description, adresse canonique, aperçu de partage, un seul <h1> ;
// 3. robots.txt et sitemap.xml existent et concordent avec ces pages et avec l'adresse du site (`core/seo.ts`).
import { existsSync, readFileSync } from 'node:fs';

const dist = new URL('../dist/frontend/browser/', import.meta.url);
const lire = (chemin) => readFileSync(new URL(chemin, dist), 'utf8');
const erreurs = [];
const faute = (message) => erreurs.push(message);

// ── Adresse du site, telle que l'application la connaît.
const seo = readFileSync(new URL('../src/app/core/seo.ts', import.meta.url), 'utf8');
const site = /export const SITE_URL = '([^']+)'/.exec(seo)?.[1];
if (!site) faute("SITE_URL introuvable dans src/app/core/seo.ts");

// ── 1. Feuille de style et scripts, sur toutes les pages HTML.
const pages = {
  'index.csr.html': { chemin: '/', prerendu: false },
  'index.html': { chemin: '/', prerendu: true },
  'adherer/index.html': { chemin: '/adherer', prerendu: true },
  'confidentialite/index.html': { chemin: '/confidentialite', prerendu: true },
};

for (const [fichier, { chemin, prerendu }] of Object.entries(pages)) {
  if (!existsSync(new URL(fichier, dist))) {
    faute(`${fichier} : fichier absent du site construit`);
    continue;
  }
  const html = lire(fichier);
  const ici = (message) => faute(`${fichier} : ${message}`);

  if (!/<link rel="stylesheet" href="styles-[^"]+\.css">/.test(html)) {
    ici('aucune balise <link rel="stylesheet" href="styles-….css"> simple');
  }
  if (/media="print"/.test(html)) ici('une feuille de style est chargée avec media="print"');
  if (/\sonload=/.test(html)) ici('un attribut onload est présent');
  for (const [balise] of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>/g)) {
    if (!/type="application\/(ld\+json|json)"/.test(balise)) ici(`un <script> exécutable est écrit dans la page : ${balise}`);
  }

  if (!prerendu) continue;

  // ── 2. Contenu et balises de référencement des pages pré-rendues.
  const un = (motif) => html.match(motif)?.[1] ?? null;
  const titre = un(/<title>([^<]+)<\/title>/);
  const description = un(/<meta name="description" content="([^"]+)"/);
  const canonique = un(/<link rel="canonical" href="([^"]+)"/);

  if (!titre) ici('<title> absent');
  if (!description) ici('meta description absente');
  if (site && canonique !== site + chemin) ici(`adresse canonique « ${canonique} », attendue « ${site + chemin} »`);
  if ((html.match(/<h1[\s>]/g) ?? []).length !== 1) ici('il doit y avoir exactement un <h1>');
  if (!/<html lang="fr"/.test(html)) ici('lang="fr" absent');
  if (!/<meta name="robots" content="index, follow/.test(html)) ici('meta robots « index, follow » absente');
  for (const propriete of ['og:title', 'og:description', 'og:url', 'og:image', 'og:site_name']) {
    if (!html.includes(`<meta property="${propriete}"`)) ici(`balise ${propriete} absente`);
  }
  if (!html.includes('<meta name="twitter:card" content="summary_large_image"')) ici('balise twitter:card absente');
  if (!html.includes('<meta name="theme-color"')) ici('balise theme-color absente');
  if (!/<link rel="icon"/.test(html)) ici('icône du site absente');
  if (html.includes('<app-root></app-root>')) ici('le contenu de la page n’est pas écrit dans le HTML (pré-rendu absent)');

  const image = un(/<meta property="og:image" content="([^"]+)"/);
  if (site && image && !image.startsWith(site + '/')) ici(`image de partage hors du site : ${image}`);
  if (image && !existsSync(new URL(image.replace(site ?? '', '').replace(/^\//, ''), dist))) {
    ici(`image de partage absente du site construit : ${image}`);
  }

  const donnees = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([^<]+)<\/script>/g)];
  if (chemin === '/' && donnees.length !== 1) ici('les données structurées (JSON-LD) manquent sur l’accueil');
  if (chemin !== '/' && donnees.length !== 0) ici('les données structurées ne vont que sur l’accueil');
  for (const [, json] of donnees) {
    try {
      JSON.parse(json);
    } catch {
      ici('données structurées : JSON invalide');
    }
  }
}

// ── 3. robots.txt et sitemap.xml.
for (const fichier of ['robots.txt', 'sitemap.xml']) {
  if (!existsSync(new URL(fichier, dist))) faute(`${fichier} : fichier absent du site construit`);
}
if (existsSync(new URL('robots.txt', dist)) && existsSync(new URL('sitemap.xml', dist))) {
  const robots = lire('robots.txt');
  const plan = lire('sitemap.xml');

  if (/^\s*Disallow:\s*\/\s*$/m.test(robots)) faute('robots.txt : Disallow: / bloque tout le site');
  for (const prive of ['/membre', '/bureau', '/api/']) {
    if (!new RegExp(`^Disallow:\\s*${prive}\\s*$`, 'm').test(robots)) faute(`robots.txt : « Disallow: ${prive} » manque`);
  }
  for (const public_ of ['/adherer', '/confidentialite']) {
    if (new RegExp(`^Disallow:\\s*${public_}\\s*$`, 'm').test(robots)) faute(`robots.txt : ${public_} est public`);
  }
  const lienPlan = /^Sitemap:\s*(\S+)\s*$/m.exec(robots)?.[1];
  if (!lienPlan) faute('robots.txt : ligne « Sitemap: » absente');
  else if (site && lienPlan !== `${site}/sitemap.xml`) faute(`robots.txt : « ${lienPlan} », attendu « ${site}/sitemap.xml »`);

  const adresses = [...plan.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, adresse]) => adresse);
  const attendues = Object.values(pages)
    .filter((page) => page.prerendu)
    .map((page) => (site ?? '') + page.chemin);
  if (JSON.stringify(adresses) !== JSON.stringify(attendues)) {
    faute(`sitemap.xml : ${JSON.stringify(adresses)}, attendu ${JSON.stringify(attendues)}`);
  }
}

if (erreurs.length) {
  console.error('Site construit incorrect :\n- ' + erreurs.join('\n- '));
  process.exit(1);
}
console.log(
  'Site construit correct : CSS chargé normalement, aucun script exécutable dans les pages, ' +
    'pages publiques pré-rendues avec leurs balises, robots.txt et sitemap.xml concordants.',
);
