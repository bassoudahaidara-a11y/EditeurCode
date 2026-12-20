"use strict";
const $ = id => document.getElementById(id);
const A = window.Android;
const IC = n => '<svg class="i"><use href="#i-' + n + '"/></svg>';
const esc = t => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const clean = s => s.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9_.\-]+/g, "-").replace(/^[-.]+/, "").slice(0, 60);
const norm = s => s.toLowerCase().replace(/[-_.]+/g, "-");

/* ---------- Réglages ---------- */
const DEF = { ext: { couleurs: 1, correcteur: 1, auto: 0, snip: 1, clair: 0, grand: 0 }, rules: { colon: 1, indent: 1, quotes: 1, lower: 1 } };
let S = JSON.parse(JSON.stringify(DEF));
try {
  const r = JSON.parse(localStorage.getItem("bh.set") || "null");
  if (r) S = { ext: Object.assign({}, DEF.ext, r.ext), rules: Object.assign({}, DEF.rules, r.rules) };
} catch (e) {}
const saveSet = () => { try { localStorage.setItem("bh.set", JSON.stringify(S)); } catch (e) {} };
const EXT = [
  ["couleurs", "Couleurs du code", "Colore def, if, print et les textes."],
  ["correcteur", "Correcteur en tapant", "Souligne les erreurs pendant que tu écris."],
  ["snip", "Modèles et suggestions", "Propose la fin des mots et des modèles (def, for, while…)."],
  ["auto", "Fermeture automatique", "Ajoute ) ou \" quand tu tapes ( ou \"."],
  ["grand", "Grand texte", "Des lettres plus grandes dans l’éditeur."],
  ["clair", "Thème clair", "Fond clair pour la lumière du jour."]
];
const RULES = [
  ["colon", "Deux-points obligatoires", "if, while, def, for et else finissent par :"],
  ["indent", "Indentation après :", "La ligne suivante est décalée de 4 espaces."],
  ["quotes", "Guillemets et parenthèses", "Tout ce qui s’ouvre doit se fermer."],
  ["lower", "Variables en minuscules", "nom = 1, pas Nom = 1."]
];
function theme() {
  document.documentElement.dataset.theme = S.ext.clair ? "light" : "dark";
  document.documentElement.dataset.size = S.ext.grand ? "big" : "";
  try { A.setTheme(!!S.ext.clair); } catch (e) {}
}

/* ---------- Écrans et fenêtre de saisie ---------- */
function show(id) { document.querySelectorAll(".screen").forEach(x => x.classList.toggle("on", x.id === id)); }
let mcb = null;
function ask(title, ph, cb, confirmOnly) {
  $("mt").textContent = title;
  const mi = $("mi");
  mi.style.display = confirmOnly ? "none" : "";
  mi.placeholder = ph || "";
  mi.value = "";
  $("mo").textContent = confirmOnly ? "Supprimer" : "Créer";
  mcb = cb;
  $("md").classList.add("on");
  if (!confirmOnly) setTimeout(() => mi.focus(), 60);
}
const confirmBox = (msg, cb) => ask(msg, "", cb, true);
const closeAsk = () => $("md").classList.remove("on");
$("mx").onclick = closeAsk;
$("mo").onclick = () => { const v = $("mi").value; closeAsk(); if (mcb) mcb(v); };
$("mi").addEventListener("keydown", e => { if (e.key === "Enter") $("mo").click(); });

