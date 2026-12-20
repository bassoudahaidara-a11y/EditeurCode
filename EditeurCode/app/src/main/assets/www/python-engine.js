"use strict";
(function(root){
const KW=new Set("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case".split(" "));
const BI="abs all any ascii bin bool breakpoint bytearray bytes callable chr classmethod compile complex delattr dict dir divmod enumerate eval exec filter float format frozenset getattr globals hasattr hash help hex id input int isinstance issubclass iter len list locals map max memoryview min next object oct open ord pow print property range repr reversed round set setattr slice sorted staticmethod str sum super tuple type vars zip".split(" ");
const MOD="abc argparse array asyncio base64 bisect calendar cmath collections concurrent copy csv dataclasses datetime decimal enum fnmatch fractions functools glob hashlib heapq html http inspect io itertools json logging math operator os pathlib pickle platform random re shutil socket statistics string subprocess sys tempfile textwrap threading time tkinter typing unittest urllib uuid warnings xml zipfile".split(" ");
const MEMBERS={
math:"ceil comb copysign cos degrees e exp factorial floor fmod frexp fsum gcd hypot inf isclose isfinite isnan lcm ldexp log log10 log2 modf pi pow radians sin sqrt tan tau trunc",
random:"choice choices getrandbits randint randrange sample seed shuffle uniform",
os:"chdir environ getcwd listdir makedirs mkdir remove rename replace rmdir walk path",
pathlib:"Path PurePath",
json:"dump dumps load loads JSONDecoder JSONEncoder",
datetime:"date datetime timedelta time timezone",
time:"sleep time ctime strftime perf_counter",
re:"compile findall finditer fullmatch match search split sub",
sys:"argv exit path platform version stdin stdout stderr",
collections:"Counter defaultdict deque namedtuple OrderedDict",
numpy:"array arange dot linspace mean ones reshape sqrt sum zeros ndarray",
pandas:"DataFrame Series read_csv read_excel concat",
requests:"get post put delete Session",
pygame:"display draw event font image init key mixer time",
sympy:"Eq Symbol diff factor integrate limit solve simplify",
builtins:"abs all any bool dict enumerate filter float int len list map max min open print range reversed round set sorted str sum tuple type zip"
};
const DOC={
print:"print(*objects, sep=' ', end='\\\\n', file=None, flush=False)\\nAffiche les objets dans la sortie standard.",
input:"input(prompt='')\\nAffiche une invitation facultative et renvoie le texte saisi sous forme de chaîne.",
range:"range(stop) ou range(start, stop, step=1)\\nProduit une suite d'entiers. La borne stop est exclue.",
len:"len(s)\\nRenvoie le nombre d'éléments d'un objet.",
enumerate:"enumerate(iterable, start=0)\\nAssocie un compteur à chaque élément d'un itérable.",
zip:"zip(*iterables, strict=False)\\nRegroupe les éléments de plusieurs itérables position par position.",
open:"open(file, mode='r', buffering=-1, encoding=None, errors=None, newline=None)\\nOuvre un fichier et renvoie un objet fichier. Utilise un bloc with pour le fermer automatiquement.",
list:"list(iterable=())\\nConstruit une liste modifiable.",
dict:"dict(**kwargs) ou dict(mapping)\\nConstruit un dictionnaire associant des clés à des valeurs.",
sum:"sum(iterable, start=0)\\nAdditionne les éléments d'un itérable.",
sorted:"sorted(iterable, *, key=None, reverse=False)\\nRenvoie une nouvelle liste triée.",
isinstance:"isinstance(obj, classinfo)\\nVérifie si un objet est une instance d'une classe ou d'un tuple de classes.",
def:"def nom(paramètres):\\nDéclare une fonction. Le bloc indenté contient son corps.",
class:"class Nom(ClasseDeBase):\\nDéclare une classe et son espace de noms.",
if:"if condition:\\nExécute le bloc indenté si la condition est vraie. elif et else sont facultatifs.",
for:"for élément in iterable:\\nParcourt les éléments d'un itérable.",
while:"while condition:\\nRépète le bloc tant que la condition reste vraie.",
try:"try:\\n    ...\\nexcept Exception as erreur:\\n    ...\\nGère les exceptions. finally peut ajouter un bloc toujours exécuté.",
with:"with ressource as nom:\\n    ...\\nGère automatiquement l'entrée et la sortie d'un contexte.",
lambda:"lambda paramètres: expression\\nCrée une petite fonction anonyme composée d'une expression.",
return:"return valeur\\nTermine une fonction et renvoie éventuellement une valeur."
};
const SNIPPETS={
def:"def fonction(parametre):\\n    ",
class:"class MaClasse:\\n    def __init__(self):\\n        ",
if:"if condition:\\n    ",
elif:"elif condition:\\n    ",
for:"for element in elements:\\n    ",
while:"while condition:\\n    ",
try:"try:\\n    \\nexcept Exception as erreur:\\n    ",
with:"with open(\\"fichier.txt\\", \\"r\\", encoding=\\"utf-8\\") as fichier:\\n    ",
main:"if __name__ == \\"__main__\\":\\n    ",
print:"print()"
};
const BUILTIN_METHODS={
list:"append clear copy count extend index insert pop remove reverse sort",
dict:"clear copy fromkeys get items keys pop popitem setdefault update values",
str:"capitalize casefold center count encode endswith expandtabs find format format_map index isalnum isalpha isdecimal isdigit islower isnumeric isspace istitle isupper join ljust lower lstrip partition replace rfind rindex rjust rpartition rsplit rstrip split splitlines startswith strip swapcase title translate upper zfill",
set:"add clear copy difference difference_update discard intersection intersection_update isdisjoint issubset issuperset pop remove symmetric_difference union update",
tuple:"count index",
int:"as_integer_ratio bit_count bit_length conjugate denominator from_bytes numerator to_bytes",
float:"as_integer_ratio conjugate fromhex hex is_integer"
};
const TYPE_HINTS={"[]":"list","list(":"list","{}":"dict","dict(":"dict","set(":"set","set()":"set","()":"tuple","tuple(":"tuple","str(":"str","int(":"int","float(":"float"};
function tokenize(source){
 const src=String(source),tokens=[],errors=[];let i=0,line=1,col=0,bracket=0;
 const advance=()=>{const c=src[i++];if(c==="\\n"){line++;col=0;}else col++;return c;};
 while(i<src.length){
  const c=src[i],start=i,ln=line,cl=col;
  if(/\\s/.test(c)){advance();continue;}
  if(c==="#"){while(i<src.length&&src[i]!=="\\n")advance();tokens.push({type:"comment",value:src.slice(start,i),line:ln,column:cl,start,end:i});continue;}
  if(c==="@"&&(!src.slice(src.lastIndexOf("\\n",i-1)+1,i).trim())){advance();while(i<src.length&&/[\\w.]/.test(src[i]))advance();tokens.push({type:"decorator",value:src.slice(start,i),line:ln,column:cl,start,end:i});continue;}
  let prefix="",qpos=i;
  if(/[rRuUbBfF]/.test(c)){let j=i;while(j<src.length&&/[rRuUbBfF]/.test(src[j])&&j-i<3)j++;if(src[j]==="'"||src[j]==='"'){prefix=src.slice(i,j);qpos=j;}}
  if(c==="'"||c==='"'||prefix){
   const q=src[qpos],triple=src.slice(qpos,qpos+3)===q.repeat(3),delim=triple?q.repeat(3):q;
   while(i<qpos)advance();for(let k=0;k<delim.length;k++)advance();
   let closed=false;
   while(i<src.length){
    if(src.slice(i,i+delim.length)===delim){for(let k=0;k<delim.length;k++)advance();closed=true;break;}
    if(!triple&&src[i]==="\\n")break;
    if(src[i]==="\\\\"){advance();if(i<src.length)advance();continue;}
    advance();
   }
   const val=src.slice(start,i);tokens.push({type:prefix.toLowerCase().includes("f")?"fstring":"string",value:val,line:ln,column:cl,start,end:i});
   if(!closed)errors.push({line:ln,column:cl,message:"Chaîne de caractères non terminée."});
   continue;
  }
  if(/[A-Za-z_]/.test(c)){advance();while(i<src.length&&/[A-Za-z_0-9]/.test(src[i]))advance();const val=src.slice(start,i);tokens.push({type:KW.has(val)?"keyword":"name",value:val,line:ln,column:cl,start,end:i});continue;}
  if(/[0-9]/.test(c)||c==="."&&/[0-9]/.test(src[i+1]||"")){advance();while(i<src.length&&/[A-Za-z_0-9.]/.test(src[i]))advance();tokens.push({type:"number",value:src.slice(start,i),line:ln,column:cl,start,end:i});continue;}
  const op=["**=","//=","<<=",">>=","...","==","!=","<=",">=","+=","-=","*=","/=","%=","//","**","<<",">>","->",":=","&=","|=","^="].find(x=>src.startsWith(x,i));
  if(op){for(let k=0;k<op.length;k++)advance();tokens.push({type:"operator",value:op,line:ln,column:cl,start,end:i});continue;}
  advance();if("([{".includes(c))bracket++;if(")]}".includes(c))bracket=Math.max(0,bracket-1);
  tokens.push({type:"operator",value:c,line:ln,column:cl,start,end:i});
 }
 return {tokens,errors,bracketDepth:bracket};
}
function symbols(source){
 const map=new Map(),imports=new Map(),types=new Map(),add=(name,kind,line,detail)=>{if(name&&!map.has(name))map.set(name,{name,kind,line,detail:detail||""});};
 String(source).split("\\n").forEach((s,i)=>{let m;
  if((m=/^\\s*(?:async\\s+)?def\\s+([A-Za-z_]\\w*)\\s*\\(([^)]*)\\)/.exec(s))){add(m[1],"fonction",i+1,m[2]);m[2].split(",").forEach(p=>{let v=p.trim().replace(/^\\*{1,2}/,"").split("=")[0].split(":")[0].trim();if(/^[A-Za-z_]\\w*$/.test(v))add(v,"paramètre",i+1,m[1]);});}
  if((m=/^\\s*class\\s+([A-Za-z_]\\w*)/.exec(s)))add(m[1],"classe",i+1);
  if((m=/^\\s*import\\s+([A-Za-z_]\\w*(?:\\.[A-Za-z_]\\w*)*)(?:\\s+as\\s+([A-Za-z_]\\w*))?/.exec(s))){const alias=m[2]||m[1].split(".")[0];add(alias,"module",i+1,m[1]);imports.set(alias,m[1]);}
  if((m=/^\\s*from\\s+([A-Za-z_]\\w*(?:\\.[A-Za-z_]\\w*)*)\\s+import\\s+(.+)/.exec(s)))m[2].split(",").forEach(p=>{const a=p.trim().split(/\\s+as\\s+/);add(a[1]||a[0],"import",i+1,m[1]);});
  if((m=/^\\s*([A-Za-z_]\\w*)\\s*(?::[^=]+)?=(?!=)\\s*(.*)/.exec(s))){add(m[1],"variable",i+1);for(const [k,v] of Object.entries(TYPE_HINTS))if(m[2].startsWith(k)){types.set(m[1],v);break;}const call=/^([A-Za-z_]\\w*)\\(/.exec(m[2]);if(call&&BUILTIN_METHODS[call[1]])types.set(m[1],call[1]);}
  if((m=/^\\s*for\\s+([A-Za-z_]\\w*)\\s+in\\b/.exec(s)))add(m[1],"variable",i+1);
 });
 return {items:[...map.values()],imports,types};
}
function inCommentOrString(src,pos){const before=String(src).slice(0,pos),line=before.slice(before.lastIndexOf("\\n")+1);let quote=null,escape=false;for(let i=0;i<line.length;i++){const c=line[i];if(quote){if(escape)escape=false;else if(c==="\\\\")escape=true;else if(c===quote)quote=null;}else if(c==="#" )return true;else if(c==="'"||c==='"')quote=c;}return !!quote;}
function complete(source,pos){
 const src=String(source),before=src.slice(0,pos),line=before.slice(before.lastIndexOf("\\n")+1),sym=symbols(src),pool=[];
 if(inCommentOrString(src,pos))return [];
 const member=/\\b([A-Za-z_]\\w*)\\.([A-Za-z_]\\w*)?$/.exec(line);
 const add=(name,kind,detail,insert)=>{if(name&&!pool.some(x=>x.label===name))pool.push({label:name,kind,detail:detail||"",insert:insert||name});};
 if(member){
  const base=member[1],prefix=member[2]||"",mod=sym.imports.get(base)||base,type=sym.types.get(base)||base;
  const list=MEMBERS[mod]||BUILTIN_METHODS[type]||[];
  return list.split?list.split(" ").filter(n=>n.toLowerCase().startsWith(prefix.toLowerCase())&&n!==prefix).map(n=>({label:n,kind:"membre",detail:mod,insert:n})):list.filter(n=>n.toLowerCase().startsWith(prefix.toLowerCase())&&n!==prefix).map(n=>({label:n,kind:"méthode",detail:type,insert:n}));
 }
 const from=/\\bfrom\\s+([A-Za-z_]\\w*)\\s+import\\s+([A-Za-z_]\\w*)?$/.exec(line);
 if(from){const prefix=from[2]||"",list=(MEMBERS[from[1]]||"").split(" ");return list.filter(n=>n.startsWith(prefix)&&n!==prefix).map(n=>({label:n,kind:"import",detail:"Depuis "+from[1],insert:n}));}
 const match=before.match(/[A-Za-z_]\\w*$/);if(!match)return [];
 const prefix=match[0];if(prefix.length<1)return [];
 if(/\\b(?:from|import)\\s+[\\w.]*$/.test(line)){MOD.forEach(n=>{if(n.startsWith(prefix)&&n!==prefix)add(n,"module","Module Python");});return pool.slice(0,40);}
 Object.entries(SNIPPETS).forEach(([n,v])=>{if(n.startsWith(prefix)&&n!==prefix)add(n,"modèle","Structure Python",v);});
 KW.forEach(n=>{if(n.startsWith(prefix)&&n!==prefix)add(n,"mot-clé","Python");});
 BI.forEach(n=>{if(n.startsWith(prefix)&&n!==prefix)add(n,"fonction",DOC[n]||"Fonction intégrée");});
 MOD.forEach(n=>{if(n.startsWith(prefix)&&n!==prefix)add(n,"module","Module Python");});
 sym.items.forEach(x=>{if(x.name.startsWith(prefix)&&x.name!==prefix)add(x.name,x.kind,"Ligne "+x.line);});
 return pool.slice(0,40);
}
function analyze(source){
 const src=String(source),lines=src.split("\\n"),lex=tokenize(src),out=[],add=(line,message,severity="error",column=0)=>{if(!out.some(x=>x.line===line&&x.message===message))out.push({line,message,severity,column});};
 lex.errors.forEach(x=>add(x.line,x.message,"error",x.column));
 const stack=[],tokens=lex.tokens.filter(t=>t.type!=="comment"&&t.type!=="string"&&t.type!=="fstring");
 tokens.forEach(t=>{if("([{".includes(t.value))stack.push(t);else if(")]}".includes(t.value)){const expected={")":"(","]":"[","}":"{"}[t.value],top=stack[stack.length-1];if(!top||top.value!==expected)add(t.line,"Symbole fermant sans ouverture correspondante.","error",t.column);else stack.pop();}});
 stack.forEach(t=>add(t.line,"Symbole « "+t.value+" » non fermé.","error",t.column));
 const blockStack=[];let bracketDepth=0,loopDepth=0,seenDefs=new Set(),seenImports=new Set();
 lines.forEach((raw,i)=>{
  const lineNo=i+1,trim=raw.trim();if(!trim||trim.startsWith("#"))return;
  const indentText=(raw.match(/^[ \\t]*/)||[""])[0],indent=indentText.replace(/\\t/g,"    ").length;
  if(indentText.includes(" ")&&indentText.includes("\\t"))add(lineNo,"Ne mélange pas tabulations et espaces.","warning");
  if(/[ \\t]+$/.test(raw))add(lineNo,"Espaces inutiles à la fin de la ligne.","info");
  const visible=trim.replace(/#.*$/,"").trimEnd();
  const tokenLine=lex.tokens.filter(t=>t.line===lineNo);
  const hasOpen=tokenLine.some(t=>"([{".includes(t.value))&&tokenLine.some(t=>"([{".includes(t.value)&&!stack.includes(t));
  if(bracketDepth===0){
   while(blockStack.length&&indent<blockStack[blockStack.length-1].indent)blockStack.pop();
   if(blockStack.length&&indent===blockStack[blockStack.length-1].indent&&blockStack[blockStack.length-1].expectsBody){add(lineNo,"Bloc sans indentation : une instruction indentée est attendue.");blockStack.pop();}
  }
  const startsBlock=/^(async\\s+def|async\\s+for|async\\s+with|if|elif|else|for|while|def|class|try|except|finally|with|match|case)\\b/.test(visible);
  if(startsBlock&&!/:\\s*(?:#.*)?$/.test(visible)&&!visible.endsWith("\\\\"))add(lineNo,"Deux-points probablement manquant à la fin du bloc.");
  if(/^(def|class|if|elif|for|while|try|with|match)\\s*:?$/.test(visible))add(lineNo,"Instruction incomplète.");
  if(/^(return|yield)\\b/.test(visible)&&indent===0)add(lineNo,"Cette instruction doit se trouver dans une fonction.");
  if(/^(break|continue)\\b/.test(visible)&&loopDepth===0)add(lineNo,"Cette instruction doit se trouver dans une boucle.","warning");
  if(/^(elif|else)\\b/.test(visible)&&!lines.slice(0,i).some(x=>/^\\s*(if|elif)\\b/.test(x.trim())))add(lineNo,"Branche conditionnelle sans if précédent.","warning");
  if(/^(except|finally)\\b/.test(visible)&&!lines.slice(0,i).some(x=>/^\\s*try\\b/.test(x.trim())))add(lineNo,"Bloc except/finally sans try précédent.","warning");
  const dm=/^(?:async\\s+)?def\\s+([A-Za-z_]\\w*)\\s*\\((.*)\\)\\s*:/ .exec(visible);
  const cm=/^class\\s+([A-Za-z_]\\w*)/.exec(visible);
  if(dm){if(seenDefs.has(dm[1]))add(lineNo,"Définition répétée : "+dm[1],"warning");seenDefs.add(dm[1]);const args=dm[2].split(",").map(x=>x.trim().split(/[=:]/)[0].replace(/^\\*{1,2}/,"").trim()).filter(Boolean);if(new Set(args).size!==args.length)add(lineNo,"Paramètre répété dans la définition.");}
  if(cm){if(seenDefs.has(cm[1]))add(lineNo,"Définition répétée : "+cm[1],"warning");seenDefs.add(cm[1]);}
  const im=/^(?:from\\s+([\\w.]+)\\s+)?import\\s+([\\w., *]+)$/.exec(visible);if(im){const key=visible.replace(/\\s+/g," ");if(seenImports.has(key))add(lineNo,"Import répété.","info");seenImports.add(key);}
  if(/^\\s*(?:True|False|None)\\s*=/.test(raw))add(lineNo,"Les constantes True, False et None ne peuvent pas être réaffectées.");
  if(/^(?:async\\s+)?(?:def|class)\\s*$/.test(visible))add(lineNo,"Nom de fonction ou de classe manquant.");
  const opensSuite=startsBlock&&/:\\s*(?:#.*)?$/.test(visible);
  if(opensSuite)blockStack.push({indent,expectsBody:true,line:lineNo});
  const opensLoop=/^(?:async\\s+)?(?:for|while)\\b/.test(visible);if(opensLoop)loopDepth++;
  if(/^(return|raise|break|continue|pass)\\b/.test(visible)&&indent===0)loopDepth=0;
  const delta=(visible.match(/[([{]/g)||[]).length-(visible.match(/[)\\]}]/g)||[]).length;bracketDepth=Math.max(0,bracketDepth+delta);
 });
 if(lines.length&&blockStack.length){const b=blockStack[blockStack.length-1];add(lines.length,"Le bloc commencé ligne "+b.line+" attend un corps indenté.","warning");}
 return out.sort((a,b)=>a.line-b.line||a.column-b.column);
}
function formatIndent(source){
 return String(source).replace(/\\r\\n?/g,"\\n").split("\\n").map(raw=>{
  const m=/^[ \\t]*/.exec(raw)[0],body=raw.slice(m.length).replace(/[ \\t]+$/,"");
  return m.replace(/\\t/g,"    ")+body;
 }).join("\\n");
}
function definitions(source){
 const out=[];String(source).split("\\n").forEach((line,i)=>{const m=/^\\s*(async\\s+)?(def|class)\\s+([A-Za-z_]\\w*)/.exec(line);if(m)out.push({name:m[3],kind:m[2],line:i+1,indent:(line.match(/^\\s*/)||[""])[0].length});});return out;
}
function references(source,name){
 if(!name)return [];const src=String(source),tokens=tokenize(src).tokens;
 return tokens.filter(t=>t.type==="name"&&t.value===name).map(t=>({line:t.line,column:t.column,start:t.start,end:t.end}));
}
function documentation(name){
 const n=String(name||"").trim();return DOC[n]||(KW.has(n)?"Mot-clé Python « "+n+" ».":BI.includes(n)?n+" — fonction intégrée Python.":MOD.includes(n)?"Module de la bibliothèque standard Python « "+n+" ».":MEMBERS[n]?"Membres connus : "+MEMBERS[n].split(" ").join(", "):"Aucune fiche locale pour « "+n+" ». La documentation complète n'est pas embarquée hors ligne.");
}
root.PythonEditorEngine={tokenize,symbols,complete,analyze,formatIndent,definitions,references,documentation};
})(window);
