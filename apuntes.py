"""Material de estudio local. Las consultas nunca proporcionan rutas ni controlan el índice."""
import json
import math
import os
import re
import tempfile
import unicodedata
from collections import Counter
from pathlib import Path

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent.parent
VERSION = 2
TOPICS = ('pila cola', 'prioridad priorityqueue compareto', 'ram complejidad coste',
          'grafo bfs dfs', 'arbol avl bst', 'grafo java', 'arbol java', '')
ALIASES = {
    'pila':'pilas stack stacks lifo push pop',
    'lista':'listas list lists arraylist linkedlist', 'prioridad':'prioridades priority priorityqueue comparable compareto',
    'arbol':'arboles tree trees bintreeinterface nodebintree', 'grafo':'grafos graph graphs',
    'vertice':'vertices vertex', 'arista':'aristas edges edge', 'nodo':'nodos node',
    'bfs':'anchura amplitud', 'dfs':'profundidad', 'avl':'reequilibrado balanceo rotaciones rotacion',
    'bst':'abb', 'recursion':'recursiva recursivo recursividad', 'recorrido':'recorridos recorrer',
    'bucle':'bucles while for iteraciones', 'ram':'complejidad operaciones coste costo costes',
    'distancia':'distancias', 'camino':'caminos ruta', 'hoja':'hojas', 'cola':'colas queue queues fifo enqueue dequeue deque',
    'iterador':'iteradores iterator', 'conjunto':'conjuntos set sets', 'hijo':'hijos',
    'saliente':'salientes', 'binario':'binaria binarios binarias', 'eliminar':'eliminacion borrar borrado',
    'java':'codigo programar implementacion', 'minimo':'minimos minima minimas',
}
STOP = set('que con como los las por para del una uno unos unas sin hay esta este estos estas mismo cuando cual donde esto sobre hacer segun ejercicio ejercicios apartado problema pregunta respuesta explicame explicar explicas explica saber quiero entender entiendo porque tengo puedes puedo ayuda paso pasos forma primer segunda primero caso sigue cada siguientes siguiente ejemplo traza indica calcula usa debo usar metodo datos estructura estructuras aqui clase clases dado dada datos asi son mas pero vale entre duda sale ver solo tiempo tener antes codigo lineas dos varias siguiente resolver principal hacer completar figura'.split())


def tokens(text):
    text = unicodedata.normalize('NFKD', text.lower()).encode('ascii','ignore').decode()
    words = {w for w in re.findall('[a-z][a-z0-9]+',text) if w not in STOP and (len(w)>2 or w in ('oh','if'))}
    for topic, aliases in ALIASES.items():
        if words.intersection(aliases.split()):
            words.add(topic)
    return words


def authorized():
    """Solo el perfil principal local o el proceso del enlace personal verificado."""
    if os.environ.get('EDA_PRIVATE_MATERIALS') == '1':
        return True
    if not os.environ.get('LOCALAPPDATA') or os.environ.get('EDA_LINKED') != '1':
        return False
    private = Path(os.environ['LOCALAPPDATA'])/'EDaIndependiente'/'tutor-web'
    return (Path(os.environ.get('EDA_DATA','')).resolve()==private.resolve() and
            Path(os.environ.get('CODEX_HOME','')).resolve()==(private/'codex').resolve() and
            (private/'enlace.json').is_file())


def available(root):
    # No se recorren los perfiles, el laboratorio, documentos de cuentas ni archivos de configuración.
    allowed = ['0[1-6]*/**/*.pdf','06 - */**/*.java','DS_ADTs_Implementation*.pdf',
               'EDA - Cuaderno visual*.pdf','Tutoría EDa/Fuentes/Clase-*.pdf',
               'Tutoría EDa/Clases v3/Dia */*.srt','Tutoría EDa/Clases v3/Dia */indice-capturas.md',
               'Tutoría EDa/Clases v3/Dia */capturas/c_*.jpg']
    for pattern in allowed:
        for path in sorted(root.glob(pattern)):
            if (path.is_file() and path.resolve().is_relative_to(root) and
                not any(p.is_symlink() or getattr(p,'is_junction',lambda:False)() for p in (path,*path.parents))
                and 0<path.stat().st_size<=50000000):
                yield path


