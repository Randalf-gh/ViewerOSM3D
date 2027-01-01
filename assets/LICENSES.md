# Assets open source

Les assets de ce dossier sont publiés par [Poly Haven](https://polyhaven.com/) sous licence [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/). Ils sont téléchargés en résolution 1k pour limiter le poids du dépôt. Les auteurs sont crédités ci-dessous, bien que CC0 ne l'exige pas.

## Textures PBR

- `beige_wall_001` — Beige Wall 001, Dimitrios Savva (photographie), Rico Cilliers (processing). Source : https://polyhaven.com/a/beige_wall_001
- `roof_tiles_14` — Roof Tiles 14, Rob Tuytel. Source : https://polyhaven.com/a/roof_tiles_14
- `grass_ground` — Grass Ground, Charlotte Baglioni. Source : https://polyhaven.com/a/grass_ground
- `forest_leaves_02` — Forest Leaves 02, Rob Tuytel. Source : https://polyhaven.com/a/forest_leaves_02
- `asphalt_02` — Asphalt 02, Rob Tuytel. Source : https://polyhaven.com/a/asphalt_02

Chaque dossier contient les maps diffuse, normale OpenGL (`nor_gl`) et roughness en JPG 1k. Pour `beige_wall_001` et `roof_tiles_14`, une dérivée en niveaux de gris de la map diffuse (`*_gray_1k.jpg`) est également fournie afin de préserver les couleurs `building:color` et `roof:color` des objets OSM. La façade utilise une variante adoucie du plâtre peint, avec un contraste réduit.

## Environnement

- `kloofendal_48d_partly_cloudy_puresky` — Kloofendal 48d Partly Cloudy (Pure Sky), Greg Zaal (original), Jarod Guest (retouches du ciel). Source : https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky
- Fichier HDR 1k dans `hdri/`.

## Modèle 3D

- `painted_wooden_bench` — Painted Wooden Bench, Kirill Sannikov. Source : https://polyhaven.com/a/painted_wooden_bench
- Fichiers glTF 1k, buffer et textures inclus dans `models/painted_wooden_bench/`.

Les assets procéduraux existants dans `src/` restent utilisés en repli si un asset local ne peut pas être chargé.
