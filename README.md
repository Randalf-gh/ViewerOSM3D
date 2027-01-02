# ViewerOSM3D

Visualiseur 3D de fichiers OpenStreetMap (`.osm`), basé sur [Three.js](https://threejs.org/).

## Fonctionnalités

- Chargement local d'un fichier `.osm` (bouton de sélection ou glisser-déposer)
- Bâtiments extrudés en 3D (hauteur via `height` ou `building:levels`)
- Couleur des bâtiments via `building:color` / `building:colour` (noms CSS, `#rgb`, `#rrggbb`, `rgb()`), couleur neutre par défaut
- Couleur des toits via `roof:color` / `roof:colour`, avec repli sur la couleur du bâtiment ; pour un toit plat, le dessus de l’extrusion prend cette couleur
- Formes de toit via `roof:shape` :
  - `flat` : toit plat (défaut)
  - `gable` : deux pans avec faisière (`mansard`, `gambrel`, `prism` sont approchés par cette forme)
  - `hipped` / `half-hipped` / `dome` / `onion` etc. : approximation par reduction vers le centroïde
  - `pyramidal` : pyramide vers un point
- Hauteur de toit via `roof:height` / `roof:levels`, sinon estimée d'après la taille du bâtiment
- Routes et rails avec largeur et couleur selon leur classe, en respectant les tags explicites `width` et `colour`/`color` ; jointures partagées dans les virages et points d’intersection canonicalisés pour éviter le clignotement
- Voies multi-niveaux : `tunnel=*` et `bridge=*` (toute valeur sauf `no`) sont identifiables, et `layer` (0 par défaut) place les routes et rails à 4 m par niveau ; les croisements entre niveaux différents ne sont pas fusionnés
- Les extrémités connectées entre niveaux sont reliées par des rampes progressives (20 m maximum) uniquement aux jonctions impliquant un tunnel ou un pont, avec altitude interpolée le long des segments ; les murs latéraux suivent ces rampes et bloquent le franchissement des parois de tunnel
- Les POI et les voitures générées sont ancrés sur la hauteur de sol ou de rampe sous leur position
- UV des haies proportionnels à leurs dimensions pour éviter l’étirement des textures
- Panneaux d’information 3D pour `information=board`
- Voitures générées sur les parkings avec rangées orientées, occupation partielle, formes, couleurs et empreintes contrôlées
- Clôtures `barrier=fence` avec `fence_type` (`chain_link`, `panel`, `slatted`, `wire`, `concrete`, etc.), matériau, couleur et hauteur
- Haies `barrier=hedge` volumétriques avec hauteur, largeur et couleur personnalisables
- Zones d'eau, espaces verts et autres zones
- Points d'intérêt (amenity, shop, tourism, leisure, historic...) ; les bancs, arbres, bornes d’incendie, poubelles, lampadaires, bollards (`barrier=bollard` ou `highway=bollard`) et boîtes aux lettres sont représentés par des objets 3D low-poly. Le bollard rouge et blanc avec clé reproduit l’exemple CC0 de [Florian Edelmann](https://wiki.openstreetmap.org/wiki/File:Traffic_bollard_removable_with_key_on_a_footway.jpg)
- Les tags `colour` ou `color` adaptent la couleur principale des modèles POI ; le tag `height` ajuste la hauteur verticale des modèles existants sans changer leur empreinte au sol
- Arbres : sapin conique pour `leaf_cycle=evergreen`, feuillu à couronne arrondie sinon ; hauteur via `height` ou `est_height`
- Survol ou clic sur un POI (point coloré ou objet 3D) : popup avec tous les tags de l’objet
- Navigation : zoom et déplacement à vitesse monde constante, sans inertie
- Rendu PBR : textures procédurales et assets open source Poly Haven pour l’asphalte, l’herbe, les feuilles, les façades et les toits, HDRI, ciel dynamique, environnement, ombres douces et léger brouillard atmosphérique proportionnel à la scène
- Banc 3D glTF open source avec repli sur le modèle procédural
- Mode piéton (`V`) : vue première personne à 1,8 m au-dessus du sol ou de la route, déplacement ASWD/ZQSD libre hors routes avec collisions et glissement le long des bâtiments, suivi en pente de l’altitude des routes multi-niveaux et impossibilité de traverser les murs de tunnel, vitesse réglable de 1 à 50 m/s (10 m/s par défaut), souris pour le regard et molette pour le zoom
- Relations `multipolygon` (assemblage des contours extérieurs)
- Relations `type=building` : les ways de rôle `outline` sont ignorés, les ways de rôle `part` sont affichés comme bâtiments (hauteur, couleur, toit...) avec héritage des tags de la relation, surchargeables par ceux de la partie

## Utilisation

Le code est splité en modules JavaScript locaux : ils doivent être servis en HTTP (l'ouverture directe de `index.html` en `file://` est bloquée par les navigateurs).

```bash
npx serve .
# puis ouvrir http://localhost:3000
```

Ou publiez le dépôt via GitHub Pages. Une connexion Internet est nécessaire pour charger Three.js depuis le CDN.

## Assets open source

Les textures PBR, le HDRI et le modèle du banc sont stockés localement dans `assets/` et sont sous licence CC0 Poly Haven. Les sources et auteurs sont listés dans `assets/LICENSES.md`. Les maps diffuse des façades et toits sont désaturées pour préserver les couleurs `building:color` et `roof:color` ; la façade utilise un enduit peint lisse au contraste et au relief réduits. Si un asset ne peut pas être chargé, le rendu procédural correspondant est utilisé en repli.

## Structure

- `index.html` : page, styles et importmap
- `src/main.js` : interface utilisateur et chargement des fichiers
- `src/assets.js` : chargement local des textures, du HDRI et du modèle glTF
- `assets/` : assets CC0 et leurs licences
- `src/parser.js` : parsing XML `.osm`
- `src/catalog.js` : catégorisation des tags (routes, zones, POI)
- `src/road.js` : offsets et jointures des rubans de routes
- `src/road-levels.js` : rampes et interpolation des altitudes entre ways connectés
- `src/road-walls.js` : murs latéraux et triangulation des voies sous le sol
- `src/tunnel-collisions.js` : collisions avec les parois de tunnel
- `src/levels.js` : tags `layer`, `tunnel` et `bridge`, et altitude des voies
- `src/cars.js` : génération déterministe des voitures de parkings
- `src/collisions.js` : collisions piéton et glissement le long des bâtiments
- `src/barriers.js` : paramètres des clôtures et haies
- `src/barrier-geometries.js` : géométries 3D des clôtures et haies
- `src/buildings.js` : hauteur, couleur et forme des toits
- `src/roofs.js` : géométrie des toits (triangles)
- `src/extrusion.js` : séparation des caps et des côtés des bâtiments extrudés
- `src/scene-data.js` : projection et préparation des données de la scène
- `src/renderer.js` : rendu Three.js, ciel, lumières et ombres
- `src/materials.js` : factory de matériaux PBR procéduraux
- `src/procedural-textures.js` : génération locale des textures et normales
- `src/poi-models.js` : modèles 3D low-poly des POI courants
- `src/trees.js` : forme et hauteur des arbres
- `src/poi-popup.js` : popup d’information des POI
- `src/navigation.js` : zoom et déplacement à vitesse constante
- `src/pedestrian.js` : mode piéton première personne
- `tests/logic.test.mjs` : tests unitaires de la logique

## Tests

```bash
npm test
```
