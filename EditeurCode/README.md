# EditeurCode 3.2 — éditeur Python hors ligne

EditeurCode est un éditeur **Python uniquement** pour Android. Il permet d'écrire, organiser, analyser et exporter des fichiers .py. Il ne contient aucun interpréteur, terminal, compilateur ni gestionnaire de paquets.

## Renforcements Python 3.2
1. Coloration améliorée : f-strings, chaînes préfixées, décorateurs, nombres, opérateurs, fonctions, classes et méthodes spéciales.
2. Complétion contextuelle : mots-clés, fonctions intégrées, modules, membres, méthodes usuelles des listes/dictionnaires/chaînes/ensembles, paramètres et variables locales avec quelques inférences de type.
3. Analyse statique renforcée : chaînes non terminées, parenthèses, crochets, accolades, deux-points, blocs sans indentation, return/yield hors fonction, break/continue suspects, définitions et imports répétés. Il s'agit d'heuristiques hors ligne, pas du parseur CPython.
4. Indentation : tabulation, indentation automatique, fermeture des délimiteurs et normalisation prudente des espaces.
5. Recherche et remplacement dans tous les fichiers .py du projet.
6. Protection des modifications : sauvegarde automatique, état modifié visible et blocage de navigation si l'écriture échoue.
7. Documentation locale enrichie : signatures et descriptions de fonctions intégrées, mots-clés et modules connus.
8. Navigation : structure fonctions/classes, recherche des références d'un identifiant dans le projet, accès direct à une ligne.

## Utilisation avec Termux
Exporte un fichier .py vers Documents puis exécute-le dans Termux avec `python nom_du_fichier.py`. Installe les bibliothèques uniquement dans Termux avec `python -m pip install nom_du_paquet`.

## Limites assumées
- Les suggestions, inférences de types et diagnostics sont légers et statiques ; ils ne chargent pas les paquets installés dans Termux.
- La documentation locale n'embarque pas toute la documentation officielle de Python.
- Le formatage ne prétend pas remplacer Black, Ruff ou un IDE complet.
- Les projets restent dans l'espace privé de l'application jusqu'à leur export.
- Aucun autre langage n'est pris en charge et aucune exécution de code n'est intégrée.
