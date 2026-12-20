# Mon éditeur de code (Android)

Éditeur Python pour téléphone, avec le vrai Python intégré (Pyodide 0.26.4). Fonctionne sans internet.

## Fabriquer l'APK (GitHub Actions)
1. Crée un dépôt GitHub (par exemple EditeurCode).
2. Envoie tout le contenu de ce dossier dans le dépôt (y compris le dossier .github).
3. Onglet Actions, workflow « Build APK », bouton Run workflow.
4. Quand c'est vert, télécharge l'artifact « EditeurCode-apk » et installe app-debug.apk.

## Contenu
- app/src/main/java : MainActivity.kt (dossiers et fichiers réels sur le téléphone, fenêtre pour input())
- app/src/main/assets/www : interface (index.html, style.css, app.js) et bh.py (exécution Python)
- app/src/main/assets/www/pyodide : le moteur Python
