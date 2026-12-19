import fitz, json,hashlib,tempfile
from pathlib import Path
from PIL import Image,ImageDraw
D=Path('dist');A=D/'material'; E=Path('../../08 - Exámenes')
extra={'Prio23':'2023 Ordinaria ES - Cuestiones A','BST22':'2022 Ordinaria ES - Árboles','Desc22':'2022 Extraordinaria ES - Árboles','AVL21':'2021 Extraordinaria ES - Árboles','Pin23':'2023 Extraordinaria ES - Grafos','Red24':'2024 Ordinaria ES - Grafos'}
rows=json.loads(Path('banco.json').read_text(encoding='utf8'))
orig=(D/'originales.js').read_text(encoding='utf8')
sources=json.loads(orig.split('const originals=')[1].split('const sheets=')[0].strip().rstrip(';'))
sheets=json.loads(orig.split('const sheets=')[1].strip().rstrip(';'))[:26]+[[] for _ in range(6)]
sources={k:v for k,v in sources.items() if not k.startswith('x')}
data=(D/'data.js').read_text(encoding='utf8')
tasks=json.loads(data.split('const tasks=')[1].split('const colors=')[0])[:26]+[None]*6
out=Image.new('RGB',(1260,6*304),'#afbabb');draw=ImageDraw.Draw(out)
i=0
for key,code,pg,part,start,end,topic,mins,title,tip,tags,*remaining in rows:
 file=next(E.rglob(extra[code]+'*')) if code in extra else A/(code+'.pdf')
 doc=fitz.open(file);when=('Extraordinaria · junio ' if code in ['Ext19','Desc22','AVL21','Pin23'] else 'Ordinaria · enero ')+'20'+code[-2:]
 ids=[]
 for n,(p,y,z) in enumerate([[pg,start,end]]+remaining):
  k=key+str(n+1) if remaining else key;ids.append(k)
  page=doc[p-1];rect=fitz.Rect(17,y,page.rect.width-17,z)
  pix=page.get_pixmap(matrix=fitz.Matrix(2.4,2.4),clip=rect,alpha=False)
  path=A/(k+'.png');pix.save(path)
  sources[k]=dict(file=file.name,exam=when,page=p,part=part+(' · '+str(n+1)+'/2' if remaining else ''),w=pix.width,h=pix.height,img=path.name,onlyCrop=code in extra)
  im=Image.open(path);im.thumbnail((308,279));x=i%4*315;y=i//4*304;draw.text((x+3,y+1),k,fill='black');out.paste(im,(x,y+18));i+=1
 sheets.append(ids);tasks.append([-1,'Práctica',mins,topic,title,tip,when+' · '+part,tags.split(',')])
out.save(Path(tempfile.gettempdir())/'eda-banco.png')
j=lambda item:json.dumps(item,ensure_ascii=False)
(D/'originales.js').write_text('const originals='+j(sources)+';\nconst sheets='+j(sheets)+';\n',encoding='utf8')
(D/'data.js').write_text(data.split('const tasks=')[0]+'const tasks=[\n'+',\n'.join(j(t) for t in tasks)+']\nconst colors='+data.split('const colors=')[1],encoding='utf8')
print(len(rows),i,len(sources))
hashes={v['img']:hashlib.sha256((A/v['img']).read_bytes()).hexdigest() for k,v in sources.items() if k.startswith('x')}
Path('cloud/banco-hashes.json').write_text(json.dumps(hashes,indent=2,sort_keys=True)+'\n',encoding='utf8')
import runpy
runpy.run_path('ampliar-banco.py')
