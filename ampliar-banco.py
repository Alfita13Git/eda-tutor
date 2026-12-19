"""Amplía el banco desde los originales privados. Mantener el orden de las filas para conservar los identificadores."""
from pathlib import Path
import fitz, json, zipfile, hashlib, re
from PIL import Image, ImageDraw
import tempfile
D=Path('dist')
E=Path('../../08 - Exámenes')
zip_path=E/'exams_sp.zip'
if hashlib.sha256(zip_path.read_bytes()).hexdigest()!='eb699fe2490677352c1f86d45d5f9b3272e0a05bcbae1893a33d2a9c95c85277':
    raise ValueError('Ha cambiado el ZIP de exámenes. Verifica los índices del catálogo antes de regenerar.')
archive=zipfile.ZipFile(zip_path)
paths=[x for x in archive.namelist() if x.endswith('.pdf')]+[next(E.rglob(str(n)+' Extraordinaria ES*pdf')) for n in (2017,2018)]
assert len(paths)==62 and 'June2023_Cuest(b)' in paths[0] and 'ene22' in paths[52].lower()
data=(D/'data.js').read_text(encoding='utf8')
tasks=json.loads(data.split('const tasks=')[1].split('const colors=')[0])[:53]
orig=(D/'originales.js').read_text(encoding='utf8')
sheets=json.loads(orig.split('const sheets=')[1].strip().rstrip(';'))[:53]
sources=json.loads(orig.split('const originals=')[1].split('const sheets=')[0].strip().rstrip(';'))
sources={k:v for k,v in sources.items() if any(k in page for page in sheets)}
labels={'p':'Pilas','c':'Colas','l':'Listas','q':'Prioridad','r':'RAM','g':'Grafos','a':'Árboles','j':'Java'}
def add(keys,title,tags,mins):
    kind=2 if tags[0]=='r' else 1 if tags[0]=='q' else (5 if 'j' in tags else 3) if tags[0]=='g' else (6 if 'j' in tags else 4) if tags[0]=='a' else 0
    src=sources[keys[0]]
    ref=src['exam']+' · '+src['part'].split(' · 1/')[0]
    tip=['Anota el estado de cada estructura tras cada operación y la salida final.','Distingue la prioridad del orden de llegada y comprueba los empates.','Identifica el tamaño de entrada, cuenta las operaciones y justifica el crecimiento.','Marca el inicio, el orden de vecinos y los vértices visitados.','Dibuja los cambios paso a paso y comprueba las propiedades del árbol.','Define los datos de cada vértice, la condición de parada y el resultado del recorrido.','Indica qué devuelve cada llamada y trata el caso base antes de combinar resultados.'][kind]
    if 'j' in tags:tip='Lee todas las hojas del problema. Respeta las interfaces y el formato de respuesta del examen.'
    sheets.append(keys)
    tasks.append([-1,'Práctica',mins,kind,title,tip,ref,[labels[c] for c in tags]])
# Recortes ya presentes en el plan. Cada pregunta tiene su propio intento.
for line in """coste25|Modelo RAM · búsqueda en un array ordenado|r|14
alternar|Traza de una cola y una pila|cp|6
path|Recorridos del grafo desde A|g|7
tree|Coincidencias en dos árboles binarios|aj|22
l19|Sigue los cambios en una lista|l|7
p19|Traza de PriorityQueue|qc|7
e1|Salida de una lista en Java|l|8
e2|Pila y expresión postfija|pj|9
e3|Cola circular y complejidad|crj|16
e4|Recorrido del grafo de enero|g|7
e5|Reconstrucción y operaciones de un BST|a|10
eg1 eg2|Circuito de cúbits y camino máximo|gj|32
ea|Zigzag más largo de un árbol binario|aj|26
j1|Completa el bucle para obtener la complejidad pedida|rl|10
j2|Elige el TAD adecuado|pcl|6
j3|Filtra una cola con prioridad en una lista|qlc|13
j4|Interpreta la figura como grafo y árbol|ga|13
j5|Inserta del 1 al 15 en un BST|a|9
jg1 jg2|Número de Bacon y grados de separación|gj|30
ja1|Identifica el recorrido de un árbol|a|6
ja2|Cuenta nodos promedio en un árbol binario|aj|25
s1|Salida de la cola con prioridad|qc|10
s2|Modelo RAM · búsqueda ternaria|r|15
s3|Traza de colas y pila|cp|8
sg|Recorridos y programación del grafo|gj|40
sa1|Gestión eficiente de un conjunto de enteros|a|10
sa2|Clasifica el árbol como Oddy o Eveny|aj|20
stack|Invierte una pila en Java|pj|12
list|Salida del programa con listas|l|6""".splitlines():
    keys,title,tags,m=line.split('|')
    add(keys.split(),title,tags,int(m))

