# Modèles 3D des voitures de course

Dépose ici les fichiers `.glb` avec **exactement** ces noms. Un fichier absent ou illisible n'empêche rien : la voiture de course garde alors son modèle d'origine.

| Voiture (type) | Fichier | Modèle | Licence |
|---|---|---|---|
| Fulmine Saetta (`super`) | `super.glb` | Kenney, Futuristic Race Car (`race-future.glb`) | CC0 |
| Sport (`sport`) | `sport.glb` | Kenney, Race Car (`race.glb`) | CC0 |
| Coupé Thunder V8 (`coupe`) | `coupe.glb` | Kenney, Sedan Sports (`sedan-sports.glb`) | CC0 |
| Muscle car (`muscle`) | `muscle.glb` | Sketchfab « Classic Muscle car » par **Lexyc16** | **CC BY 4.0 : crédit obligatoire** |
| Berline (`sedan2`) | `sedan2.glb` | Kenney, Sedan (`sedan.glb`) | CC0 |
| Crossover (`cross`) | `cross.glb` | Kenney, SUV Luxury (`suv-luxury.glb`) | CC0 |
| Compacte (`hatch2`) | `hatch2.glb` | Kenney, Hatchback Sports (`hatchback-sports.glb`) | CC0 |
| Citadine (`city`) | `city.glb` | Sketchfab « Mini Car – Stylized Compact Vehicle » par **ARTEL_3D_STUDIO** | **CC BY 4.0 : crédit obligatoire** |
| SUV (`suv`) | `suv.glb` | Kenney, SUV (`suv.glb`) | CC0 |
| Pick-up (`pickup`) | `pickup.glb` | Kenney, Truck (`truck.glb`) | CC0 |

Ajoute aussi le `License.txt` du Kenney Car Kit dans ce dossier.

Sources :
- Kenney Car Kit 3.1 (CC0) : https://kenney.nl/assets/car-kit
- Classic Muscle car, Lexyc16 (CC BY 4.0) : https://sketchfab.com/3d-models/classic-muscle-car-641efc889e5f4543bae51d0922e6f4b3
- Mini Car – Stylized Compact Vehicle, ARTEL_3D_STUDIO (CC BY 4.0) : https://sketchfab.com/3d-models/mini-car-stylized-compact-vehicle-193415be3f8e4350b89256ca76e6fc10

État au 15 décembre 2026 :
- Déposés et branchés : `super`, `sport`, `coupe`, `sedan2`, `cross`, `hatch2`, `suv`, `pickup` (Kenney, CC0). Les GLB utilisent `Textures/colormap.png` : garde ce dossier à côté.
- Manquants : `muscle.glb` et `city.glb` (Sketchfab, compte requis). Ces deux voitures gardent leur modèle d'origine.
- Saetta : le GLB remplace sa carrosserie et ses roues en vue extérieure ; en vue cockpit / capot, le modèle d'origine revient (volant, écran). Les bosses de collision ne s'affichent pas sur le GLB de la Saetta.
- Réglage par voiture : `CarModels.CFG[type]` dans `car-models.js` (`yaw`, `flip`, `sy` pour aplatir la hauteur, `paintHint`).
