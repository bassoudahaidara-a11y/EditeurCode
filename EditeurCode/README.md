# EditeurCode — environnement de développement Android

EditeurCode est un environnement de programmation Android orienté vers Python, avec éditeur, projets locaux, console interactive et accès au shell Android.

## Fonctionnalités

### Éditeur
- Éditeur avec coloration syntaxique Python, numéros de lignes et détection de plusieurs erreurs courantes.
- Indentation automatique, touches rapides, parenthèses et guillemets automatiques en option.
- Plusieurs fichiers par projet, ouverture, création, suppression, renommage et partage d'un fichier.
- Sauvegarde automatique pendant l'édition et lorsque l'application passe en arrière-plan.
- Thème clair/sombre, taille de texte et préférences mémorisées.

### Python natif
- CPython 3.13 intégré avec Chaquopy 17.2, compilé pour Android ARM64 (`arm64-v8a`).
- Exécution hors ligne des scripts et console Python persistante par projet.
- Limite de 30 secondes pour interrompre les boucles Python qui tournent sans fin (les appels bloqués dans du code natif ne sont pas toujours interruptibles).
- Sorties du terminal Python limitées à 200 000 caractères par flux pour protéger la mémoire du téléphone.
- `input()` affiche une boîte de saisie Android.
- Commandes prises en charge : `python`, `python fichier.py`, `python -c "print(2+3)"`, `python --version`.
- Les paquets Python installés par l'utilisateur sont conservés dans le stockage privé de l'application.

### Gestion des paquets Python
- `pip list`, `pip freeze`, `pip install nom`, `pip uninstall nom`.
- Téléchargement depuis PyPI lorsque la connexion Internet est disponible.
- Installation limitée aux wheels universels `py3-none-any` et `py2.py3-none-any`, avec une taille maximale de 20 Mo.
- Les dépendances annoncées par un paquet sont affichées, mais doivent être installées séparément.
- Les paquets contenant du code natif (par exemple certaines bibliothèques scientifiques) ne peuvent pas être installés par ce gestionnaire. Ils doivent être intégrés avec Chaquopy au moment de la construction, s'ils sont compatibles Android/ARM64.

### Terminal Android
Le terminal exécute les commandes disponibles dans `/system/bin/sh`, dans le dossier du projet. Il comprend notamment les commandes usuelles `pwd`, `ls`, `cat`, `touch`, `rm`, `mkdir`, `cp`, `mv`, `find`, `grep`, `head`, `tail`, `wc`, `date`, `uname`, `tar`, `zip` et `unzip`, si elles sont présentes sur l'appareil.

- Historique des dernières commandes avec les flèches haut/bas ou la commande `history`.
- Navigation dans les sous-dossiers avec `cd`.
- Sortie standard et erreurs affichées dans le terminal.
- Limite de 12 secondes par commande pour éviter de bloquer l'application.
- Les commandes s'exécutent avec les permissions normales de l'application, sans root.

**Important :** le shell Android n'est pas Termux et ne fournit pas automatiquement Linux, Git, Node.js, Java, C/C++, PHP ou Ruby. Ajouter un nom de commande à la liste de l'interface ne l'installe pas sur Android : l'exécutable doit déjà être disponible dans le système.

### Projets
- Chaque projet reste dans l'espace privé de l'application.
- Import d'une archive ZIP avec vérification des chemins, limite de 5 000 entrées et 50 Mo décompressés.
- Liste récursive des fichiers du projet, y compris dans les sous-dossiers.
- Export d'un projet complet en archive ZIP via le menu de partage Android.
- Les sous-dossiers et fichiers imbriqués sont inclus dans l'import et l'export.

## Nature du moteur Python

Le moteur est **CPython 3.13 réel**, intégré à l'application Android avec Chaquopy. Il n'est pas un interpréteur WebAssembly, mais il ne s'agit pas non plus d'une installation Python système accessible à toutes les autres applications : son exécutable et ses bibliothèques vivent dans l'espace privé d'EditeurCode.

## Limites connues
- La compilation confirme que le code Android est constructible, mais un test sur le téléphone physique reste nécessaire.
- Certaines fonctions de la bibliothèque standard Python ne sont pas disponibles sur Android (par exemple les interfaces graphiques de bureau comme Tkinter).
- Les bibliothèques Python qui exigent des extensions natives doivent avoir une distribution Android compatible.
- Le terminal ne remplace pas une distribution Linux complète ni Termux.

## Construction de l'APK
Le workflow GitHub Actions est défini dans `.github/workflows/build.yml`. Il construit l'APK de débogage et publie l'artifact `EditeurCode-apk`.

## Technologies
- Kotlin et Android
- WebView et JavaScript pour l'interface
- CPython 3.13 via Chaquopy 17.2
- Android Gradle Plugin 8.5.2
- Gradle 8.7
