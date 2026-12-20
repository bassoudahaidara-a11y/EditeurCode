# EditeurCode 3.1 — éditeur Python pour Android

EditeurCode est un éditeur **Python uniquement**. Il écrit, organise, analyse et exporte des fichiers .py. Il ne contient aucun interpréteur, terminal, compilateur ni gestionnaire de paquets.

## Les huit améliorations Python
1. Autocomplétion contextuelle : mots-clés, fonctions intégrées, modules connus, membres de modules, imports et symboles locaux détectés.
2. Analyse statique : délimiteurs, chaînes, blocs, deux-points, indentation mixte et définitions répétées. C'est un analyseur léger, pas le parseur CPython complet.
3. Indentation automatique existante et normalisation manuelle de l'indentation.
4. Navigation vers une ligne, une fonction ou une classe détectée.
5. Documentation locale rapide sur les mots-clés, fonctions intégrées et modules courants.
6. Recherche de texte dans tous les fichiers Python du projet.
7. Formatage prudent : espaces homogènes et suppression des espaces finaux, sans réécrire la structure ; ce n'est pas un remplacement de Black ou Ruff.
8. Historique local des 20 dernières versions enregistrées par fichier, avec restauration.

## Utilisation avec Termux
Exporte un fichier .py vers Documents puis exécute-le dans Termux avec python nom_du_fichier.py. Installe les bibliothèques uniquement dans Termux avec python -m pip install nom_du_paquet.

## Architecture et limites
- Kotlin/Android gère les fichiers et les échanges avec le stockage.
- WebView locale et moteur JavaScript PythonEditorEngine, sans réseau.
- Aucun autre langage n'est pris en charge.
- Les suggestions et diagnostics sont statiques. Ils ne lisent pas les bibliothèques installées dans Termux et ne remplacent pas Pylance, Ruff ou le parseur CPython.
- Les projets restent dans l'espace privé de l'application jusqu'à leur exportation.