def stamp(t):
    hour,minute,second=map(int,t.split(':'))
    return (hour*60+minute)*60+second


def lecture(folder,files):
    day=folder.name.split()[-1]
    pics=[]
    for line in (folder/'indice-capturas.md').read_text(encoding='utf-8-sig').splitlines():
        match=re.match(r'\| \[c_\d+.jpg\]\((capturas/c_\d+\.jpg)\) \| (\d\d:\d\d:\d\d) \| (.+?) \|',line)
        if not match:
            continue
        name,clock,subject=match.groups()
        photo=folder/name
        if photo not in files:
            continue
        pics.append((stamp(clock),subject))
        yield ['captura',f'Clase {day} · {photo.stem} (≈ {clock})',subject,files[photo],0]
    for path in sorted(folder.glob('*.srt')):
        if path not in files:
            continue
        group=[]
        for block in re.split(r'\n\s*\n',path.read_text(encoding='utf-8-sig',errors='replace')):
            match=re.search(r'(\d\d:\d\d:\d\d)[,.]\d+ --> [^\n]+\n(.+)',block,re.S)
            if not match:
                continue
            clock,phrase=match.groups()
            sec=stamp(clock)
            if group and (sec-group[0][0]>=110 or sec-group[-1][0]>45 or sum(len(x[2]) for x in group)>800):
                yield fragment(day,group,pics)
                group=[]
            group.append((sec,clock,' '.join(phrase.split())))
        if group:
            yield fragment(day,group,pics)


def fragment(day,group,pics):
    t=(group[0][0]+group[-1][0])//2
    when,subject=min(pics,key=lambda x:abs(x[0]-t),default=(-999,''))
    text=' '.join(x[2] for x in group)
    if abs(when-t)<=100:
        text=subject+' — '+text
    return ['clase',f'Clase {day} · {group[0][1]}',text,'',0]


def pdf_rows(path,relative):
    import fitz
    title=path.stem
    category='guia'
    if title.startswith('DS_ADTs'):
        category,title='plantilla','Plantilla Java ESI'
    elif title.startswith('EDA - Cuaderno'):
        category,title='ejemplo','Cuaderno de ejercicios resueltos'
    elif title.startswith('Clase-'):
        category='solucion' if 'solucion' in title else 'enunciado'
    elif title.startswith('Ficha'):
        category='ficha'
    with fitz.open(path) as doc:
        for page in doc:
            n=page.number+1
            text=page.get_text().strip()
            if category=='plantilla':
                text=re.sub(r'^.*?Ciudad Real.*?\n','',text,count=1)
            label=f'{title} · pág. {n}'
            if category=='plantilla' and n in (14,15,16,18,19,20,22,23,24):
                topics={14:'grafo Graph getVertices getEdges getVertex',15:'grafo Graph incidentEdges opposite insertEdge',
                    16:'grafo Vertex Edge getDecorator setDecorator getData',18:'arbol general GenTreeInterface getChildren addChild',
                    19:'arbol general GenTreeInterface getRoot getParent',20:'arbol general NodeGenTree getElement',
                    22:'arbol binario BinTreeInterface getLeft addRight addLeft',23:'arbol binario BinTreeInterface getRoot getRight getParent',
                    24:'arbol binario NodeBinTree getElement getLeft getRight'}
                yield ['visual',label,'Java '+topics[n],relative,n]
            elif text:
                if category=='plantilla' and n==1:
                    continue
                if category=='ejemplo' and n<3:
                    continue
                text=re.sub(r'[ \t]+',' ',text)
                yield [category,label,text[:5200],'',0]
            else:
                hints={
                    'Listas':['lista posicion insertar eliminar indice','lista iterador conjuntos'],
                    'Grafos':['grafo conceptos aristas vertices','grafo recorrido dfs bfs','grafo caminos distancia'],
                    'Árboles':['arbol binario recorridos altura','arbol bst avl rotaciones','arbol binario recursion expresiones'],
                    'Plantillas':['grafo dfs bfs','grafo dfs','grafo dfs','grafo bfs','grafo bfs camino','grafo dfs bfs']}
                labels=next((v for key,v in hints.items() if key in title),[])
                yield ['visual',label,labels[n-1] if n<=len(labels) else title,relative,n]


