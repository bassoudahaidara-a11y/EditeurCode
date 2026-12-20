"use strict";
const $ = id => document.getElementById(id);
const A = window.Android;
const esc = s => String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const icon = name => '<svg><use href="#i-'+name+'"/></svg>';
const cleanName = s => String(s||"").trim().replace(/[^A-Za-z0-9_.-]/g,"_").replace(/^\.+/,"").slice(0,80);
const cleanPath = s => String(s||"").trim().replace(/\\/g,"/").split("/").map(cleanName).filter(Boolean).join("/");
let project = null, currentFile = null, files = [], openFiles = [];
const editor = $("code");
let saveTimer = null, completionItems = [], completionIndex = 0, diagnosticsList = [], dirty = false;
let fontSize = 15, theme = "dark", dialogAction = null;
try{fontSize=Math.min(22,Math.max(12,Number(localStorage.getItem("editeur.font")||15)));theme=localStorage.getItem("editeur.theme")==="light"?"light":"dark";}catch(e){}

function showScreen(id){document.querySelectorAll(".screen").forEach(x=>x.classList.toggle("active",x.id===id));}
function saveCurrent(){
 if(!project||!currentFile)return true;
 try{
  if(A.write(project,currentFile,editor.value)){dirty=false;setStatus("Enregistré · "+currentFile);renderTabs();return true;}
  setStatus("Échec d'enregistrement : garde ce fichier ouvert.");return false;
 }catch(e){setStatus("Erreur d'enregistrement : garde ce fichier ouvert.");return false;}
}
function setStatus(text){$("statusMessage").textContent=text;}
function refreshProjects(){
  const host=$("projectList");host.innerHTML="";
  let list=[];try{list=JSON.parse(A.folders());}catch(e){}
  $("projectCount").textContent=list.length+(list.length>1?" projets":" projet");
  if(!list.length){host.innerHTML='<div class="empty-state">Aucun projet pour le moment. Crée ton premier dossier.</div>';return;}
  list.forEach(p=>{
    const row=document.createElement("div");row.className="project-card";
    const open=document.createElement("button");open.className="project-card-open";open.style.cssText="display:flex;align-items:center;gap:12px;flex:1;min-width:0;text-align:left";
    open.innerHTML='<span class="folder-icon">'+icon("folder")+'</span><span class="project-meta"><strong>'+esc(p.name)+'</strong><small>'+p.n+' fichier(s) Python</small></span>';
    open.onclick=()=>openProject(p.name);
    const actions=document.createElement("div");actions.className="project-actions";
    const rename=document.createElement("button");rename.className="delete-project";rename.innerHTML=icon("edit");rename.setAttribute("aria-label","Renommer le projet");
    rename.onclick=()=>promptAction("Renommer le projet",p.name,"Choisis un nouveau nom pour ce dossier.",v=>{
      const n=cleanName(v);if(!n||n===p.name)return;
      if(!A.renameFolder(p.name,n)){setStatus("Renommage impossible.");return;}refreshProjects();
    });
    const del=document.createElement("button");del.className="delete-project";del.innerHTML=icon("trash");del.setAttribute("aria-label","Supprimer le projet");
    del.onclick=()=>confirmAction("Supprimer le projet « "+p.name+" » et tous ses fichiers ?",()=>{A.deleteFolder(p.name);refreshProjects();});
    actions.append(rename,del);row.append(open,actions);host.append(row);
  });
}
function openProject(name){
  if(!saveCurrent())return;project=name;
  files=JSON.parse(A.files(name)||"[]").filter(x=>x.toLowerCase().endsWith(".py"));
  if(!files.length){A.write(project,"main.py","# "+project+"\n\n");files=["main.py"];}
  openFiles=[];currentFile=null;
  showScreen("workspace");$("projectName").textContent=project;
  openFile(files[0]);renderTree();
}
function openFile(path){
  if(!saveCurrent())return false;currentFile=path;
  if(!openFiles.includes(path))openFiles.push(path);
  editor.value=A.read(project,path)||"";dirty=false;
  $("filePath").textContent=path;
  renderTabs();renderEditor();updatePosition();hideCompletion();setStatus("Python · "+path);return true;
}
function renderTabs(){
  const host=$("tabs");host.innerHTML="";
  openFiles.forEach(path=>{
    const item=document.createElement("div");item.className="tab-item"+(path===currentFile?" active":"")+(path===currentFile&&dirty?" tab-dirty":"");
    const open=document.createElement("button");open.className="tab-open";open.textContent=path.split("/").pop();open.title=path;
    open.onclick=()=>openFile(path);
    const close=document.createElement("button");close.className="tab-close";close.textContent="×";close.setAttribute("aria-label","Fermer "+path);
    close.onclick=()=>closeTab(path);
    item.append(open,close);host.append(item);
  });
}
function closeTab(path){
  if(openFiles.length===1){setStatus("Garde au moins un fichier ouvert.");return;}
  if(!saveCurrent())return;openFiles=openFiles.filter(x=>x!==path);
  if(currentFile===path){currentFile=null;openFile(openFiles[openFiles.length-1]);}
  else renderTabs();
}
function renderTree(){
  files=JSON.parse(A.files(project)||"[]").filter(x=>x.toLowerCase().endsWith(".py")).sort();
  const host=$("fileTree");host.innerHTML="";
  $("drawerProject").textContent=project;
  const entries=JSON.parse(A.entries(project)||"[]").map(x=>({path:x.path,dir:!!x.dir,depth:x.path.split("/").length-1}));
  entries.sort((a,b)=>a.path.localeCompare(b.path));
  if(!entries.length){host.textContent="Aucun fichier ni dossier.";return;}
  entries.forEach(item=>{
    const row=document.createElement("div");row.className="tree-row"+(item.path===currentFile?" active":"");row.style.paddingLeft=(4+item.depth*14)+"px";
    const open=document.createElement("button");open.className="tree-open";open.innerHTML=icon(item.dir?"folder":"file")+'<span>'+esc(item.path.split("/").pop())+'</span>';open.title=item.path;
    open.onclick=()=>{if(item.dir)return;openFile(item.path);closeDrawer();};
    row.append(open);
    const rename=document.createElement("button");rename.className="mini-action";rename.innerHTML=icon("edit");rename.setAttribute("aria-label","Renommer");
    rename.onclick=()=>promptAction(item.dir?"Renommer le dossier":"Renommer le fichier",item.path,item.dir?"Nouveau nom du dossier.":"Nouveau nom du fichier .py.",v=>{
      const n=cleanPath(v);if(item.dir)renameDirectory(item.path,n);else renamePath(item.path,n);
    });
    const remove=document.createElement("button");remove.className="mini-action";remove.innerHTML=icon("trash");remove.setAttribute("aria-label","Supprimer");
    remove.onclick=()=>confirmAction("Supprimer « "+item.path+" »"+(item.dir ? " et son contenu ?" : " ?"),()=>deletePath(item.path,item.dir));
    row.append(rename,remove);host.append(row);
  });
}
function renamePath(oldPath,newPath){
  if(!newPath||newPath===oldPath)return;
  if(!newPath.toLowerCase().endsWith(".py"))newPath+=".py";
  if(files.includes(newPath)){setStatus("Ce nom existe déjà.");return;}
  saveCurrent();
  if(!A.renameFile(project,oldPath,newPath)){setStatus("Renommage impossible.");return;}
  files=files.map(x=>x===oldPath?newPath:x);openFiles=openFiles.map(x=>x===oldPath?newPath:x);
  if(currentFile===oldPath)currentFile=newPath;
  openFile(newPath);renderTree();
}
function renameDirectory(oldPath,newPath){
  if(!newPath||newPath===oldPath)return;
  if(!A.renameFile(project,oldPath,newPath)){setStatus("Renommage impossible.");return;}
  const move=p=>p===oldPath||p.startsWith(oldPath+"/")?newPath+p.slice(oldPath.length):p;
  files=files.map(move).sort();openFiles=openFiles.map(move);
  if(currentFile)currentFile=move(currentFile);
  if(currentFile)openFile(currentFile);renderTree();
}
function deletePath(path,isDirectory){
  if(!A.deleteFile(project,path)){setStatus("Suppression impossible.");return;}
  const removed=p=>isDirectory?(p===path||p.startsWith(path+"/")):p===path;
  files=files.filter(p=>!removed(p));openFiles=openFiles.filter(p=>!removed(p));
  if(currentFile&&removed(currentFile)){currentFile=null;const next=openFiles[openFiles.length-1]||files[0];if(next)openFile(next);else createNewFile("main.py");}
  renderTabs();renderTree();
}
function createNewFile(name){
  let path=cleanPath(name);if(!path)return;
  if(!path.toLowerCase().endsWith(".py"))path+=".py";
  if(files.includes(path)){setStatus("Ce fichier existe déjà.");return;}
  if(!A.write(project,path,"")){setStatus("Impossible de créer ce fichier.");return;}
  files.push(path);files.sort();openFile(path);renderTree();closeDrawer();
}
function createNewFolder(name){
  const path=cleanPath(name);if(!path)return;
  if(!A.createDir(project,path)){setStatus("Impossible de créer ce dossier.");return;}
  renderTree();closeDrawer();
}
function openDrawer(){saveCurrent();renderTree();$("drawer").classList.add("open");}
function closeDrawer(){$("drawer").classList.remove("open");}
function promptAction(title,placeholder,help,cb){
  $("dialogTitle").textContent=title;$("dialogInput").placeholder=placeholder;$("dialogInput").value="";
  $("dialogHint").textContent=help;$("dialogOk").textContent="Valider";dialogAction=cb;
  $("dialog").classList.add("open");setTimeout(()=>$("dialogInput").focus(),80);
}
function closeDialog(){$("dialog").classList.remove("open");dialogAction=null;}
function confirmAction(title,cb){
  $("dialogTitle").textContent=title;$("dialogInput").style.display="none";$("dialogHint").textContent="Cette action ne peut pas être annulée.";
  $("dialogOk").textContent="Supprimer";dialogAction=cb;$("dialog").classList.add("open");
}
function resetDialog(){$("dialogInput").style.display="";$("dialogOk").textContent="Créer";}
$("dialogCancel").onclick=()=>{closeDialog();resetDialog();};
$("dialogShade").onclick=()=>{closeDialog();resetDialog();};
$("dialogOk").onclick=()=>{const cb=dialogAction,value=$("dialogInput").value;closeDialog();resetDialog();if(cb)cb(value);};
$("dialogInput").addEventListener("keydown",e=>{if(e.key==="Enter")$("dialogOk").click();});
$("newProject").onclick=()=>promptAction("Nouveau projet","mon-projet","Un dossier pour regrouper tes fichiers Python.",name=>{
  const n=cleanName(name);if(!n)return;if(!A.createFolder(n)){setStatus("Ce projet existe déjà.");return;}refreshProjects();openProject(n);
});
$("importProjectZip").onclick=()=>promptAction("Importer un projet ZIP","ancien-projet","Choisis un nom pour le dossier qui sera créé.",name=>{
  const n=cleanName(name);if(!n)return;
  A.importProjectZip(n);
});
$("backHome").onclick=()=>{if(!saveCurrent())return;refreshProjects();showScreen("home");};
$("saveFile").onclick=()=>{saveCurrent();setStatus("Fichier enregistré");};
$("openFiles").onclick=openDrawer;
$("closeDrawer").onclick=closeDrawer;$("drawerShade").onclick=closeDrawer;
$("createFile").onclick=()=>promptAction("Nouveau fichier Python","main.py","Tu peux aussi écrire un chemin, par exemple outils/calcul.py.",createNewFile);
$("createFolder").onclick=()=>promptAction("Nouveau dossier","outils","Crée un sous-dossier dans le projet.",createNewFolder);
$("exportFile").onclick=()=>{saveCurrent();A.exportFile(project,currentFile);closeDrawer();};
$("exportTextFile").onclick=()=>{if(saveCurrent())A.exportTextFile(project,currentFile);closeDrawer();};
$("selectSharedFolder").onclick=()=>A.pickSharedFolder();
$("importFile").onclick=()=>{A.importFile(project);closeDrawer();};
$("exportProject").onclick=()=>{saveCurrent();A.shareProject(project);closeDrawer();};

