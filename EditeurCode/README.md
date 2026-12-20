# EditeurCode — environnement de développement Android

EditeurCode est un éditeur de code pour Android avec un interpréteur Python natif et un terminal de projet.

## Moteur Python
- CPython 3.13 embarqué nativement avec Chaquopy 17.2.
- Compilation pour Android ARM64 (arm64-v8a).
- Bibliothèque standard Python disponible, sous réserve des restrictions propres à Android.
- Exécution des scripts hors ligne.
- Console Python persistante par projet.
- La fonction `input()` ouvre une boîte de saisie Android.
- Les projets sont stockés dans l'espace privé de l'application.

## Terminal intégré
Le terminal utilise le shell Android `/system/bin/sh` pour les commandes système disponibles sur l'appareil. Chaque commande démarre dans le dossier du projet et dispose d'un délai maximal de 12 secondes. Les commandes s'exécutent avec les permissions normales de l'application, sans accès root.

Exemples de commandes :
- `help`, `clear`, `pwd`, `ls`
- `cat fichier.py`, `touch fichier.py`, `rm fichier.py`
- `mkdir dossier`, `cp source destination`, `mv source destination`
- `find`, `grep`, `head`, `tail`, `wc`, `date`, `uname`
- `python`, `python fichier.py`, `python --version`
- expressions et instructions Python directement dans la console
- `pip list` pour afficher les bibliothèques Python intégrées

Les outils présents dans le shell Android dépendent de la version du système. Ce n'est pas une distribution Linux complète et les commandes propres à Termux ne sont pas automatiquement disponibles.

## Bibliothèques Python
Chaquopy intègre les dépendances pendant la compilation. Pour ajouter une bibliothèque, déclare-la dans le bloc `pip` de `app/build.gradle.kts`, puis recompile l'APK :

```kotlin
chaquopy {
    defaultConfig {
        version = "3.13"
        pip {
            install("requests")
        }
    }
}
```

Toutes les bibliothèques PyPI ne sont pas compatibles Android. Les extensions natives doivent proposer une version compatible Android ARM64. L'installation arbitraire d'un paquet directement depuis le terminal de l'application n'est pas encore prise en charge.

## Compilation APK
Le workflow GitHub Actions est dans `.github/workflows/build.yml`.
1. Ouvrir l'onglet **Actions** du dépôt.
2. Lancer **Build APK** sur la branche `master`.
3. Télécharger l'artifact `EditeurCode-apk` lorsque la compilation réussit.

## Technologies
- Kotlin et Android
- WebView pour l'interface
- CPython 3.13 via Chaquopy 17.2
- Gradle 8.7
- Android Gradle Plugin 8.5.2
