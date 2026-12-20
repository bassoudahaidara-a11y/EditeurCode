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
$("bk").onclick = () => { saveNow(); recents(); show("home"); };

/* ---------- Couleurs et correcteur ---------- */
const KW = ["def", "return", "if", "elif", "else", "while", "for", "in", "break", "continue", "import", "from", "as", "and", "or", "not", "True", "False", "None", "class", "try", "except", "finally", "pass", "with", "lambda", "raise"];
const BI = ["print", "input", "int", "str", "len", "range", "float", "list", "dict", "set", "open", "sum", "min", "max", "abs", "round", "sorted", "enumerate", "zip", "type"];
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
  if (pyErr && pyErr[0]) P.push([pyErr[0], frSyntax(pyErr[2])]);
  check(ta.value).forEach(p => { if (!pyErr || p[0] !== pyErr[0]) P.push(p); });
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
    if (!bh || !S.ext.correcteur) { pyErr = null; render(); return; }
    try { const r = bh.check(ta.value, cur || "main.py"); pyErr = r ? toJs(r) : null; } catch (e) { pyErr = null; }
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
const HELP = "help : cette aide\nclear : vider le terminal\nls : voir les fichiers\npython : lancer le fichier ouvert\npip install nom : installer un paquet (internet)\npip list : paquets installés\npip uninstall nom : retirer un paquet\nTape aussi du Python directement, par exemple 2 + 3";

/* ---------- Vrai Python (Pyodide, dans l'application) ---------- */
let py = null, bh = null;
const PK = "/pkgs";
window.bh_ask = p => window.prompt(p || "");
const toJs = p => { const v = p.toJs(); p.destroy(); return v; };
const pyReady = (async () => {
  py = await loadPyodide({ indexURL: new URL("pyodide/", location.href).href });
  py.setStdout({ batched: s => say(s) });
  py.setStderr({ batched: s => say(s, "err") });
  py.runPython(await (await fetch("bh.py")).text());
  bh = { run: py.globals.get("run_file"), check: py.globals.get("check_syntax"), repl: py.globals.get("repl"), dossier: py.globals.get("dossier") };
  try {
    py.FS.mkdirTree(PK);
    py.FS.mount(py.FS.filesystems.IDBFS, {}, PK);
    await new Promise((ok, ko) => py.FS.syncfs(true, e => (e ? ko(e) : ok())));
  } catch (e) {}
  py.runPython('import sys\nif "/pkgs" not in sys.path:\n    sys.path.append("/pkgs")');
  $("pys").textContent = "Python : prêt (fonctionne sans internet)";
  schedCheck();
})().catch(e => { $("pys").textContent = "Python : erreur au démarrage"; console.error(e); });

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
  if (type === "ModuleNotFoundError" && (m = msg.match(/No module named '([^'.]+)/))) return "Le module « " + m[1] + " » n’est pas installé. Tape dans le terminal : pip install " + m[1];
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
function syncBack(dir, orig) {
  try {
    py.FS.readdir(dir).forEach(n => {
      if (n === cur || !/^[A-Za-z0-9_][A-Za-z0-9_.\-]{0,59}$/.test(n)) return;
      const p = dir + "/" + n;
      let st;
      try { st = py.FS.stat(p); } catch (e) { return; }
      if (!py.FS.isFile(st.mode)) return;
      let t;
      try { t = py.FS.readFile(p, { encoding: "utf8" }); } catch (e) { return; }
      if (t.indexOf("\u0000") >= 0 || orig[n] === t) return;
      A.write(fold, n, t);
      if (!files.includes(n)) { files.push(n); files.sort(); renderTabs(); }
    });
  } catch (e) {}
}
async function run() {
  saveNow();
  termOpen(true);
  if (!bh) {
    say("Python se prépare, un instant…", "dim");
    await pyReady;
    if (!bh) { say("Python n’a pas pu démarrer. Ferme l’application et rouvre-la.", "err"); return; }
  }
  say("$ python " + cur, "dim");
  const dir = "/home/pyodide/" + fold, orig = {};
  try {
    py.FS.mkdirTree(dir);
    py.FS.readdir(dir).forEach(n => {
      if (n === "." || n === "..") return;
      try { if (py.FS.isFile(py.FS.stat(dir + "/" + n).mode)) py.FS.unlink(dir + "/" + n); } catch (e) {}
    });
    files.forEach(f => { const t = A.read(fold, f); orig[f] = t; py.FS.writeFile(dir + "/" + f, t); });
    bh.dossier(dir);
    const r = bh.run(dir + "/" + cur, cur);
    if (r) showErr(toJs(r)); else say("Terminé.", "ok");
  } catch (e) { say("Erreur interne : " + e.message, "err"); }
  syncBack(dir, orig);
}
$("run").onclick = run;