/* ---------- Dossiers et fichiers ---------- */
let fold = null, cur = null, files = [];
const ta = $("ta");
function saveNow() { if (cur && fold) { try { A.write(fold, cur, ta.value); } catch (e) {} } }
function recents() {
  const box = $("rc");
  box.innerHTML = "";
  let list = [];
  try { list = JSON.parse(A.folders()); } catch (e) {}
  list.forEach(f => {
    const r = document.createElement("div");
    r.className = "fr";
    const b = document.createElement("button");
    b.className = "big";
    b.innerHTML = '<span class="ci">' + IC("fo") + "</span><span><b>" + esc(f.name) + "</b><small>" + f.n + (f.n > 1 ? " fichiers" : " fichier") + "</small></span>";
    b.onclick = () => openFolder(f.name);
    const d = document.createElement("button");
    d.className = "ib";
    d.setAttribute("aria-label", "Supprimer " + f.name);
    d.innerHTML = IC("bin");
    d.onclick = () => confirmBox("Supprimer le dossier « " + f.name + " » et ses fichiers ?", () => { A.deleteFolder(f.name); recents(); });
    r.appendChild(b);
    r.appendChild(d);
    box.appendChild(r);
  });
}
function openFolder(n) {
  saveNow();
  fold = n;
  try { files = JSON.parse(A.files(n)); } catch (e) { files = []; }
  if (!files.length) { A.write(n, "main.py", ""); files = ["main.py"]; }
  cur = null;
  show("ws");
  termOpen(false);
  openFile(files[0]);
}
function openFile(f) {
  saveNow();
  cur = f;
  ta.value = A.read(fold, f);
  $("fname").textContent = fold + " / " + f;
  renderTabs();
  pyErr = null;
  render();
  renderKeys();
  sync();
  schedCheck();
}
function renderTabs() {
  const t = $("tabs");
  t.innerHTML = "";
  files.forEach(k => {
    const b = document.createElement("button");
    b.textContent = k;
    if (k === cur) b.className = "on";
    b.onclick = () => openFile(k);
    t.appendChild(b);
  });
}
function newFile(v) {
  let n = clean(v);
  if (!n) return;
  if (!/\.[A-Za-z0-9]+$/.test(n)) n += ".py";
  if (!files.includes(n)) { A.write(fold, n, ""); files.push(n); files.sort(); }
  openFile(n);
}
$("nw").onclick = () => ask("Nom du nouveau dossier", "mes-projets", v => {
  const n = clean(v);
  if (!n) return;
  A.createFolder(n);
  recents();
  openFolder(n);
});
$("op").onclick = () => $("rh").scrollIntoView({ behavior: "smooth" });
$("im").onclick = () => ask("Nom du projet importé", "mon-projet", v => {
  const n = clean(v);
  if (!n) return;
  try { A.importProject(n); } catch (e) { say("Import impossible : " + e.message, "err"); }
});
$("bk").onclick = () => { saveNow(); recents(); show("home"); };

