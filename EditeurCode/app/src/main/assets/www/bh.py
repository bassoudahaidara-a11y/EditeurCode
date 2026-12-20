import ast
import builtins
import os
import sys
import time
import traceback

import js

LIMITE = 30  # secondes max pour un programme (hors temps passé à répondre à input)
_debut = 0.0
_attente = 0.0


def _tick():
    if time.time() - _debut - _attente > LIMITE:
        raise TimeoutError("boucle trop longue")


class _Garde(ast.NodeTransformer):
    """Ajoute une vérification du temps au début de chaque boucle."""

    def _boucle(self, node):
        self.generic_visit(node)
        appel = ast.Expr(ast.Call(ast.Name("__bh_tick", ast.Load()), [], []))
        ast.copy_location(appel, node)
        node.body.insert(0, appel)
        return node

    visit_While = _boucle
    visit_For = _boucle


def _input(invite=""):
    global _attente
    invite = str(invite)
    print(invite, end="")
    t = time.time()
    r = js.bh_ask(invite)
    _attente += time.time() - t
    if r is None:
        raise KeyboardInterrupt("annulé")
    r = str(r)
    print(r)
    return r


builtins.input = _input


def _erreur(e, nom):
    ligne = None
    if isinstance(e, SyntaxError) and e.lineno:
        ligne = e.lineno
    else:
        for fs in traceback.extract_tb(e.__traceback__):
            if fs.filename == nom:
                ligne = fs.lineno
    brut = "".join(traceback.format_exception_only(type(e), e)).strip()
    return [ligne, type(e).__name__, str(getattr(e, "msg", None) or e), brut]


def dossier(d):
    """Se place dans le dossier du projet et oublie les anciens modules."""
    os.chdir(d)
    if d not in sys.path:
        sys.path.insert(0, d)
    for nom, m in list(sys.modules.items()):
        chemin = getattr(m, "__file__", None) or ""
        if chemin.startswith(d):
            del sys.modules[nom]


def run_file(chemin, nom):
    global _debut, _attente
    with open(chemin, encoding="utf-8") as f:
        src = f.read()
    try:
        arbre = ast.parse(src, nom)
        arbre = _Garde().visit(arbre)
        ast.fix_missing_locations(arbre)
        code = compile(arbre, nom, "exec")
    except SyntaxError as e:
        return _erreur(e, nom)
    g = {"__name__": "__main__", "__file__": nom, "__bh_tick": _tick}
    _debut = time.time()
    _attente = 0.0
    try:
        exec(code, g)
    except SystemExit:
        return None
    except BaseException as e:
        return _erreur(e, nom)
    return None


def check_syntax(src, nom):
    try:
        ast.parse(src, nom)
    except SyntaxError as e:
        return [e.lineno, type(e).__name__, e.msg or "", ""]
    return None


_ns = {"__name__": "__main__"}


def repl(ligne):
    global _debut, _attente
    _debut = time.time()
    _attente = 0.0
    try:
        try:
            code = compile(ligne, "<terminal>", "eval")
        except SyntaxError:
            exec(compile(ligne, "<terminal>", "exec"), _ns)
            return None
        v = eval(code, _ns)
        if v is not None:
            print(repr(v))
    except BaseException as e:
        return _erreur(e, "<terminal>")
    return None
