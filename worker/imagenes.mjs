// El límite es por consulta, no por imagen. Seis caras y, opcionalmente, un intento importado.
export function validTutorImages(image){
 const bundle=Array.isArray(image),items=bundle?image:[image]
 if(bundle&&(items.length<2||items.length>7))return false
 let remaining=1200000
 return items.every(s=>typeof s==='string'&&(remaining-=s.length)>=0&&
  (/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(s)||
   (bundle&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(s))))
}