/* ---------- Couleurs et correcteur ---------- */
const KW = ["def", "return", "if", "elif", "else", "while", "for", "in", "break", "continue", "import", "from", "as", "and", "or", "not", "True", "False", "None", "class", "try", "except", "finally", "pass", "with", "lambda", "raise", "async", "await", "yield", "assert", "del", "global", "nonlocal", "is", "match", "case"];
const BI = ["print", "input", "int", "str", "len", "range", "float", "list", "dict", "set", "tuple", "open", "sum", "min", "max", "abs", "round", "sorted", "enumerate", "zip", "type", "bool", "bytes", "bytearray", "complex", "object", "super", "isinstance", "issubclass", "map", "filter", "any", "all", "next", "iter", "reversed", "property", "classmethod", "staticmethod"];
const KWre = new RegExp("^(" + KW.join("|") + ")$"), BIre = new RegExp("^(" + BI.join("|") + ")$");
function hi(t) {
  if (!S.ext.couleurs) return esc(t);
  const re = /(#.*)|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)\b/g;
  let o = "", l = 0, m;
  while ((m = re.exec(t))) {
    o += esc(t.slice(l, m.index));
    const x = esc(m[0]);
    if (m[1]) o += '<span class="c">' + x + "</span>";
    else if (m[2]) o += '<span class="s">' + x + "</span>";
    else if (m[3]) o += '<span class="n">' + x + "</span>";
    else if (KWre.test(m[4])) o += '<span class="k">' + x + "</span>";
    else if (BIre.test(m[4])) o += '<span class="b">' + x + "</span>";
    else o += x;
    l = re.lastIndex;
  }
  return o + esc(t.slice(l));
}
function scan(raw) {
  let q = null, o = "", par = 0;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (q) { if (c === "\\") { i++; continue; } if (c === q) q = null; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === "#") break;
    else { o += c; if (c === "(") par++; if (c === ")") par--; }
  }
  return { code: o, open: !!q, par };
}
function check(t) {
  const R = S.rules, L = t.split("\n"), P = [];
  let depth = 0, pc = false, pi = 0;
  L.forEach((raw, i) => {
    const n = i + 1, s = scan(raw), tr = s.code.trim();
    if (!tr) return;
    const ind = raw.match(/^ */)[0].length;
    if (R.indent && pc && ind <= pi) P.push([n, "Indentation manquante : décale cette ligne de 4 espaces."]);
    if (R.quotes && s.open) P.push([n, "Guillemet non fermé."]);
    depth += s.par;
    if (R.colon && /^(if|elif|while|for|def|class|else|try|except|finally)\b/.test(tr) && !tr.endsWith(":")) P.push([n, "Il manque « : » à la fin de la ligne."]);
    if (R.lower && /^[A-Z]\w*\s*=(?!=)/.test(tr)) P.push([n, "Écris le nom de la variable en minuscules."]);
    pc = tr.endsWith(":");
    pi = ind;
  });
  if (R.quotes && depth !== 0) P.push([L.length, depth > 0 ? "Parenthèse non fermée." : "Parenthèse en trop."]);
  return P;
}
function frSyntax(m) {
  if (/expected ':'/.test(m)) return "Il manque « : » à la fin de la ligne.";
  if (/unterminated string/.test(m)) return "Guillemet non fermé.";
  if (/was never closed/.test(m)) { const q = m.match(/'(.)'/); return "Il manque de fermer « " + (q ? q[1] : "(") + " »."; }
  if (/unmatched/.test(m)) return "Une parenthèse ou un crochet est en trop.";
  if (/unexpected indent/.test(m)) return "Il y a des espaces en trop au début de la ligne.";
  if (/expected an indented block/.test(m)) return "Il manque l’indentation : décale la ligne de 4 espaces.";
  if (/unindent does not match/.test(m)) return "L’indentation ne correspond pas aux lignes d’avant.";
  if (/Missing parentheses/.test(m)) return "Écris print avec des parenthèses : print(...).";
  if (/forgot a comma/.test(m)) return "Il manque peut-être une virgule.";
  if (/cannot assign/.test(m)) return "On ne peut pas mettre une valeur ici.";
  if (/invalid syntax/.test(m)) return "Cette ligne est mal écrite. Vérifie-la.";
  return m;
}
let pyErr = null, chkT = null, probs = [];
function problems() {
  if (!S.ext.correcteur) return [];
  const P = [];
  if (pyErr && pyErr.line) P.push([pyErr.line, frSyntax(pyErr.message || "")]);
  check(ta.value).forEach(p => { if (!pyErr || p[0] !== pyErr.line) P.push(p); });
  return P.sort((a, b) => a[0] - b[0]);
}
function render() {
  const t = ta.value;
  probs = problems();
  const bad = new Set(probs.map(p => p[0]));
  $("hl").innerHTML = hi(t).split("\n").map((x, i) => bad.has(i + 1) ? '<span class="sq">' + x + "</span>" : x).join("\n") + "\n";
  $("gut").textContent = t.split("\n").map((_, i) => i + 1).join("\n");
  const st = $("st");
  st.classList.toggle("bad", probs.length > 0);
  $("stx").textContent = !S.ext.correcteur ? "Correcteur retiré" : probs.length ? probs.length + (probs.length > 1 ? " problèmes" : " problème") : "Aucun problème";
  $("pp").innerHTML = probs.length ? probs.map(p => "<div>Ligne " + p[0] + " : " + esc(p[1]) + "</div>").join("") : '<span class="mt">Aucun problème.</span>';
}
function schedCheck() {
  clearTimeout(chkT);
  chkT = setTimeout(() => {
    if (!S.ext.correcteur) { pyErr = null; render(); return; }
    try {
      const r = JSON.parse(A.pythonCheck(ta.value, cur || "main.py"));
      pyErr = r.ok ? null : r.error;
    } catch (e) { pyErr = null; }
    render();
  }, 450);
}
function sync() {
  $("hl").scrollTop = ta.scrollTop;
  $("hl").scrollLeft = ta.scrollLeft;
  $("gut").scrollTop = ta.scrollTop;
}
$("st").onclick = () => $("pp").classList.toggle("on");

