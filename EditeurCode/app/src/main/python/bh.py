"""Native CPython execution bridge for EditeurCode."""
import ast
import builtins
import contextlib
import importlib.metadata
import io
import json
import os
import sys
import traceback

_sessions = {}
_input_provider = None
_original_input = builtins.input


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


def _session(folder):
    folder = os.path.abspath(folder)
    os.makedirs(folder, exist_ok=True)
    os.chdir(folder)
    if folder not in sys.path:
        sys.path.insert(0, folder)
    if folder not in _sessions:
        _sessions[folder] = {"__name__": "__main__", "__builtins__": builtins}
    return _sessions[folder]


def _error(exc):
    if isinstance(exc, SyntaxError):
        return {
            "type": type(exc).__name__,
            "message": exc.msg or str(exc),
            "line": exc.lineno,
            "offset": exc.offset,
        }
    frames = traceback.extract_tb(exc.__traceback__)
    line = frames[-1].lineno if frames else None
    return {
        "type": type(exc).__name__,
        "message": str(exc),
        "line": line,
        "traceback": "".join(traceback.format_exception(type(exc), exc, exc.__traceback__)),
    }


def _execute(source, filename, folder, mode="exec"):
    out, err = io.StringIO(), io.StringIO()
    namespace = _session(folder)
    namespace["__file__"] = filename
    try:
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
    return json.dumps({
        "version": sys.version.split()[0],
        "implementation": sys.implementation.name,
        "platform": sys.platform,
        "executable": sys.executable,
    }, ensure_ascii=False)


def installed_packages():
    packages = sorted(
        (dist.metadata.get("Name", dist.name), dist.version)
        for dist in importlib.metadata.distributions()
        if dist.metadata.get("Name")
    )
    return json.dumps(packages, ensure_ascii=False)


def reset_session(folder):
    _sessions.pop(os.path.abspath(folder), None)
    return True