def build(root,files):
    rows=[]
    for path,relative in files.items():
        try:
            if path.name=='indice-capturas.md':
                rows.extend(lecture(path.parent,files))
            elif path.suffix=='.pdf':
                rows.extend(pdf_rows(path,relative))
            elif path.suffix=='.java':
                rows.append(['ejemplo',path.name,path.read_text(encoding='utf-8',errors='replace')[:5000],'',0])
        except (ValueError,RuntimeError,ImportError,OSError):
            continue
    return rows


def catalogue(root,data):
    files={p:p.relative_to(root).as_posix() for p in available(root)}
    signature=[VERSION,[[rel,p.stat().st_size,p.stat().st_mtime_ns] for p,rel in files.items()]]
    cache=data/'referencias-eda.json'
    try:
        index=json.loads(cache.read_text(encoding='utf8'))
        if index.get('signature')==signature:
            return index['rows'],files
    except (OSError,ValueError,KeyError,AttributeError):
        pass
    rows=build(root,files)
    try:
        with tempfile.NamedTemporaryFile('w',encoding='utf8',dir=data,delete=False) as out:
            json.dump(dict(signature=signature,rows=rows),out,ensure_ascii=False)
        os.replace(out.name,cache)
    except OSError:
        pass
    return rows,files


def ranked(rows,task,prompt):
    question=prompt.rpartition('Pregunta de este turno: ')[2] if 'Pregunta de este turno: ' in prompt else ''
    doubt=prompt.rpartition('Mi duda: ')[2].split('\n',1)[0] if 'Mi duda: ' in prompt else ''
    focus=tokens(question+' '+doubt)
    title=tokens(task[4])
    hints=tokens(task[5])
    subject=tokens(TOPICS[task[3]]) if 0<=task[3]<len(TOPICS) else set()
    if task[3]==0 and title&{'pila','lista','cola'}:
        subject=title&{'pila','lista','cola'}
    # En el simulacro una misma tarea reúne problemas de temas diferentes.
    if task[3]==7 and task[0]==2:
        topics=['priorityqueue prioridad compareto cola','ram bucle busqueda complejidad',
                'pila cola','grafo dfs bfs articulacion','arbol bst avl','arbol binario recursion niveles']
        decks={'Simulacro completo':topics,'Corrige las cuestiones':topics[:3],
               'Corrige los dos métodos':topics[3:],'Rehaz el problema de grafos':topics[3:4],
               'Rehaz la clasificación del árbol':topics[5:]}
        deck=decks.get(task[4],[])
        visible=re.search(r'La cara visible es la (\d+)',prompt)
        face=int(visible[1])-1 if visible else 0
        if deck:
            subject.update(tokens(deck[face if 0<=face<len(deck) else 0]))
            title=subject.copy()
            hints=set()
    if 'prioridad' in subject|title|focus:
        subject.add('cola')
    families={'cola','pila','lista','arbol','grafo','ram','conjunto'}
    relevant=(focus|title|subject)&families
    if not relevant:
        relevant=hints&families
    query=focus|title|hints|subject
    context=[]
    frequency=Counter()
    for row in rows:
        kind,label,text,_,_=row
        keys=tokens(text+(' '+label if kind in ('guia','ficha','solucion') else ''))
        if kind=='plantilla':
            n=int(label.rsplit(' ',1)[1])
            keys.add('pila' if n<=3 else 'cola' if n<=7 else 'lista' if n<=10 or n==25 else 'conjunto' if n<=12 else 'grafo' if n==13 else 'arbol')
        if 'prioridad' in keys:
            keys.add('cola')
        context.append(keys)
        frequency.update(keys)
    weights={w:(6 if w in focus else 0)+(4 if w in title else 0)+(2 if w in subject else 0)+(1 if w in hints else 0) for w in query}
    weights={w:v*min(4,math.log(1+len(rows)/(frequency[w]+1))) for w,v in weights.items()}
    ranked_rows=[]
    for row,words in zip(rows,context):
        kind,label,text,_,_=row
        overlap=query&words
        if not overlap or not overlap&(focus|subject|title):
            continue
        score=sum(weights[w] for w in overlap)/(1+len(words)/360)
        if relevant and not relevant&words:
            score*=.32
        if kind in ('captura','visual','plantilla') and relevant and not relevant&words:
            continue
        if kind in ('guia','ficha') and relevant:
            head=tokens(label)
            if 'complejidad' in head:
                head.add('ram')
            if not head&relevant:
                continue
            score*=1.35
        if kind=='clase':
            if len(text)<110:
                score*=.4
            if ' — ' in text:
                score+=sum(weights[w] for w in tokens(text.split(' — ',1)[1])&query)*.45
        if kind=='visual' and label.startswith('Plantilla'):
            if not (query&{'java','plantilla','interfaz','interfaces','getroot','getleft','getright','incidentedges','getvertices','getdecorator'}):
                continue
            if not overlap&{'arbol','grafo'}:
                continue
            if 'general' in words and 'general' not in query:
                continue
            score+=10
        if kind=='solucion' and focus&tokens(label)&{'incendio','pasadizos'}:
            score+=100
        ranked_rows.append((score,row))
    return sorted(ranked_rows,key=lambda pair:pair[0],reverse=True)