/* ---------- Saisie : touches, suggestions, indentation ---------- */
const SNIP = {
  def: "def fonction():\n    ",
  for: "for i in range(10):\n    ",
  while: "while condition:\n    ",
  if: "if condition:\n    ",
  class: "class Nom:\n    ",
  try: "try:\n    \nexcept:\n    ",
  print: 'print("")'
};
function ins(s, from) {
  const a = ta.selectionStart;
  ta.setRangeText(s, from === undefined ? a : from, ta.selectionEnd, "end");
  ta.dispatchEvent(new Event("input"));
}
function chip(label, fn, cls) {
  const b = document.createElement("button");
  b.textContent = label;
  b.className = "mono" + (cls ? " " + cls : "");
  b.onpointerdown = e => e.preventDefault();
  b.onclick = fn;
  $("keys").appendChild(b);
}
function renderKeys() {
  $("keys").innerHTML = "";
  const a = ta.selectionStart, m = ta.value.slice(0, a).match(/[A-Za-z_]\w*$/);
  let n = 0;
  if (S.ext.snip && m) {
    const w = m[0], from = a - w.length;
    if (SNIP[w]) { chip("Modèle : " + w, () => ins(SNIP[w], from), "sg"); n++; }
    if (w.length >= 2) {
      const pool = new Set(KW.concat(BI, ta.value.match(/[A-Za-z_]\w{2,}/g) || []));
      [...pool].filter(p => p.startsWith(w) && p !== w).sort((x, y) => x.length - y.length).slice(0, 5).forEach(p => { chip(p, () => ins(p, from), "sg"); n++; });
    }
  }
  if (!n) ["Tab", "(", ")", ":", '"', "'", "#", "=", "[", "]", "+", "-"].forEach(k => chip(k, () => ins(k === "Tab" ? "    " : k)));
}
ta.addEventListener("input", () => {
  clearTimeout(svT);
  svT = setTimeout(saveNow, 350);
  render();
  renderKeys();
  schedCheck();
});
let svT = null;
ta.addEventListener("scroll", sync);
ta.addEventListener("keyup", renderKeys);
ta.addEventListener("click", renderKeys);
ta.addEventListener("keydown", e => {
  const a = ta.selectionStart, v = ta.value;
  if (e.key === "Tab") { e.preventDefault(); ins("    "); return; }
  if (e.key === "Enter") {
    e.preventDefault();
    const ls = v.lastIndexOf("\n", a - 1) + 1, ln = v.slice(ls, a), ind = ln.match(/^ */)[0];
    ins("\n" + ind + (scan(ln).code.trim().endsWith(":") ? "    " : ""));
    return;
  }
  if (S.ext.auto) {
    const P = { "(": ")", '"': '"', "'": "'" };
    if (P[e.key] && a === ta.selectionEnd) { e.preventDefault(); ins(e.key + P[e.key]); ta.selectionStart = ta.selectionEnd = a + 1; return; }
    if ((e.key === ")" || e.key === '"' || e.key === "'") && v[a] === e.key) { e.preventDefault(); ta.selectionStart = ta.selectionEnd = a + 1; }
  }
});

