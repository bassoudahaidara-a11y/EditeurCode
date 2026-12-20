# EditeurCode — environnement Python Android

EditeurCode est un éditeur et environnement d'apprentissage Python pour Android.

## Moteur Python
- CPython 3.13 embarqué nativement dans l'application avec Chaquopy.
- Architecture Android ARM64 (arm64-v8a).
- Bibliothèque standard Python disponible, sous réserve des restrictions Android.
- Exécution hors ligne des scripts.
- Console Python persistante par projet.
- La fonction `input()` affiche une boîte de saisie Android.
- Les projets et fichiers sont conservés dans l'espace privé de l'application.

## Terminal intégré
Le terminal est une console de développement propre à EditeurCode, et non un shell Linux complet. Il comprend notamment :
- `help`, `clear`, `pwd`, `ls`
- `cat fichier.py`, `touch fichier.py`, `rm fichier.py`
- `echo texte`
- `python`, `python fichier.py`, `python --version`
- les expressions et instructions Python directement dans la console
- `pip list` pour afficher les paquets intégrés

Les commandes système Linux et les commandes Termux ne sont pas exécutées par ce terminal.

## Installer des bibliothèques Python
Les dépendances tierces doivent être déclarées dans le bloc `chaquopy.defaultConfig.pip` de `app/build.gradle.kts`, puis intégrées lors d'une nouvelle compilation. Exemple :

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

Toutes les bibliothèques PyPI ne sont pas compatibles Android. Les paquets avec extensions natives doivent fournir une roue compatible avec Android et ARM64. L'installation arbitraire de paquets directement depuis le terminal de l'application n'est pas encore prise en charge.

## Compilation APK
Le workflow GitHub Actions se trouve dans `.github/workflows/build.yml`.
1. Ouvrir l'onglet **Actions** du dépôt.
2. Lancer **Build APK** sur la branche `master`.
3. Télécharger l'artifact `EditeurCode-apk` après réussite du workflow.

## Technologies
- Kotlin / Android
- WebView pour l'interface d'édition
- CPython 3.13 via Chaquopy 17.2
- Gradle 8.7 / Android Gradle Plugin 8.5.2
