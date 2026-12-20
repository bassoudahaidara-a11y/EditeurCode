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

- Historique des dernières commandes avec les flèches haut/bas.
- Sortie standard et erreurs affichées dans le terminal.
- Limite de 12 secondes par commande pour éviter de bloquer l'application.
- Les commandes s'exécutent avec les permissions normales de l'application, sans root.

**Important :** le shell Android n'est pas Termux et ne fournit pas automatiquement Linux, Git, Node.js, Java, C/C++, PHP ou Ruby. Ajouter un nom de commande à la liste de l'interface ne l'installe pas sur Android : l'exécutable doit déjà être disponible dans le système.

### Projets
- Chaque projet reste dans l'espace privé de l'application.
- Export d'un projet complet en archive ZIP via le menu de partage Android.
- Les sous-dossiers créés dans le projet sont inclus dans l'archive.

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