# Documento, convocatoria, apartado, hojas, título, temas y tiempo orientativo.
# Una coma separa hojas de un problema. Las coordenadas están en puntos PDF.
catalogue="""0 E23 B1 1:148:551|Traza de una cola enlazada|c|6
0 E23 B2 1:551|BFS y DFS desde D|g|7
0 E23 B3 2:44:280|Comprueba la implementación de una pila|p|8
0 E23 B4 2:280:652|Combina cola y pila en una traza|cp|6
0 E23 B2bis 2:652|Listas doblemente enlazadas|l|4
2 O23 B2 1:686|Elige estructuras para BFS y DFS|gcp|5
3 O23 P1 *|Ruta por las Minas de Moria|gj|30
4 O23 P2 *|Mediana de un BST|aj|22
5 E23 P2 *|Determina si el árbol es torcido|aj|20
6 E23 A1 1:117:394|Compara dos algoritmos para contar valores distintos|rl|15
6 E23 A2 1:394|Borra un nodo del AVL representado en un array|a|12
8 E24 B1 1:146|Implementa PriorityStack|pqj|16
8 E24 B2 2:55:144|Máximo de nodos para altura cuatro|a|4
8 E24 B3 2:144:393|Orden de visita de los vértices|g|6
8 E24 B4 2:393|Traza de pila y cola en Java|pc|6
10 E24 A1 1:141:675|Modelo RAM · cambios en un array|r|16
10 E24 A2 1:675|Inserciones y rotaciones en AVL|a|12
11 O24 A1 1:141:506|Complejidad del algoritmo de Euclides|r|14
11 O24 A2 1:506|Reconstruye un BST sin valores conocidos|a|14
13 O24 P2 *|Cuadro de eliminatorias de la NBA|aj|22
14 E24 P1 *|Transporte y reparto en una red|gj|30
15 E24 P2.1–P2.2 *|Árbol de decisión para diagnóstico|aj|22
20 O25 P3.1 1:132|Borra el nodo 70 y reequilibra el AVL|a|7
20 O25 P3.2 2:30|Simetría de árboles en visión por computador|aj|26
21 O25 P2.1–P2.2 *|Enjambre de drones|gj|40
28 E19 P1 *|Camino por la casa encantada|gj|35
29 E19 P2 *|Evalúa porcentajes y sumas en un árbol|aj|18
30 E19 C9 4:410:792:20:304|Elimina la raíz del BST|a|6
30 E19 C10 4:410:792:304:578|Equilibra el BST para obtener un AVL|a|7
31 O19 C1 1:207:280|Fundamentos del modelo RAM|r|5
31 O19 C2 1:280|Traza de cola, pila y lista|cpl|7
31 O19 C4 2:418|Cambios en una deque y una lista|cl|7
31 O19 C5 3:33:426|Determina la salida de una pila|p|6
31 O19 C6 3:426|Recorridos de un grafo etiquetado|g|9
31 O19 C7 4:47|Construye un BST y realiza las operaciones|a|10
32 O19 P1 *|Encuentra una ruta para la casa Stark|gj|32
33 O19 P2 *|Árbol del campeonato de kárate|aj|24
34 L20 L1.1 1:70:357|Invierte una pila y devuelve una lista|plj|10
34 L20 L1.2 1:357|De pila invertida a cola sin la cima|pcj|10
35 L20 L2.1 1:70:426|Extrae los pares de una cola y suma los impares|cpj|10
35 L20 L2.2 1:426|Cola de enteros y producto de impares|cpj|10
36 L20 L3.1 1:70:326|Calcula tamaño y suma de una lista|lj|10
36 L20 L3.2 1:326|Elemento central y producto de una lista|lj|10
37 O20 A1 1:159:262|Demuestra una cota con notación O|r|6
37 O20 A2 1:262:450|Construye la lista de adyacencia|g|7
37 O20 A3 1:450:509|Inserta diez claves en un AVL|a|10
37 O20 A4 1:509|Borra 80, 25 y 30 en un AVL|a|10
38 O20 B5 1:184:490|Sigue la ejecución con una pila|p|6
38 O20 B6 1:490|Operaciones de LinkedList|l|6
38 O20 B7 2:48:361|Sigue el orden de la cola|c|6
38 O20 B8 2:361|Traza del método con lista de enteros|l|6
38 O20 B9 3:48|Traza de una lista y una pila de enteros cortos|lp|7
39 O20 P2 *|Árbol de una torre humana en enero|aj|20
40 E20 C1 1:159:466|Justifica la cota de crecimiento|r|11
40 E20 C2 1:466|Representación de un árbol en un array|a|9
40 E20 C3 2:48|Recorridos y articulación en un grafo|g|9
41 E20 P2 *|Torre humana en la extraordinaria|aj|20
42 E20 P1 *|Ruta entre edificios en junio|gj|30
43 O20 P1 *|Camino de Peter Parker en enero|gj|30
45 O21 B4 1:181:680|Traza de cola y pila en enero|cp|6
45 O21 B5 1:680|Condición de cola vacía con LinkedList|cl|5
45 O21 B6 2:33:492|Traza de cola dinámica|c|7
45 O21 B7 2:492|Simula una pila con colas|pc|7
45 O21 B8 3:33|Combina cola y pila en un método|cp|7
48 E21 A1 1:143:490|Modelo RAM · máximo y mínimo de una matriz|r|13
48 E21 A2 1:490:550|Construye dos componentes conexas|g|8
48 E21 A3 1:550|Secuencia de operaciones en un AVL vacío|a|10
49 E21 B4 1:181:665|Cola y pila en la extraordinaria|cp|6
49 E21 B5 1:665|Extremos de una cola enlazada|cl|5
49 E21 B6 2:33:206|Operaciones de una cola de doble extremo|cp|6
49 E21 B7 2:206:586|Salida del programa con una cola|c|6
49 E21 B8 2:586|Limitaciones de las listas estáticas|l|5
50 E21 P1 *|Estacas seguras y ruta del tesoro|gj|30
51 O21 P1 *|Busca una ruta durante Filomena|gj|30
52 O22 A1 1:118:488|Cola circular con memoria estática|c|16
52 O22 A2 1:488|Reconstruye un AVL desde un array|a|12
53 O22 B1 1:137:543|Lista y pila de valores Short|lp|6
53 O22 B2 1:543|Cambia la salida de la pila a verdadero|p|6
53 O22 B3 2:33:78|Pilas para evaluar una expresión infija|p|4
53 O22 B4 2:78:241|Orden de visita en profundidad|g|6
53 O22 B5 2:241|Traza conjunta de cola y pila|cp|7
54 E22 A1 1:118:516|Complejidad de la criba de Eratóstenes|r|14
54 E22 A2 1:516|Diseña un AVL que rote al borrar un nodo|a|14
55 E22 B1 1:137:438|Traza de una LinkedList de enteros|l|6
55 E22 B2 1:438|Traza de lista enlazada y pila|lp|7
55 E22 B3 2:61:192|Orden de salida FIFO|c|4
55 E22 B4–C5 2:192|BFS y DFS sobre el mismo grafo|g|10
56 E22 P1 *|Montaje de droides|gj|30
58 O22 P1 *|Estaciones de la Resistencia|gj|30
60 E17 C1 1:174:318|Complejidad asintótica de los bucles|r|6
60 E17 C2 1:318|Compara dos pilas de enteros|p|6
60 E17 C3 2:60:460|Traza con lista, pila y cola|lpc|7
60 E17 C4 2:460|Salida del método con LinkedList|l|6
60 E17 C5 3:60|Elimina 29 y 90 de un AVL|a|16
60 E17 C6 4:57:341|Completa el grafo para un BFS|g|9
60 E17 C7 4:341|Completa el grafo para un DFS|g|9
61 E18 C1 1:173:306|Encuentra el término dominante|r|5
61 E18 C2 1:306:466|Inserta un elemento en una pila|pj|6
61 E18 C3 1:466|Traza de ArrayList|l|6
61 E18 C4 2:33:454|Traza de una cola y una pila|cp|6
61 E18 C5 2:454|Sigue la ejecución con tres estructuras|plc|7
61 E18 C6 3:47|Dibuja el grafo y recórrelo desde 1|g|15
61 E18 C7 4:47|Reconstruye el árbol binario a partir de recorridos|a|12"""
thumbs=[]
for row in catalogue.splitlines():
    spec,title,tags,minutes=row.split('|')
    idx,when,part,pages=spec.split()
    i=int(idx)
    file=paths[i]
    doc=fitz.open(stream=archive.read(file),filetype='pdf') if i<60 else fitz.open(file)
    exam={'E':'Extraordinaria · junio ','O':'Ordinaria · enero ','L':'Lineales · curso 2019/'}[when[0]]+'20'+when[1:]
    if part[0] in 'AB':part='C'+part[1:]+' · '+part[0]
    clips=[str(p+1)+':22' for p in range(len(doc))] if pages=='*' else pages.split(',')
    keys=[]
    for n,coords in enumerate(clips):
        pg,start,end,left,right=(list(map(int,coords.split(':')))+[0]*3)[:5]
        page=doc[pg-1]
        rect=fitz.Rect(left or 13,start,right or page.rect.width-13,end or min(page.rect.height,803))
        key='xn'+str(len(tasks))+chr(97+n)
        pix=page.get_pixmap(matrix=fitz.Matrix(2.4,2.4),clip=rect,alpha=False)
        path=D/'material'/(key+'.png')
        pix.save(path)
        keys.append(key)
        sources[key]=dict(file=Path(file).name,exam=exam,page=pg,part=part+(f' · {n+1}/{len(clips)}' if len(clips)>1 else ''),w=pix.width,h=pix.height,img=path.name,onlyCrop=True)
        im=Image.open(path);im.thumbnail((175,158));thumbs.append((key,im.convert('RGB')))
    add(keys,title,tags,int(minutes))
