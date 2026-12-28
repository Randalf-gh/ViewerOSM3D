# ViewerOSM3D

Visualiseur 3D de fichiers OpenStreetMap (`.osm`) dans un fichier HTML autonome, basé sur [Three.js](https://threejs.org/).

## Fonctionnalités

- Chargement local d'un fichier `.osm` (bouton de sélection ou glisser-déposer)
- Bâtiments extrudés en 3D (hauteur via les tags `height` ou `building:levels`)
- Routes avec largeur et couleur selon leur classe (`motorway`, `primary`, `footway`, ...)
- Zones d'eau, espaces verts et autres zones (landuse, natural, leisure...)
- Points d'intérêt (amenity, shop, tourism, leisure, historic...)
- Relations `multipolygon` (assemblage des contours extérieurs)
- Navigation 3D : rotation, zoom et déplacement à la souris ou au tactile

## Utilisation

Ouvrez `index.html` dans un navigateur récent (Chrome, Firefox, Edge, Safari), puis chargez votre fichier `.osm`.

Une connexion Internet est nécessaire : Three.js est chargé depuis un CDN.

Pour servir le dossier via un petit serveur local :

```bash
npx serve .
```

Ou activez GitHub Pages sur ce dépôt pour publier le visualiseur.