/* ---------- Terminal ---------- */
function termOpen(on) {
  $("term").classList.toggle("on", on);
  $("keys").style.display = on ? "none" : "";
  $("pp").classList.remove("on");
  $("tl").textContent = on ? "Fermer le terminal" : "Terminal";
  $("ta-i").firstElementChild.setAttribute("href", on ? "#i-dn" : "#i-up");
  if (on) $("out").scrollTop = 1e9;
}
function say(t, c) {
  const o = $("out"), d = document.createElement("div");
  if (c) d.className = c;
  d.textContent = t;
  o.appendChild(d);
  while (o.children.length > 600) o.removeChild(o.firstChild);
  o.scrollTop = 1e9;
}
$("tt").onclick = () => termOpen(!$("term").classList.contains("on"));
$("tc").onclick = () => { $("out").innerHTML = ""; };
const HELP = "help : afficher cette aide\nclear : vider le terminal\nhistory : afficher les dernières commandes\npwd : dossier du projet\nls : lister les fichiers\ncat fichier.py : afficher un fichier\ntouch fichier.py : créer un fichier\nrm fichier.py : supprimer un fichier\nmkdir dossier : créer un sous-dossier\ncd dossier : changer de dossier dans le terminal\ncp source destination : copier\nmv source destination : déplacer/renommer\nfind, grep, head, tail, wc : outils de fichiers si présents\npython : exécuter le fichier ouvert\npython fichier.py : exécuter un script\npython -c \"print(2+3)\" : exécuter du code court\npython --version : version Python\npip list : paquets installés\npip install nom : installer un wheel universel\npip uninstall nom : supprimer un paquet\nLes commandes système disponibles dépendent d'Android.\nTape aussi du Python directement, par exemple 2 + 3";

/* ---------- Python natif (CPython embarqué dans Android) ---------- */
const runtimeInfo = (() => {
  try { return JSON.parse(A.pythonInfo()); } catch (e) { return {}; }
})();
$("pys").textContent = runtimeInfo.version
  ? "CPython " + runtimeInfo.version + " natif prêt (hors ligne)"
  : "Python : vérifie le démarrage du moteur natif";

function displayPythonResult(raw) {
  let r;
  try { r = JSON.parse(raw); } catch (e) { say("Réponse Python illisible : " + e.message, "err"); return; }
  if (r.stdout) r.stdout.replace(/\n$/, "").split("\n").forEach(x => say(x));
  if (r.stderr) r.stderr.replace(/\n$/, "").split("\n").forEach(x => say(x, "err"));
  if (!r.ok && r.error) {
    const e = r.error;
    say((e.line ? "Ligne " + e.line + " : " : "") + friendly(e.type || "Erreur", e.message || ""), "err");
    if (e.traceback) say(e.traceback, "dim");
  }
}
function friendly(type, msg) {
  let m;
  if (type === "NameError" && (m = msg.match(/name '(.+)' is not defined/))) return "« " + m[1] + " » n’existe pas. Tu ne l’as pas créé, ou il y a une faute de frappe.";
  if (type === "ZeroDivisionError") return "On ne peut pas diviser par zéro.";
  if (type === "ValueError" && /invalid literal for int/.test(msg)) return "Ce texte n’est pas un nombre entier.";
  if (type === "ValueError" && /could not convert string to float/.test(msg)) return "Ce texte n’est pas un nombre.";
  if (type === "TypeError" && /concatenate|unsupported operand/.test(msg)) return "Tu mélanges du texte et un nombre. Utilise int() ou str().";
  if (type === "IndexError") return "Cette position n’existe pas dans la liste.";
  if (type === "KeyError") return "Cette clé n’existe pas dans le dictionnaire.";
  if (type === "FileNotFoundError") return "Fichier introuvable.";
  if (type === "AttributeError") return "Cet objet n’a pas cette fonction ou cette valeur.";
  if (type === "ModuleNotFoundError" && (m = msg.match(/No module named '([^'.]+)/))) return "Le module « " + m[1] + " » n’est pas disponible. Essaie pip install " + m[1] + " s’il existe en wheel Python universel.";
  if (type === "TimeoutError") return "Ton programme tourne depuis plus de 30 secondes. Il y a peut-être une boucle infinie.";
  if (type === "KeyboardInterrupt") return "Programme arrêté.";
  if (type === "RecursionError") return "Une fonction s’appelle elle-même sans jamais s’arrêter.";
  if (type === "SyntaxError" || type === "IndentationError" || type === "TabError") return frSyntax(msg);
  return type + " : " + msg;
}
function showErr(e) {
  say((e[0] ? "Ligne " + e[0] + " : " : "") + friendly(e[1], e[2] || ""), "err");
  if (e[3]) say(e[3], "dim");
}