for j in range(0,len(thumbs),30):
    sheet=Image.new('RGB',(1080,910),'#c5ceda')
    draw=ImageDraw.Draw(sheet)
    for n,(k,img) in enumerate(thumbs[j:j+30]):
        x=n%6*180;y=n//6*182
        draw.text((x+3,y+1),k,fill='black');sheet.paste(img,(x,y+18))
    sheet.save(Path(tempfile.gettempdir())/f'eda-audit-{j}.png')
def dump(o):return json.dumps(o,ensure_ascii=False)
(D/'originales.js').write_text('const originals='+dump(sources)+';\nconst sheets='+dump(sheets)+';\n',encoding='utf8')
(D/'data.js').write_text(data.split('const tasks=')[0]+'const tasks=[\n'+',\n'.join(dump(t) for t in tasks)+']\nconst colors='+data.split('const colors=')[1],encoding='utf8')
hashes={v['img']:hashlib.sha256((D/'material'/v['img']).read_bytes()).hexdigest() for k,v in sources.items() if k.startswith('x')}
Path('cloud/banco-hashes.json').write_text(json.dumps(hashes,indent=2,sort_keys=True)+'\n',encoding='utf8')
print(len(tasks)-32,'ejercicios',len(sources),'imágenes',len(thumbs),'hojas nuevas')