def choose(rows,task,prompt):
    ranked_rows=ranked(rows,task,prompt)
    voice='Conversación de voz mientras dibujo' in prompt
    selected=[]
    def best(kinds,minimum=4):
        for score,row in ranked_rows:
            if row[0] in kinds and score>=minimum and row not in selected:
                selected.append(row)
                return
    best(['clase'])
    best(['ficha','guia'])
    best(['plantilla'],7)
    best(['clase'],8)
    if not voice:
        best(['ejemplo','solucion','enunciado'],10)
        best(['guia','ficha','solucion'],9)
        # La captura debe pertenecer a la misma clase y al tramo de la explicación.
        first=next((r for r in selected if r[0]=='clase'),None)
        if first:
            day,clock=first[1].split(' · ')
            candidates=[]
            for score,row in ranked_rows:
                if row[0]=='captura' and row[1].startswith(day+' · '):
                    dt=abs(stamp(row[1][-9:-1])-stamp(clock)-45)
                    if dt<=240 and score>=4:
                        candidates.append((score/(1+dt/90),row))
            if candidates:
                selected.append(max(candidates,key=lambda x:x[0])[1])
        best(['visual'],10)
    return selected


def materialize(row,files,dest):
    kind,label,text,relative,n=row
    source=next((path for path,name in files.items() if relative==name),None)
    if not source or not source.is_file():
        return None
    if kind=='captura' and source.suffix=='.jpg':
        return source
    if kind=='visual' and source.suffix=='.pdf':
        import fitz
        with fitz.open(source) as doc:
            page=doc[n-1]
            scale=min(3,1800/max(page.rect.width,page.rect.height))
            page.get_pixmap(matrix=fitz.Matrix(scale,scale),alpha=False).save(dest)
        return dest
    return None


def retrieve(task,prompt,directory):
    if not authorized() or ROOT.name!='EDA Wuolah':
        return '',[],[]
    rows,files=catalogue(ROOT,Path(os.environ['EDA_DATA']))
    texts,images,labels=[],[],[]
    for row in choose(rows,task,prompt):
        kind,label,text,relative,_=row
        if relative:
            try:
                image=materialize(row,files,directory/f'referencia-{len(images)+1}.png')
            except (OSError,ValueError,RuntimeError,ImportError):
                continue
            if not image:
                continue
            images.append(image)
            text='Imagen de apoyo '+str(len(images))+'. '+text
        else:
            text=text[:2400]
        texts.append('['+label+']\n'+text)
        labels.append(label)
    return '\n\n'.join(texts),images,labels