function run() {
  saveNow();
  termOpen(true);
  say("$ python " + cur, "dim");
  try {
    displayPythonResult(A.pythonRun(fold, cur, ta.value));
  } catch (e) {
    say("Impossible d'exécuter Python : " + e.message, "err");
  }
}
$("run").onclick = run;

/* ---------- Paquets du moteur Python natif ---------- */
function pkgData() {
  try { return JSON.parse(A.pythonPackages()); }
  catch (e) { return []; }
}
function pkgList() { return pkgData().map(p => p[0] + " " + p[1]); }
async function pip(act, args) {
  if (act === "list" || act === "freeze") {
    const data = pkgData();
    const L = act === "freeze"
      ? data.map(p => p[0] + "==" + p[1])
      : data.map(p => p[0] + " " + p[1]);
    say(L.length ? L.join("\n") : "Aucun paquet Python tiers installé.");
    return;
  }
  if (act === "install") {
    const name = (args || []).join("").trim();
    if (!name || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(name)) {
      say("Utilisation : pip install nom_du_paquet (un paquet à la fois).", "err");
      return;
    }
    say("Connexion à PyPI et recherche d'un wheel universel pour " + name + "…", "dim");
    try {
      const r = JSON.parse(A.pythonInstallPackage(name));
      say(r.message || (r.ok ? "Installation terminée." : "Installation échouée."), r.ok ? "ok" : "err");
      if (r.ok && r.version) say(r.name + " " + r.version, "ok");
      if (r.dependencies && r.dependencies.length) {
        say("Dépendances déclarées (à installer séparément si nécessaires) :", "dim");
        r.dependencies.forEach(x => say("  " + x, "dim"));
      }
    } catch (e) { say("Erreur du gestionnaire de paquets : " + e.message, "err"); }
    return;
  }
  if (act === "uninstall") {
    const name = (args || []).join("").trim();
    if (!name) { say("Utilisation : pip uninstall nom_du_paquet", "err"); return; }
    try {
      const r = JSON.parse(A.pythonUninstallPackage(name));
      say(r.message || "Opération terminée.", r.ok ? "ok" : "err");
    } catch (e) { say("Suppression impossible : " + e.message, "err"); }
    return;
  }
  say("Commandes : pip list, pip freeze, pip install nom, pip uninstall nom", "dim");
}