const KEYWORDS=new Set(["False","None","True","and","as","assert","async","await","break","class","continue","def","del","elif","else","except","finally","for","from","global","if","import","in","is","lambda","nonlocal","not","or","pass","raise","return","try","while","with","yield","match","case"]);
const BUILTINS=["abs","all","any","ascii","bin","bool","breakpoint","bytearray","bytes","callable","chr","classmethod","compile","complex","delattr","dict","dir","divmod","enumerate","eval","exec","filter","float","format","frozenset","getattr","globals","hasattr","hash","help","hex","id","input","int","isinstance","issubclass","iter","len","list","locals","map","max","memoryview","min","next","object","oct","open","ord","pow","print","property","range","repr","reversed","round","set","setattr","slice","sorted","staticmethod","str","sum","super","tuple","type","vars","zip"];
const MODULES=["abc","argparse","array","asyncio","base64","bisect","calendar","cmath","collections","concurrent","copy","csv","dataclasses","datetime","decimal","enum","fnmatch","fractions","functools","glob","hashlib","heapq","html","http","inspect","io","itertools","json","logging","math","operator","os","pathlib","pickle","platform","random","re","shutil","socket","statistics","string","subprocess","sys","tempfile","textwrap","threading","time","tkinter","typing","unittest","urllib","uuid","warnings","xml","zipfile","numpy","pandas","matplotlib","requests","flask","django","PIL","pygame","sympy"];
const MODULE_MEMBERS={
  math:["ceil","comb","cos","degrees","e","exp","factorial","floor","gcd","log","log10","pi","radians","sin","sqrt","tan"],
  random:["choice","choices","randint","randrange","sample","seed","shuffle","uniform"],
  os:["chdir","environ","getcwd","listdir","makedirs","mkdir","remove","rename","rmdir","walk"],
  pathlib:["Path","PurePath"],
  json:["dump","dumps","load","loads"],
  datetime:["date","datetime","timedelta","time","timezone"],
  time:["sleep","time","ctime","strftime"],
  re:["compile","findall","match","search","split","sub"],
  sys:["argv","exit","path","platform","version"],
  collections:["Counter","defaultdict","deque","namedtuple"],
  numpy:["array","arange","dot","linspace","mean","ones","reshape","sqrt","sum","zeros"],
  pandas:["DataFrame","Series","read_csv","read_excel","concat"],
  requests:["get","post","put","delete","Session"],
  pygame:["display","draw","event","font","image","init","key","mixer","time"],
  sympy:["Eq","Symbol","diff","factor","integrate","limit","solve","simplify"]
};
const BUILTIN_SET=new Set(BUILTINS);
const BUILTIN_SIGNATURES={
  print:"print(*objets, sep=' ', end='\\n')",
  input:"input(invitation='')",
  range:"range(debut, fin, pas)",
  len:"len(objet)",
  int:"int(valeur)",
  float:"float(valeur)",
  str:"str(objet)",
  list:"list(iterable)",
  dict:"dict()",
  open:"open(fichier, mode='r', encoding=...)",
  enumerate:"enumerate(iterable, start=0)",
  zip:"zip(*iterables)",
  sum:"sum(iterable, debut=0)",
  sorted:"sorted(iterable, key=None, reverse=False)",
  min:"min(iterable)",
  max:"max(iterable)",
  abs:"abs(nombre)",
  round:"round(nombre, ndigits=None)",
  isinstance:"isinstance(objet, classe)",
  type:"type(objet)"
};
function syntaxHighlight(source){
 const lines=source.split("\n");let triple=null;
 const out=lines.map((line,index)=>{
  let html="",i=0;
  while(i<line.length){
   if(triple){const end=line.indexOf(triple,i);if(end<0){html+='<span class="tok-string">'+esc(line.slice(i))+'</span>';i=line.length;continue;}html+='<span class="tok-string">'+esc(line.slice(i,end+3))+'</span>';i=end+3;triple=null;continue;}
   const rest=line.slice(i);
   if(rest.startsWith("#")){html+='<span class="tok-comment">'+esc(rest)+'</span>';break;}
   const deco=rest.match(/^@[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*/);if(deco){html+='<span class="tok-class">'+esc(deco[0])+'</span>';i+=deco[0].length;continue;}
   const prefix=rest.match(/^[rRuUbBfF]{0,2}(?=['"])/),p=prefix?prefix[0]:"",qpos=i+p.length;
   const tri=line.slice(qpos,qpos+3);if(tri==='"""'||tri==="'''"){const e=line.indexOf(tri,qpos+3);if(e<0){triple=tri;html+='<span class="tok-string">'+esc(rest)+'</span>';break;}html+='<span class="tok-string">'+esc(line.slice(i,e+3))+'</span>';i=e+3;continue;}
   const ch=line[qpos];if(ch==="'"||ch==='"'){let j=qpos+1;while(j<line.length){if(line[j]==="\\"){j+=2;continue;}if(line[j]===ch){j++;break;}j++;}html+='<span class="tok-string">'+esc(line.slice(i,j))+'</span>';i=j;continue;}
   const number=rest.match(/^(?:0[xX][\da-fA-F]+|0[bB][01]+|0[oO][0-7]+|\d+(?:\.\d*)?(?:[eE][+-]?\d+)?j?)/);if(number){html+='<span class="tok-number">'+esc(number[0])+'</span>';i+=number[0].length;continue;}
   const word=rest.match(/^[A-Za-z_]\w*/);if(word){const w=word[0],after=line.slice(i+w.length),before=line.slice(0,i);let cls=KEYWORDS.has(w)?"tok-key":BUILTIN_SET.has(w)?"tok-builtin":/\bdef\s+$/.test(before)||/^\s*\(/.test(after)?"tok-func":/\bclass\s+$/.test(before)||/^__[A-Za-z0-9_]+__$/.test(w)?"tok-class":"";html+=cls?'<span class="'+cls+'">'+esc(w)+'</span>':esc(w);i+=w.length;continue;}
   if("+-*/%=<>!&|^~".includes(rest[0])){const op=rest.match(/^(?:\*\*|\/\/|<<|>>|==|!=|<=|>=|:=|[-+*/%=<>!&|^~]+)/)[0];html+='<span class="tok-op">'+esc(op)+'</span>';i+=op.length;continue;}
   html+=esc(rest[0]);i++;
  }
  const indent=line.match(/^[ \t]*/)[0];let body=html;if(indent.length){const raw=esc(indent);body='<span class="indent-guides">'+raw+'</span>'+html.slice(raw.length);}
  if(index+1===activeLineNumber())body='<span class="active-line">'+(body||" ")+'</span>';
  if(diagnosticsList.some(d=>d.line===index+1))body='<span class="error-line">'+body+'</span>';
  return body||" ";
 });
 return out.join("\n")+"\n";
}
function activeLineNumber(){const p=editor.selectionStart;return editor.value.slice(0,p).split("\n").length;}
function basicDiagnostics(source){return window.PythonEditorEngine.analyze(source);}
/* Legacy diagnostic implementation removed. */
function legacyDiagnostics(source){
  const out=[],lines=source.split("\n");let stack=[],quote=null,triple=null,previousBlock=null;
  lines.forEach((line,i)=>{
    for(let j=0;j<line.length;j++){
      const ch=line[j],three=line.slice(j,j+3);
      if(triple){if(three===triple){triple=null;j+=2;}continue;}
      if(quote){if(ch==="\\"){j++;continue;}if(ch===quote)quote=null;continue;}
      if(three==='"""'||three==="'''"){triple=three;j+=2;continue;}
      if(ch==="#")break;
      if(ch==="'"||ch==='"'){quote=ch;continue;}
      if("([{".includes(ch))stack.push({c:ch,line:i+1});
      if(")]}".includes(ch)){const expected={")":"(","]":"[","}":"{"}[ch];if(!stack.length||stack[stack.length-1].c!==expected)out.push({line:i+1,message:"Symbole fermant sans ouverture correspondante."});else stack.pop();}
    }
    const t=line.trim(),indent=(line.match(/^[ \t]*/)||[""])[0].length;
    if(!t||t.startsWith("#"))return;
    if(previousBlock&&indent<=previousBlock.indent)out.push({line:i+1,message:"Cette ligne devrait probablement être indentée après l'instruction précédente."});
    if(/^(async\s+def|if|elif|else|for|while|def|class|try|except|finally|with|match|case)\b/.test(t)&&!/:\s*(#.*)?$/.test(t)&&!t.endsWith("\\"))out.push({line:i+1,message:"Il manque probablement « : » à la fin de cette instruction."});
    if(/^(def|class|if|elif|for|while|try|with|match)\s*:?\s*$/.test(t))out.push({line:i+1,message:"Cette instruction est incomplète."});
    previousBlock=/:\s*(#.*)?$/.test(t)?{indent}:null;
  });
  stack.forEach(x=>out.push({line:x.line,message:"Symbole « "+x.c+" » non fermé."}));
  if(previousBlock)out.push({line:lines.length,message:"Le bloc commencé ici semble incomplet : ajoute une ligne indentée."});
  if(quote||triple)out.push({line:lines.length,message:"Chaîne de caractères non terminée."});
  return out;
}

function renderEditor(){
  const source=editor.value,lines=source.split("\n");
  $("highlight").innerHTML=syntaxHighlight(source);
  $("gutter").textContent=lines.map((_,i)=>i+1).join("\n")+"\n";
  diagnosticsList=basicDiagnostics(source);
  const diag=$("diagnostics");
  if(diagnosticsList.length){
    diag.hidden=false;
    diag.innerHTML=diagnosticsList.slice(0,8).map(d=>'<button class="diagnostic-item '+(d.severity||"error")+'" data-line="'+d.line+'">Ligne '+d.line+' · '+esc(d.message)+'</button>').join("");
  }else{diag.hidden=true;diag.innerHTML="";}
  setStatus(diagnosticsList.length?diagnosticsList.length+" avertissement(s) · vérification visuelle":dirty?"Modifications non enregistrées":"Python · prêt");
  syncScroll();
}
function syncScroll(){$("highlight").style.transform="translate("+(-editor.scrollLeft)+"px,"+(-editor.scrollTop)+"px)";$("gutter").scrollTop=editor.scrollTop;}
$("diagnostics").addEventListener("click",e=>{
  const item=e.target.closest("[data-line]");if(!item)return;
  const targetLine=Number(item.dataset.line),start=editor.value.split("\n").slice(0,targetLine-1).join("\n").length+(targetLine>1?1:0);
  editor.focus();editor.setSelectionRange(start,start);editor.scrollTop=Math.max(0,(targetLine-2)*parseFloat(getComputedStyle(editor).lineHeight));refreshCursor();
});
function updatePosition(){
  const before=editor.value.slice(0,editor.selectionStart),row=before.split("\n");
  $("position").textContent="Ln "+row.length+", Col "+(row[row.length-1].length+1);
}
function hideCompletion(){$("completion").hidden=true;completionItems=[];completionIndex=0;}
function legacyFindCompletions(){
  const pos=editor.selectionStart,before=editor.value.slice(0,pos),line=before.slice(before.lastIndexOf("\n")+1);
  const member=line.match(/\b([A-Za-z_]\w*)\.([A-Za-z_]\w*)?$/);
  if(member&&MODULE_MEMBERS[member[1]]){
    const prefix=member[2]||"";
    return MODULE_MEMBERS[member[1]].filter(x=>x.toLowerCase().startsWith(prefix.toLowerCase())&&x!==prefix)
      .map(x=>({label:x,kind:"attribut",detail:member[1],insert:x}));
  }
  const imported=line.match(/\bfrom\s+([A-Za-z_]\w*)\s+import\s+([A-Za-z_]\w*)?$/);
  if(imported&&MODULE_MEMBERS[imported[1]]){
    const prefix=imported[2]||"";
    return MODULE_MEMBERS[imported[1]].filter(x=>x.toLowerCase().startsWith(prefix.toLowerCase())&&x!==prefix)
      .map(x=>({label:x,kind:"import",detail:"Depuis "+imported[1],insert:x}));
  }
  const m=before.match(/[A-Za-z_]\w*$/);
  if(!m||m[0].length<1)return [];
  const prefix=m[0];
  const pool=[];
  const add=(label,kind,detail,insert)=>{if(label.toLowerCase().startsWith(prefix.toLowerCase())&&label!==prefix&&!pool.some(x=>x.label===label))pool.push({label,kind,detail,insert:insert||label});};
  if(/\bfrom\s+[\w.]+\s+import\s+\w*$/.test(line))return [];
  Object.keys(SNIPPETS).forEach(x=>add(x,"modèle","Structure Python",SNIPPETS[x]));
  KEYWORDS.forEach(x=>add(x,"mot-clé","Python"));
  BUILTINS.forEach(x=>add(x,"fonction",BUILTIN_SIGNATURES[x]||"Fonction intégrée"));
  MODULES.forEach(x=>add(x,"module","Module Python"));
  const seen=new Set();(editor.value.match(/[A-Za-z_]\w*/g)||[]).forEach(x=>{if(!seen.has(x)){seen.add(x);add(x,"local","Dans ton code");}});
  return pool.slice(0,35);
}
function showCompletion(){
  const items=findCompletions();
  if(!items.length){hideCompletion();return;}
  completionItems=items;completionIndex=0;renderCompletion();
}
function renderCompletion(){
  const box=$("completion");box.innerHTML="";box.hidden=false;
  completionItems.slice(0,9).forEach((item,i)=>{
    const b=document.createElement("button");b.className="completion-item"+(i===completionIndex?" selected":"");
    b.innerHTML='<span class="completion-kind">'+esc(item.kind)+'</span><span class="completion-label">'+esc(item.label)+'</span><span class="completion-detail">'+esc(item.detail)+'</span>';
    b.onpointerdown=e=>e.preventDefault();b.onclick=()=>acceptCompletion(i);box.append(b);
  });
}
const SNIPPETS={
  def:"def fonction():\n    ",
  class:"class MaClasse:\n    def __init__(self):\n        ",
  if:"if condition:\n    ",
  elif:"elif condition:\n    ",
  for:"for element in elements:\n    ",
  while:"while condition:\n    ",
  try:"try:\n    \nexcept Exception as erreur:\n    ",
  with:"with open(\"fichier.txt\", \"r\", encoding=\"utf-8\") as fichier:\n    ",
  print:"print()",
  main:'if __name__ == "__main__":\n    '
};
function acceptCompletion(index){
  const item=completionItems[index];if(!item)return;
  const pos=editor.selectionStart,m=editor.value.slice(0,pos).match(/[A-Za-z_]\w*$/);if(!m)return;
  const start=pos-m[0].length;editor.setRangeText(item.insert,start,pos,"end");hideCompletion();editor.focus();onEditorInput();
}
function onEditorInput(){
  clearTimeout(saveTimer);saveTimer=setTimeout(saveCurrent,800);
  dirty=true;renderTabs();renderEditor();setStatus("Modifications non enregistrées");updatePosition();showCompletion();
}
editor.addEventListener("input",onEditorInput);
editor.addEventListener("click",()=>{renderEditor();updatePosition();showCompletion();});
editor.addEventListener("keyup",e=>{if(["ArrowUp","ArrowDown","Enter","Tab","Escape"].includes(e.key))return;renderEditor();updatePosition();showCompletion();});
editor.addEventListener("scroll",syncScroll);
editor.addEventListener("keydown",e=>{
  if(e.ctrlKey&&!e.shiftKey&&e.key.toLowerCase()==="s"){e.preventDefault();saveCurrent();return;}
  if(e.ctrlKey&&e.key===" "){e.preventDefault();showCompletion();return;}
  if(e.ctrlKey&&e.key==="/"){
    e.preventDefault();
    const start=editor.selectionStart,end=editor.selectionEnd,value=editor.value;
    const lineStart=value.lastIndexOf("\n",start-1)+1,lineEnd=value.indexOf("\n",end),finish=lineEnd<0?value.length:lineEnd;
    const selected=value.slice(lineStart,finish),lines=selected.split("\n");
    const uncomment=lines.every(line=>/^\s*#/.test(line)||!line.trim());
    const changed=lines.map(line=>uncomment?line.replace(/^([ \t]*)# ?/,"$1"):line.replace(/^([ \t]*)/,"$1# ")).join("\n");
    editor.setRangeText(changed,lineStart,finish,"select");onEditorInput();return;
  }
  if(!$("completion").hidden){
    if(e.key==="ArrowDown"){e.preventDefault();completionIndex=(completionIndex+1)%completionItems.length;renderCompletion();return;}
    if(e.key==="ArrowUp"){e.preventDefault();completionIndex=(completionIndex+completionItems.length-1)%completionItems.length;renderCompletion();return;}
    if(e.key==="Enter"||e.key==="Tab"){e.preventDefault();acceptCompletion(completionIndex);return;}
    if(e.key==="Escape"){hideCompletion();return;}
  }
  const start=editor.selectionStart,end=editor.selectionEnd,value=editor.value;
  if(e.key==="Tab"){
    e.preventDefault();
    if(start!==end){
      const lineStart=value.lastIndexOf("\n",start-1)+1,lineEnd=value.indexOf("\n",end);
      const finish=lineEnd<0?value.length:lineEnd,selected=value.slice(lineStart,finish);
      if(e.shiftKey){
        const changed=selected.replace(/^( {1,4}|\t)/gm,"");
        editor.setRangeText(changed,lineStart,finish,"select");
      }else{
        const changed=selected.split("\n").map(line=>"    "+line).join("\n");
        editor.setRangeText(changed,lineStart,finish,"select");
      }
    }else if(e.shiftKey){
      const lineStart=value.lastIndexOf("\n",start-1)+1,spaces=value.slice(lineStart,start).match(/^( {1,4}|\t)/);
      if(spaces)editor.setRangeText("",lineStart,lineStart+spaces[0].length,"end");
    }else editor.setRangeText("    ",start,end,"end");
    onEditorInput();return;
  }
  if(e.key==="Enter"){
    e.preventDefault();
    const lineStart=value.lastIndexOf("\n",start-1)+1,line=value.slice(lineStart,start),trim=line.trim(),indent=(line.match(/^[ \t]*/)||[""])[0];
    let nextIndent=indent;
    const before=value.slice(0,start);
    const opens=(before.match(/[([{]/g)||[]).length-(before.match(/[)\]}]/g)||[]).length;
    if(opens>0)nextIndent+="    ";
    else if(/:\s*(#.*)?$/.test(trim))nextIndent+="    ";
    if(/^(else|elif|except|finally|case)\b/.test(trim)&&nextIndent.length>=4)nextIndent=nextIndent.slice(0,-4);
    if(/^(return|pass|break|continue|raise)\b/.test(trim)&&indent.length>=4)nextIndent=indent.slice(0,-4);
    const closing=/^[)\]}]/.test(value.slice(end));
    if(closing&&opens>0&&nextIndent.length>=4)nextIndent=nextIndent.slice(0,-4);
    editor.setRangeText("\n"+nextIndent,start,end,"end");onEditorInput();return;
  }
  if(start===end&&["(","[","{","\"","'"].includes(e.key)){
    const close={"(" : ")", "[":"]", "{":"}", "\"":"\"", "'":"'"}[e.key];
    e.preventDefault();editor.setRangeText(e.key+close,start,end,"end");editor.selectionStart=editor.selectionEnd=start+1;onEditorInput();return;
  }
  if(start===end&&(e.key===")"||e.key==="]"||e.key==="}"||e.key===String.fromCharCode(34)||e.key===String.fromCharCode(39))&&value[start]===e.key){e.preventDefault();editor.selectionStart=editor.selectionEnd=start+1;return;}
  if(e.key==="Backspace"&&start===end&&start>0&&value.slice(start-4,start)==="    "){e.preventDefault();editor.setRangeText("",start-4,start,"end");onEditorInput();}
});
function refreshCursor(){renderEditor();updatePosition();}
editor.addEventListener("select",refreshCursor);
$("statusMessage").onclick=()=>{$("diagnostics").hidden=!$("diagnostics").hidden;};
$("fontDown").onclick=()=>{fontSize=Math.max(12,fontSize-1);document.documentElement.style.setProperty("--font",fontSize+"px");try{localStorage.setItem("editeur.font",fontSize);}catch(e){}};
$("fontUp").onclick=()=>{fontSize=Math.min(22,fontSize+1);document.documentElement.style.setProperty("--font",fontSize+"px");};
$("themeToggle").onclick=()=>{theme=theme==="dark"?"light":"dark";document.documentElement.dataset.theme=theme;A.setTheme(theme==="light");try{localStorage.setItem("editeur.theme",theme);}catch(e){}};
window.bhSaveNow=saveCurrent;
window.bhRefreshProjects=refreshProjects;
window.bhSharedFolderChanged=()=>{refreshProjects();$("sharedFolderStatus").textContent=A.sharedFolderStatus();setStatus("Dossier partagé synchronisé.");};
window.bhImportedProject=name=>{
  refreshProjects();openProject(name);setStatus("Projet importé · "+name);
};
window.bhImportedFile=name=>{
  files=JSON.parse(A.files(project)||"[]").filter(x=>x.toLowerCase().endsWith(".py"));
  if(!files.includes(name))files.push(name);
  files.sort();openFile(name);renderTree();setStatus("Fichier importé · "+name);
};
window.bhBack=()=>{
  if($("dialog").classList.contains("open")){closeDialog();resetDialog();return true;}
  if($("drawer").classList.contains("open")){closeDrawer();return true;}
  if($("workspace").classList.contains("active")){if(!saveCurrent())return true;refreshProjects();showScreen("home");return true;}
  return false;
};
document.documentElement.dataset.theme=theme;
document.documentElement.style.setProperty("--font",fontSize+"px");
try{A.setTheme(theme==="light");}catch(e){}
refreshProjects();
try{$("sharedFolderStatus").textContent=A.sharedFolderStatus();}catch(e){}


function basicDiagnostics(source){return window.PythonEditorEngine.analyze(source);}
function findCompletions(){return window.PythonEditorEngine.complete(editor.value,editor.selectionStart);}
const saveCurrentBase=saveCurrent;
function historyKey(){return "editeur.history."+project+"."+currentFile;}
function recordHistory(){if(!project||!currentFile)return false;try{let k=historyKey(),a=JSON.parse(localStorage.getItem(k)||"[]"),v=editor.value;if(a.length&&a[a.length-1].value===v)return;a.push({time:Date.now(),value:v});while(a.length>20)a.shift();localStorage.setItem(k,JSON.stringify(a));}catch(e){}}
saveCurrent=function(){const ok=saveCurrentBase();if(ok&&!dirty)recordHistory();return ok;};
function gotoLine(n){n=Math.max(1,Math.min(editor.value.split("\n").length,Number(n)||1));let p=editor.value.split("\n").slice(0,n-1).join("\n").length+(n>1?1:0);editor.focus();editor.setSelectionRange(p,p);editor.scrollTop=Math.max(0,(n-2)*parseFloat(getComputedStyle(editor).lineHeight));refreshCursor();}
function currentWord(){let p=editor.selectionStart,s=editor.value,a=p,b=p;while(a>0&&/[A-Za-z_0-9]/.test(s[a-1]))a--;while(b<s.length&&/[A-Za-z_0-9]/.test(s[b]))b++;return s.slice(a,b);}
$("toolFormat").onclick=()=>{let before=editor.value,after=window.PythonEditorEngine.formatIndent(before);if(after!==before){editor.value=after;onEditorInput();saveCurrent();setStatus("Indentation normalisée");}else setStatus("Aucune modification nécessaire");};
$("toolGoTo").onclick=()=>{const value=prompt("Numéro de ligne à ouvrir :");if(value)gotoLine(value);};
$("toolDocs").onclick=()=>{let n=currentWord()||prompt("Nom d'une fonction, d'un mot-clé ou d'un module Python :");if(n)alert(window.PythonEditorEngine.documentation(n));};
$("toolSearch").onclick=()=>{let q=prompt("Texte à rechercher dans le projet Python :");if(!q)return;let hits=[];JSON.parse(A.files(project)||"[]").filter(x=>x.toLowerCase().endsWith(".py")).forEach(path=>{let src=path===currentFile?editor.value:(A.read(project,path)||"");src.split("\n").forEach((line,i)=>{if(line.toLowerCase().includes(q.toLowerCase()))hits.push({path,line:i+1,text:line.trim()});});});if(!hits.length){alert("Aucun résultat.");return;}let choice=prompt(hits.slice(0,40).map((x,i)=>(i+1)+". "+x.path+":"+x.line+" "+x.text).join("\n")+"\n\nNuméro du résultat :");let hit=hits[Number(choice)-1];if(!hit)return;if(hit.path!==currentFile&&!openFile(hit.path))return;gotoLine(hit.line);};
$("toolHistory").onclick=()=>{if(!project||!currentFile)return;let a=[];try{a=JSON.parse(localStorage.getItem(historyKey())||"[]");}catch(e){}if(!a.length){alert("Aucun historique pour ce fichier.");return;}let choice=prompt("Historique (20 versions maximum) :\n"+a.map((x,i)=>(i+1)+". "+new Date(x.time).toLocaleString()).join("\n")+"\n\nNuméro à restaurer :");let item=a[Number(choice)-1];if(!item||!confirm("Restaurer cette ancienne version ?"))return;editor.value=item.value;onEditorInput();saveCurrent();setStatus("Ancienne version restaurée");};
$("toolReplace").onclick=searchReplaceProject;
$("toolOutline").onclick=showOutline;
$("toolRefs").onclick=showReferences;

function projectPythonFiles(){return JSON.parse(A.files(project)||"[]").filter(x=>x.toLowerCase().endsWith(".py"));}
function searchReplaceProject(){
 const query=prompt("Texte exact à rechercher (respecte les majuscules) :");if(query===null||query==="")return;
 const replacement=prompt("Remplacer par :");if(replacement===null)return;
 if(!saveCurrent())return;
 const matches=[];projectPythonFiles().forEach(path=>{const src=path===currentFile?editor.value:(A.read(project,path)||"");const count=src.split(query).length-1;if(count)matches.push({path,src,count});});
 const total=matches.reduce((n,x)=>n+x.count,0);if(!total){alert("Aucune occurrence trouvée.");return;}
 if(!confirm("Remplacer "+total+" occurrence(s) dans "+matches.length+" fichier(s) Python ?"))return;
 let changed=0;for(const item of matches){const updated=item.src.split(query).join(replacement);if(updated!==item.src){if(!A.write(project,item.path,updated)){alert("Échec d'écriture dans "+item.path+". Les autres fichiers déjà traités ont été enregistrés.");return;}changed+=item.count;if(item.path===currentFile){editor.value=updated;dirty=false;}}}
 renderEditor();renderTabs();setStatus(changed+" remplacement(s) effectué(s)");alert(changed+" remplacement(s) effectué(s).");
}
function showOutline(){
 const defs=window.PythonEditorEngine.definitions(editor.value);if(!defs.length){alert("Aucune fonction ou classe détectée dans ce fichier.");return;}
 const choice=prompt("Structure du fichier — indique un nom ou un numéro :\n"+defs.map((d,i)=>(i+1)+". "+d.kind+" "+d.name+" — ligne "+d.line).join("\n"));
 if(!choice)return;const d=defs.find(x=>x.name===choice.trim())||defs[Number(choice)-1];if(d)gotoLine(d.line);
}
function showReferences(){
 const name=currentWord();if(!name){alert("Place le curseur sur un nom Python ou sélectionne-le.");return;}
 const refs=[];projectPythonFiles().forEach(path=>{const src=path===currentFile?editor.value:(A.read(project,path)||"");window.PythonEditorEngine.references(src,name).forEach(x=>refs.push({path,line:x.line,column:x.column}));});
 if(!refs.length){alert("Aucune référence trouvée pour "+name+".");return;}
 const choice=prompt("Occurrences de « "+name+" » :\n"+refs.slice(0,80).map((r,i)=>(i+1)+". "+r.path+":"+r.line).join("\n")+"\n\nNuméro à ouvrir :");
 const hit=refs[Number(choice)-1];if(!hit)return;if(hit.path!==currentFile&&!openFile(hit.path))return;gotoLine(hit.line);
}

window.bhRunEditorChecks=()=>window.PythonEditorEngine.analyze(editor.value);

