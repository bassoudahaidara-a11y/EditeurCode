# EditeurCode 3.3 — éditeur Python hors ligne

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

## Dossier partagé et Termux
Au premier usage, choisis depuis l'écran d'accueil un dossier de stockage partagé avec le sélecteur Android. L'application crée `EditeurCode/` puis y synchronise les projets et leurs fichiers `.py`. Les projets privés existants sont copiés lors du choix du dossier. Dans Termux, exécute `termux-setup-storage`, puis retrouve les fichiers dans `~/storage/shared/EditeurCode/` (ou le chemin correspondant au dossier choisi).

L'option « Exporter le code en .txt » crée une copie texte lisible, tandis que « Enregistrer une copie .py » conserve le fichier Python exécutable et l'export ZIP conserve le projet.

## Utilisation avec Termux
Exporte un fichier .py vers Documents puis exécute-le dans Termux avec `python nom_du_fichier.py`. Installe les bibliothèques uniquement dans Termux avec `python -m pip install nom_du_paquet`.

## Limites assumées
- Les suggestions, inférences de types et diagnostics sont légers et statiques ; ils ne chargent pas les paquets installés dans Termux.
- La documentation locale n'embarque pas toute la documentation officielle de Python.
- Le formatage ne prétend pas remplacer Black, Ruff ou un IDE complet.
- Les originaux restent dans l'espace privé de l'application et sont synchronisés dans le dossier partagé sélectionné. La synchronisation nécessite que l'autorisation Android sur ce dossier reste valide.
- Aucun autre langage n'est pris en charge et aucune exécution de code n'est intégrée.