async function command(c) {
  if (c === "help") { say(HELP); return; }
  if (c === "clear" || c === "cls") { $("out").innerHTML = ""; return; }
  if (c === "history") { say(commandHistory.length ? commandHistory.join("\n") : "Aucune commande."); return; }
  const m = c.match(/^(?:python3?\s+-m\s+)?pip3?\s+(install|uninstall|list|freeze)\s*(.*)$/);
  if (m) { await pip(m[1], m[2].trim().split(/\s+/).filter(Boolean)); return; }
  if (/^python3?\s+(--version|-V)$/.test(c)) {
    say(runtimeInfo.version ? "Python " + runtimeInfo.version + " (" + runtimeInfo.implementation + ")" : "Python natif indisponible");
    return;
  }
  const pyCode = c.match(/^python3?\s+-c\s+([\s\S]+)$/);
  if (pyCode) {
    let source = pyCode[1].trim();
    if ((source[0] === '"' && source[source.length - 1] === '"') ||
        (source[0] === "'" && source[source.length - 1] === "'")) source = source.slice(1, -1);
    termOpen(true);
    displayPythonResult(A.pythonCode(fold, source));
    return;
  }
  if (c === "python" || c === "python3" || c.startsWith("python ") || c.startsWith("python3 ")) {
    const f = c.replace(/^python3?/, "").trim();
    if (f) {
      if (!files.includes(f)) { say("Fichier introuvable : " + f, "err"); return; }
      openFile(f);
    }
    run();
    return;
  }
  const shellCommand = /^(pwd|ls|dir|cat|touch|rm|mkdir|rmdir|cd|cp|mv|find|grep|head|tail|wc|echo|printf|date|whoami|id|uname|env|printenv|which|command|stat|du|df|sort|uniq|cut|tr|sed|awk|chmod|test|file|tree|xargs|tar|zip|unzip|sh|bash|git|curl|wget|ps|kill|sqlite3|toybox|busybox|getprop|logcat|am|pm|settings|node|npm|php|ruby|java|javac|clang|gcc|make|cmake)(\s|$)/.test(c);
  if (shellCommand) {
    try {
      const result = JSON.parse(A.shell(c, fold));
      if (result.output) result.output.replace(/\n$/, "").split("\n").forEach(line => say(line, result.exitCode === 0 ? "" : "err"));
      if (result.timedOut) say("Commande arrêtée pour éviter de bloquer l'application.", "err");
      else if (result.exitCode !== 0) say("Code de sortie : " + result.exitCode, "dim");
      files = JSON.parse(A.files(fold));
      if (!files.includes(cur)) {
        if (files.length) openFile(files[0]);
        else { A.write(fold, "main.py", ""); files = ["main.py"]; openFile("main.py"); }
      }
      renderTabs();
    } catch (e) { say("Erreur du terminal Android : " + e.message, "err"); }
    return;
  }
  displayPythonResult(A.pythonRepl(fold, c));
}
let commandHistory = [];
let historyIndex = 0;
$("cmd").addEventListener("keydown", async e => {
  if (e.key === "ArrowUp") {
    e.preventDefault();
    if (commandHistory.length) {
      historyIndex = Math.max(0, historyIndex - 1);
      e.target.value = commandHistory[historyIndex];
    }
    return;
  }
  if (e.key === "ArrowDown") {
    e.preventDefault();
    if (historyIndex < commandHistory.length - 1) {
      historyIndex++;
      e.target.value = commandHistory[historyIndex];
    } else {
      historyIndex = commandHistory.length;
      e.target.value = "";
    }
    return;
  }
  if (e.key !== "Enter") return;
  const c = e.target.value.trim();
  e.target.value = "";
  if (!c) return;
  commandHistory.push(c);
  if (commandHistory.length > 100) commandHistory.shift();
  historyIndex = commandHistory.length;
  say("$ " + c, "dim");
  await command(c);
});