/* ---------- pip : paquets Python, installés sur le téléphone ---------- */
const persist = () => new Promise(ok => { try { py.FS.syncfs(false, () => ok()); } catch (e) { ok(); } });
function pkgList() {
  try { return py.FS.readdir(PK).filter(n => /\.dist-info$/.test(n)).map(n => n.replace(/\.dist-info$/, "").replace(/-([^-]+)$/, " $1")); } catch (e) { return []; }
}
async function pipInstall(spec, seen) {
  const name = norm(spec.split(/[<>=!~;\[( ]/)[0].trim());
  if (!name || seen.has(name)) return;
  seen.add(name);
  say("Téléchargement de " + name + "…", "dim");
  let r;
  try { r = await fetch("https://pypi.org/pypi/" + encodeURIComponent(name) + "/json"); } catch (e) { throw new Error("Pas d’internet. Réessaie quand tu es connecté."); }
  if (!r.ok) throw new Error("Paquet introuvable : " + name);
  const j = await r.json();
  const f = j.urls.find(u => u.packagetype === "bdist_wheel" && /-none-any\.whl$/.test(u.filename));
  if (!f) throw new Error("« " + name + " » contient du code compilé : pas encore possible ici.");
  let buf;
  try { buf = await (await fetch(f.url)).arrayBuffer(); } catch (e) { throw new Error("Téléchargement interrompu. Réessaie."); }
  py.unpackArchive(buf, "zip", { extractDir: PK });
  say("Installé : " + j.info.name + " " + j.info.version, "ok");
  for (const d of j.info.requires_dist || []) {
    const parts = d.split(";"), cond = parts[1] || "";
    if (/extra\s*==/.test(cond) || /(win32|Windows|darwin|Darwin)/.test(cond) || /python_version\s*<\s*["']3\./.test(cond)) continue;
    await pipInstall(parts[0].trim(), seen);
  }
}
function rmrf(p) {
  try {
    const st = py.FS.stat(p);
    if (py.FS.isDir(st.mode)) { py.FS.readdir(p).filter(n => n !== "." && n !== "..").forEach(n => rmrf(p + "/" + n)); py.FS.rmdir(p); }
    else py.FS.unlink(p);
  } catch (e) {}
}
function pipRemove(a) {
  const k = norm(a);
  const di = py.FS.readdir(PK).find(n => /\.dist-info$/.test(n) && norm(n).startsWith(k + "-"));
  if (!di) return "Paquet non installé : " + a;
  try {
    const rec = py.FS.readFile(PK + "/" + di + "/RECORD", { encoding: "utf8" });
    const tops = new Set();
    rec.split("\n").forEach(l => { const p = l.split(",")[0]; if (p && !p.startsWith("..")) tops.add(p.split("/")[0]); });
    tops.forEach(t => rmrf(PK + "/" + t));
  } catch (e) {}
  rmrf(PK + "/" + di);
  return "Retiré : " + a;
}
async function pip(act, args) {
  if (!bh) await pyReady;
  if (act === "list") { const L = pkgList(); say(L.length ? L.join("\n") : "Aucun paquet installé."); return; }
  if (!args.length) { say("Donne un nom de paquet. Exemple : pip install requests", "err"); return; }
  if (act === "install") {
    const seen = new Set();
    for (const a of args) { try { await pipInstall(a, seen); } catch (e) { say(e.message, "err"); } }
    py.runPython("import importlib\nimportlib.invalidate_caches()");
  } else {
    args.forEach(a => say(pipRemove(a)));
  }
  await persist();
  if ($("dr").classList.contains("on")) dRender();
}
async function command(c) {
  if (c === "help") { say(HELP); return; }
  if (c === "clear" || c === "cls") { $("out").innerHTML = ""; return; }
  if (c === "ls") { say(files.join("\n") || "(vide)"); return; }
  if (c === "python" || c.startsWith("python ")) {
    const f = c.slice(6).trim();
    if (f) { if (!files.includes(f)) { say("Fichier introuvable : " + f, "err"); return; } openFile(f); }
    await run();
    return;
  }
  const m = c.match(/^pip\s+(install|uninstall|list)\s*(.*)$/);
  if (m) { await pip(m[1], m[2].trim().split(/\s+/).filter(Boolean)); return; }
  if (!bh) await pyReady;
  if (!bh) { say("Python n’est pas prêt.", "err"); return; }
  const r = bh.repl(c);
  if (r) showErr(toJs(r));
}
$("cmd").addEventListener("keydown", async e => {
  if (e.key !== "Enter") return;
  const c = e.target.value.trim();
  e.target.value = "";
  if (!c) return;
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
    files.forEach(k => {
      const r = document.createElement("div");
      r.className = "row";
      const o = document.createElement("button");
      o.className = "tx";
      o.innerHTML = "<b>" + esc(k) + "</b>" + (k === cur ? "<small>ouvert</small>" : "");
      o.onclick = () => { openFile(k); drawer(false); };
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
  if (!L.length) { const e = document.createElement("div"); e.className = "mt"; e.textContent = "Aucun paquet installé. Il faut internet pour en installer un."; box.appendChild(e); }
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
theme();
recents();
termOpen(false);
say("Terminal prêt. Tape help.", "dim");
