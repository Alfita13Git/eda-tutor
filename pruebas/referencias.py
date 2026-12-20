"""Material real, perfil temporal y transporte simulado. No consume cuota del tutor."""
import base64
import json
import os
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch
from types import SimpleNamespace

base=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(base))
import apuntes as sources

tasks=json.loads((base/'dist/data.js').read_text(encoding='utf8').split('const tasks=')[1].split('const colors=')[0])

with tempfile.TemporaryDirectory() as td, patch.dict(os.environ,{'EDA_DATA':td,'EDA_LINKED':'1','EDA_PRIVATE_MATERIALS':'0'}):
    import tutor
    directory=Path(td)
    with patch.object(sources,'catalogue',side_effect=AssertionError('Acceso a otra cuenta')):
        assert sources.retrieve(tasks[5],'',directory)==('',[],[])
    with patch.dict(os.environ,{'LOCALAPPDATA':td}):
        profile=directory/'EDaIndependiente'/'tutor-web'
        profile.mkdir(parents=True)
        (profile/'enlace.json').write_text('{}')
        with patch.dict(os.environ,{'EDA_DATA':str(profile),'CODEX_HOME':str(profile/'codex')}):
            assert sources.authorized()
        assert not sources.authorized()
    os.environ['EDA_PRIVATE_MATERIALS']='1'
    rows,files=sources.catalogue(sources.ROOT,directory)
    assert rows and not any('node_modules' in f or 'cuenta-tutor' in f for f in files.values())
    assert {r[1].split(' · ')[0] for r in rows if r[0]=='clase'}=={'Clase 1','Clase 2','Clase 3','Clase 4'}
    assert any(r[0]=='visual' for r in rows) and any(r[0]=='solucion' for r in rows)
    with patch.object(sources,'build',side_effect=AssertionError('No debe reconstruirse sin cambios')):
        assert sources.catalogue(sources.ROOT,directory)[0]==rows
    for i,query,day,source in [(1,'¿Cómo cuento el coste RAM?',2,'complejidad'),(5,'¿Qué hace compareTo y peek?',3,'Colas'),
                               (11,'¿Qué hace incidentEdges en BFS?',4,'Plantilla Java ESI · pág. 15'),
                               (118,'¿Cómo se recorre el árbol de kárate?',1,'Árboles')]:
        text,images,labels=sources.retrieve(tasks[i],'Pregunta de este turno: '+query,directory)
        assert any(label.startswith(f'Clase {day} · 0') for label in labels),labels
        assert source in text and len(images)<=2 and all(path.exists() for path in images),labels
        assert str(base.parent.parent) not in text
    text,images,labels=sources.retrieve(tasks[5],'Conversación de voz mientras dibujo',directory)
    assert not images and len(labels)<=4 and 'Clase 3' in text
    assert not sources.choose(rows,tasks[5],'')[0][1].startswith('Clase 1')
    sample='data:image/png;base64,'+base64.b64encode((base/'pruebas/hoja.png').read_bytes()).decode()
    def fake(cmd,**options):
        pics=[Path(cmd[n+1]) for n,x in enumerate(cmd) if x=='-i']
        assert [x.name for x in pics[:2]]==['cara-1.png','cara-2.png']
        assert 2<len(pics)<=4 and all(x.is_file() for x in pics)
        assert 'Clase 4' in options['input'] and 'Plantilla Java ESI' in options['input']
        return SimpleNamespace(returncode=0,stdout='Paso correcto. [AVANZAR]')
    with patch.object(tutor,'authenv',return_value=({},['codex'])),patch.object(tutor.subprocess,'run',side_effect=fake):
        reply=tutor.respond(dict(id=11,image=[sample,sample],query='Pregunta de este turno: ¿Cómo uso BFS e incidentEdges?'))
        assert reply.startswith('Material de apoyo EDa · ') and reply.endswith('Paso correcto. [AVANZAR]')
    # Modificar una fuente debe invalidar el índice sin solicitar acceso a carpetas distintas.
    fixture=directory/'curso'
    lesson=fixture/'Tutoría EDa'/'Clases v3'/'Dia 1'
    lesson.mkdir(parents=True)
    (lesson/'indice-capturas.md').write_text('# Ejemplo')
    sub=lesson/'Dia 1.srt'
    sub.write_text('1\n00:00:01,000 --> 00:00:04,000\nPrimero')
    assert sources.catalogue(fixture,directory)[0][0][2]=='Primero'
    sub.write_text('1\n00:00:01,000 --> 00:00:04,000\nModificado')
    assert sources.catalogue(fixture,directory)[0][0][2]=='Modificado'
    print('OK ·',len(files),'archivos,',len(rows),'referencias, cuatro clases, selección por tema, orden de imágenes, voz, privacidad y actualización.')