/* ---------- Tiroir : fichiers, extensions, règles ---------- */
let dtab = "files";
const drawer = open => $("dr").classList.toggle("on", open);
$("mn").onclick = () => { dRender(); drawer(true); };
$("db").onclick = () => drawer(false);
function toggles(box, list, key) {
  list.forEach(([k, n, d]) => {
    const r = document.createElement("div");
    r.className = "row";
    r.innerHTML = '<div class="tx"><b>' + esc(n) + "</b><small>" + esc(d) + "</small></div>";
    const b = document.createElement("button");
    const set = () => { b.className = "btn" + (S[key][k] ? " on" : ""); b.textContent = key === "ext" ? (S[key][k] ? "Retirer" : "Installer") : (S[key][k] ? "Activée" : "Désactivée"); };
    set();
    b.onclick = () => { S[key][k] = S[key][k] ? 0 : 1; set(); saveSet(); theme(); render(); renderKeys(); schedCheck(); };
    r.appendChild(b);
    box.appendChild(r);
  });
}
function dRender() {
  const sg = $("sg");
  sg.innerHTML = "";
  [["files", "Fichiers"], ["ext", "Extensions"], ["rules", "Règles"]].forEach(([k, n]) => {
    const b = document.createElement("button");
    b.textContent = n;
    if (k === dtab) b.className = "on";
    b.onclick = () => { dtab = k; dRender(); };
    sg.appendChild(b);
  });
  const box = $("dc");
  box.innerHTML = "";
  if (dtab === "files") {
    const nb = document.createElement("button");
    nb.className = "pill";
    nb.innerHTML = IC("plus") + "Nouveau fichier";
    nb.onclick = () => { drawer(false); ask("Nom du fichier", "exemple.py", newFile); };
    box.appendChild(nb);
    const ex = document.createElement("button");
    ex.className = "btn";
    ex.style.margin = "10px 0";
    ex.textContent = "Exporter tout le projet (.zip)";
    ex.onclick = () => { saveNow(); drawer(false); A.shareProject(fold); };
    box.appendChild(ex);
    files.forEach(k => {
      const r = document.createElement("div");
      r.className = "row";
      const o = document.createElement("button");
      o.className = "tx";
      o.innerHTML = "<b>" + esc(k) + "</b>" + (k === cur ? "<small>ouvert</small>" : "");
      o.onclick = () => { openFile(k); drawer(false); };
      const rn = document.createElement("button");
      rn.className = "btn";
      rn.textContent = "Renommer";
      rn.onclick = () => {
        drawer(false);
        ask("Nouveau nom pour " + k, k, value => {
          const n = clean(value);
          if (!n || n === k) return;
          if (files.includes(n)) { say("Un fichier porte déjà ce nom.", "err"); return; }
          saveNow();
          if (A.renameFile(fold, k, n)) {
            files = files.map(x => x === k ? n : x).sort();
            if (cur === k) cur = n;
            openFile(n);
            dRender();
          } else say("Renommage impossible.", "err");
        });
      };
      const s = document.createElement("button");
      s.className = "ib";
      s.setAttribute("aria-label", "Partager " + k);
      s.innerHTML = IC("share");
      s.onclick = () => { saveNow(); try { A.share(fold, k); } catch (e) {} };
      const d = document.createElement("button");
      d.className = "ib";
      d.setAttribute("aria-label", "Supprimer " + k);
      d.innerHTML = IC("bin");
      d.onclick = () => confirmBox("Supprimer « " + k + " » ?", () => {
        A.deleteFile(fold, k);
        files = files.filter(x => x !== k);
        if (cur === k) {
          cur = null;
          if (!files.length) { A.write(fold, "main.py", ""); files = ["main.py"]; }
          openFile(files[0]);
        }
        renderTabs();
        dRender();
      });
      r.appendChild(o);
      r.appendChild(rn);
      r.appendChild(s);
      r.appendChild(d);
      box.appendChild(r);
    });
    return;
  }
  if (dtab === "rules") { toggles(box, RULES, "rules"); return; }
  toggles(box, EXT, "ext");
  const h = document.createElement("div");
  h.className = "sec";
  h.textContent = "Paquets Python";
  box.appendChild(h);
  const add = document.createElement("div");
  add.className = "add";
  add.innerHTML = '<input id="pk" placeholder="nom du paquet" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Nom du paquet">';
  const ib = document.createElement("button");
  ib.className = "btn on";
  ib.textContent = "Installer";
  ib.onclick = () => {
    const v = $("pk").value.trim();
    if (!v) return;
    drawer(false);
    termOpen(true);
    say("$ pip install " + v, "dim");
    pip("install", v.split(/\s+/));
  };
  add.appendChild(ib);
  box.appendChild(add);
  const L = pkgList();
  if (!L.length) { const e = document.createElement("div"); e.className = "mt"; e.textContent = "Aucun paquet tiers installé."; box.appendChild(e); }
  L.forEach(p => {
    const r = document.createElement("div");
    r.className = "row";
    r.innerHTML = '<div class="tx"><b>' + esc(p) + "</b></div>";
    const d = document.createElement("button");
    d.className = "btn";
    d.textContent = "Retirer";
    d.onclick = () => { pip("uninstall", [p.split(" ")[0]]); };
    r.appendChild(d);
    box.appendChild(r);
  });
}

/* ---------- Bouton retour du téléphone ---------- */
window.bhBack = () => {
  if ($("md").classList.contains("on")) { closeAsk(); return true; }
  if ($("dr").classList.contains("on")) { drawer(false); return true; }
  if ($("pp").classList.contains("on")) { $("pp").classList.remove("on"); return true; }
  if ($("term").classList.contains("on")) { termOpen(false); return true; }
  if ($("ws").classList.contains("on")) { saveNow(); recents(); show("home"); return true; }
  return false;
};

/* ---------- Démarrage ---------- */
window.bhSaveNow = saveNow;
window.bhRefreshProjects = recents;
theme();
recents();
termOpen(false);
say("Terminal prêt. Tape help.", "dim");
