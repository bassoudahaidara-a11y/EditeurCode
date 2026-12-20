"""Moteur CPython natif et gestionnaire de paquets Python purs pour EditeurCode."""
import ast
import builtins
import contextlib
import csv
import hashlib
import importlib.metadata
import io
import json
import os
import re
import shutil
import sys
import tempfile
import time
import traceback
import urllib.parse
import urllib.request
import zipfile

_sessions = {}
_input_provider = None
_package_root = None
_original_input = builtins.input
MAX_WHEEL_SIZE = 20 * 1024 * 1024
MAX_OUTPUT_CHARS = 200_000


class _LimitedOutput(io.StringIO):
    def __init__(self):
        super().__init__()
        self.truncated = False
        self.count = 0

    def write(self, value):
        remaining = max(0, MAX_OUTPUT_CHARS - self.count)
        written = min(len(value), remaining)
        if written:
            super().write(value[:written])
            self.count += written
        if len(value) > written:
            self.truncated = True
        return len(value)

    def getvalue(self):
        value = super().getvalue()
        if self.truncated:
            value += "\n[Sortie limitée à 200 000 caractères.]"
        return value


def set_input_provider(provider):
    global _input_provider
    _input_provider = provider


def _input(prompt=""):
    if _input_provider is None:
        raise RuntimeError("La saisie input() n'est pas disponible.")
    answer = _input_provider.readInput(str(prompt))
    if answer is None:
        raise KeyboardInterrupt("Saisie annulée.")
    return str(answer)


builtins.input = _input


def set_storage_root(root):
    """Définit un dossier privé et inscriptible pour les bibliothèques utilisateur."""
    _site(root)
    return True


def _site(root=None):
    global _package_root
    if root:
        _package_root = os.path.join(os.path.abspath(root), "python-packages")
    if not _package_root:
        _package_root = os.path.join(os.path.dirname(__file__), "python-packages")
    os.makedirs(_package_root, exist_ok=True)
    if _package_root not in sys.path:
        sys.path.insert(0, _package_root)
    return _package_root


def _session(folder):
    folder = os.path.abspath(folder)
    os.makedirs(folder, exist_ok=True)
    os.chdir(folder)
    _site()
    if folder not in sys.path:
        sys.path.insert(0, folder)
    if folder not in _sessions:
        _sessions[folder] = {"__name__": "__main__", "__builtins__": builtins}
    return _sessions[folder]


def _error(exc):
    if isinstance(exc, SyntaxError):
        return {"type": type(exc).__name__, "message": exc.msg or str(exc),
                "line": exc.lineno, "offset": exc.offset}
    frames = traceback.extract_tb(exc.__traceback__)
    line = frames[-1].lineno if frames else None
    return {"type": type(exc).__name__, "message": str(exc), "line": line,
            "traceback": "".join(traceback.format_exception(type(exc), exc, exc.__traceback__))}


def _execute(source, filename, folder, mode="exec"):
    out, err = _LimitedOutput(), _LimitedOutput()
    namespace = _session(folder)
    namespace["__file__"] = filename
    started = time.monotonic()
    previous_trace = sys.gettrace()

    def execution_guard(frame, event, arg):
        if event == "line" and time.monotonic() - started > 30:
            raise TimeoutError("Durée maximale de 30 secondes dépassée.")
        return execution_guard

    try:
        sys.settrace(execution_guard)
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            if mode == "repl":
                try:
                    code = compile(source, "<terminal>", "eval")
                except SyntaxError:
                    code = compile(source, "<terminal>", "exec")
                    exec(code, namespace, namespace)
                else:
                    value = eval(code, namespace, namespace)
                    if value is not None:
                        print(repr(value))
            else:
                code = compile(source, filename, "exec")
                exec(code, namespace, namespace)
        result = {"ok": True, "stdout": out.getvalue(), "stderr": err.getvalue()}
    except SystemExit as exc:
        result = {"ok": True, "stdout": out.getvalue(), "stderr": err.getvalue()}
        if exc.code not in (None, 0):
            result["stderr"] += "Programme terminé avec le code : " + str(exc.code)
    except BaseException as exc:
        result = {"ok": False, "stdout": out.getvalue(), "stderr": err.getvalue(), "error": _error(exc)}
    finally:
        sys.settrace(previous_trace)
    return json.dumps(result, ensure_ascii=False)


def run_source(source, filename, folder):
    return _execute(source, filename, folder)


def repl(source, folder):
    return _execute(source, "<terminal>", folder, "repl")


def check_syntax(source, filename="main.py"):
    try:
        ast.parse(source, filename)
        return json.dumps({"ok": True}, ensure_ascii=False)
    except SyntaxError as exc:
        return json.dumps({"ok": False, "error": _error(exc)}, ensure_ascii=False)


def runtime_info():
    return json.dumps({"version": sys.version.split()[0],
                       "implementation": sys.implementation.name,
                       "platform": sys.platform,
                       "executable": sys.executable}, ensure_ascii=False)


def _canonical(name):
    return re.sub(r"[-_.]+", "-", name).lower()


def installed_packages(root=None):
    site = _site(root)
    packages = {}
    for dist in importlib.metadata.distributions(path=[site]):
        name = dist.metadata.get("Name")
        if name:
            packages[_canonical(name)] = (name, dist.version)
    return json.dumps(sorted([list(v) for v in packages.values()], key=lambda x: x[0].lower()),
                      ensure_ascii=False)


