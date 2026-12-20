# EditeurCode 3.0 — éditeur Python pour Android

EditeurCode est un **éditeur de code uniquement**. Il permet d'écrire, organiser et exporter des fichiers Python. Il ne contient aucun interpréteur, terminal, compilateur ni gestionnaire de paquets.

## Philosophie
- Écrire le code dans EditeurCode.
- Enregistrer les fichiers `.py`.
- Exporter le fichier ou le projet.
- Ouvrir le fichier dans Termux pour l'exécuter avec le vrai Python de Termux et installer les bibliothèques avec `pip`.

## Éditeur
- Coloration syntaxique Python : mots-clés, fonctions intégrées, fonctions, chaînes, nombres et commentaires.
- Numéros de lignes et guides visuels d'indentation.
- Ligne active, position du curseur et taille du texte réglable.
- Suggestions de code pendant la frappe : mots-clés, fonctions intégrées, modules courants, mots déjà utilisés et structures Python.
- Modèles de code pour `def`, `class`, `if`, `for`, `while`, `try`, `with`, `print` et le point d'entrée `__main__`.
- Indentation automatique après les deux-points, fermeture automatique des parenthèses et guillemets, retrait avec Tab/Retour arrière.
- Vérifications visuelles élémentaires : parenthèses, guillemets et deux-points probablement manquants. Ce n'est pas un interpréteur ni un analyseur syntaxique Python complet.

## Fichiers et dossiers
- Création, renommage et suppression de projets, fichiers Python et sous-dossiers.
- Plusieurs fichiers ouverts sous forme d'onglets.
- Renommage et suppression de fichiers.
- Sauvegarde automatique pendant la frappe et lorsque l'application passe en arrière-plan.
- Import d'un fichier `.py` depuis le stockage Android.
- Import d'anciennes archives ZIP de projet, avec contrôle des chemins, maximum 5 000 entrées et 50 Mo décompressés. Seuls les fichiers `.py` sont récupérés.
- Export d'un fichier `.py` avec le sélecteur de documents Android.
- Export d'un projet entier en archive ZIP.

## Utilisation avec Termux
1. Dans EditeurCode, ouvre le projet et le fichier Python.
2. Appuie sur **Enregistrer une copie .py** dans l'explorateur de fichiers.
3. Choisis un emplacement accessible dans le stockage partagé, par exemple Documents.
4. Dans Termux, autorise l'accès au stockage avec `termux-setup-storage` si ce n'est pas déjà fait.
5. Va dans le dossier où tu as enregistré le fichier, puis exécute-le avec `python nom_du_fichier.py`.
6. Installe les bibliothèques dans Termux avec `python -m pip install nom_du_paquet`, selon la compatibilité du paquet avec Termux.

Exemple de chemin habituel après avoir choisi Documents :
`~/storage/shared/Documents/mon_fichier.py`

## Architecture
- Kotlin et Android pour les fichiers, les importations et les exportations.
- WebView locale pour l'interface et l'éditeur.
- Aucune dépendance Chaquopy, aucun CPython embarqué, aucun accès réseau nécessaire.
- Les fichiers du projet sont conservés dans l'espace privé de l'application jusqu'à leur exportation.
- Avant une mise à jour, exporte les anciens projets en ZIP si Android demande de désinstaller l'ancienne application. La nouvelle version sait réimporter ces archives.

## Limites
- Les suggestions sont un système d'autocomplétion intégré, pas l'IntelliSense complet de VS Code ni un serveur de langage Python.
- Les diagnostics sont des vérifications simples et peuvent signaler des avertissements approximatifs.
- L'exécution et l'installation des bibliothèques se font dans Termux, pas dans EditeurCode.
