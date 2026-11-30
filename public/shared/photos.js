import { h, Field } from "./ui.js";

async function readPhoto(file){
  if(!file?.size) return '';
  const url=URL.createObjectURL(file);
  try {
    const pic=new Image(); pic.src=url; await pic.decode();
    const factor=Math.min(1,720/Math.max(pic.width,pic.height));
    const canvas=document.createElement('canvas'); canvas.width=Math.max(1,Math.round(pic.width*factor)); canvas.height=Math.max(1,Math.round(pic.height*factor));
    canvas.getContext('2d').drawImage(pic,0,0,canvas.width,canvas.height);
    for(const quality of [.76,.55,.35,.2]){
      const photo=canvas.toDataURL('image/jpeg',quality);
      if(photo.length<=120000)return photo;
    }
    throw Error('작은 사진으로 다시 선택해 주세요.');
  } finally { URL.revokeObjectURL(url); }
}
function PhotoField({required=false}){
  return h(Field,{label:required?'현장 사진 (필수)':'추천 사진 (선택)'},h('input',{name:'file',type:'file',accept:'image/*',required}));
}

export { readPhoto, PhotoField };