def install_package(name, root):
    """Installe uniquement les wheels universelles py3-none-any, sans code natif."""
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,99}", name or ""):
        return json.dumps({"ok": False, "message": "Nom de paquet invalide."}, ensure_ascii=False)
    site = _site(root)
    encoded = urllib.parse.quote(name, safe="")
    url = "https://pypi.org/pypi/" + encoded + "/json"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "EditeurCode/2.1"})
        with urllib.request.urlopen(req, timeout=18) as response:
            info = json.loads(response.read(4 * 1024 * 1024).decode("utf-8"))
        version = info["info"]["version"]
        files = info["releases"].get(version, [])
        wheel = next((x for x in files if x.get("filename", "").endswith(
            ("-py3-none-any.whl", "-py2.py3-none-any.whl"))), None)
        if not wheel:
            return json.dumps({"ok": False, "message":
                "Aucun wheel Python universel disponible pour cette version. Les paquets natifs ou compilés ne peuvent pas être installés ainsi.",
                "version": version}, ensure_ascii=False)
        size = int(wheel.get("size") or 0)
        if size <= 0 or size > MAX_WHEEL_SIZE:
            return json.dumps({"ok": False, "message":
                "Le paquet dépasse la limite de téléchargement de 20 Mo ou sa taille est inconnue."},
                ensure_ascii=False)
        req = urllib.request.Request(wheel["url"], headers={"User-Agent": "EditeurCode/2.1"})
        with urllib.request.urlopen(req, timeout=30) as response:
            data = response.read(MAX_WHEEL_SIZE + 1)
        if len(data) > MAX_WHEEL_SIZE:
            raise ValueError("Archive trop volumineuse.")
        expected_hash = (wheel.get("digests") or {}).get("sha256")
        if expected_hash and hashlib.sha256(data).hexdigest() != expected_hash:
            raise ValueError("La vérification SHA-256 du paquet a échoué.")
        temp = tempfile.mkdtemp(prefix="bh-wheel-", dir=os.path.dirname(site))
        try:
            archive = os.path.join(temp, "package.whl")
            with open(archive, "wb") as f:
                f.write(data)
            with zipfile.ZipFile(archive) as z:
                names = z.namelist()
                if len(names) > 5000:
                    raise ValueError("Archive contenant trop de fichiers.")
                for member in names:
                    target = os.path.realpath(os.path.join(temp, "unpack", member))
                    base = os.path.realpath(os.path.join(temp, "unpack")) + os.sep
                    if not target.startswith(base):
                        raise ValueError("Chemin dangereux dans le wheel.")
                z.extractall(os.path.join(temp, "unpack"))
            unpacked = os.path.join(temp, "unpack")
            metadata_files = [x for x in os.listdir(unpacked) if x.endswith(".dist-info")]
            if not metadata_files:
                raise ValueError("Archive invalide : métadonnées .dist-info absentes.")
            for entry in os.listdir(unpacked):
                src = os.path.join(unpacked, entry)
                if entry.endswith(".data") and os.path.isdir(src):
                    for section in ("purelib", "platlib"):
                        section_dir = os.path.join(src, section)
                        if os.path.isdir(section_dir):
                            for child in os.listdir(section_dir):
                                child_src = os.path.join(section_dir, child)
                                child_dst = os.path.join(site, child)
                                if os.path.isdir(child_src):
                                    shutil.copytree(child_src, child_dst, dirs_exist_ok=True)
                                else:
                                    shutil.copy2(child_src, child_dst)
                    continue
                dst = os.path.join(site, entry)
                if os.path.isdir(src):
                    shutil.copytree(src, dst, dirs_exist_ok=True)
                else:
                    shutil.copy2(src, dst)
        finally:
            shutil.rmtree(temp, ignore_errors=True)
        sys.path_importer_cache.clear()
        importlib.invalidate_caches()
        dist_meta = next((d for d in importlib.metadata.distributions(path=[site])
                          if _canonical(d.metadata.get("Name", "")) == _canonical(name)), None)
        requirements = dist_meta.requires if dist_meta else []
        return json.dumps({"ok": True, "name": name, "version": version,
                           "dependencies": requirements or [],
                           "message": "Paquet installé. Vérifie les dépendances indiquées."},
                          ensure_ascii=False)
    except Exception as exc:
        return json.dumps({"ok": False, "message":
            "Installation impossible : " + str(exc)}, ensure_ascii=False)


def uninstall_package(name, root):
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,99}", name or ""):
        return json.dumps({"ok": False, "message": "Nom de paquet invalide."}, ensure_ascii=False)
    site = _site(root)
    wanted = _canonical(name)
    removed = 0
    for dist in list(importlib.metadata.distributions(path=[site])):
        dist_name = dist.metadata.get("Name", "")
        if _canonical(dist_name) != wanted:
            continue
        record = dist.read_text("RECORD")
        if record:
            for row in csv.reader(io.StringIO(record)):
                if not row:
                    continue
                target = os.path.realpath(os.path.join(site, row[0]))
                if target.startswith(os.path.realpath(site) + os.sep) and os.path.isfile(target):
                    try:
                        os.remove(target)
                        removed += 1
                    except OSError:
                        pass
        info = getattr(dist, "_path", None)
        if info and os.path.isdir(str(info)):
            shutil.rmtree(str(info), ignore_errors=True)
        break
    importlib.invalidate_caches()
    sys.path_importer_cache.clear()
    return json.dumps({"ok": removed > 0, "removed": removed,
                       "message": "Paquet supprimé." if removed else "Paquet non trouvé."},
                      ensure_ascii=False)


def reset_session(folder):
    path = os.path.abspath(folder)
    _sessions.pop(path, None)
    try:
        sys.path.remove(path)
    except ValueError:
        pass
    return True
