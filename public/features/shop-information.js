import {h,useEffect,useState,Button,Field} from '../shared/ui.js';
import {api} from '../shared/api.js';

function ShopBusinessInfo({shop}) {
  const info = shop.business || {};
  const [copied,setCopied] = useState(false);
  async function copyPhone() {
    try {await navigator.clipboard.writeText(info.phone); setCopied(true);}
    catch {setCopied(false);}
  }
  return h('section',{className:'business-info'},
    info.sample && h('p',{className:'business-sample'},'시연용 운영정보 · 메뉴와 가격은 예시입니다.'),
    h('dl',null,
      h('div',null,h('dt',null,'주소'),h('dd',null,shop.address || shop.district || '미등록')),
      info.directions&&h('div',null,h('dt',null,'찾아가는 길'),h('dd',null,info.directions)),
      h('div',null,h('dt',null,'영업시간'),h('dd',null,info.hours || '공개된 영업시간이 없어요. 방문 날짜의 운영 여부를 먼저 확인해 주세요.')),
      info.phone&&h('div',null,h('dt',null,'전화번호'),h('dd',null,h('a',{href:'tel:'+info.phone.replace(/[^0-9+]/g,'')},info.phone),
          h('button',{type:'button',className:'phone-copy',onClick:copyPhone},copied?'복사됨':'복사'))),
      info.facilities?.length>0&&h('div',null,h('dt',null,'편의시설'),h('dd',null,info.facilities.join(' · ')))));
}

function ShopMenu({shop,limit}) {
  const menu=shop.business?.menu || [];
  const items=limit ? menu.slice(0,limit) : menu;
  if(!items.length&&shop.visitGuide)return h('section',{className:'business-menu'},h('h3',null,'이용 안내'),
    h('p',null,shop.visitGuide.service),shop.category==='옷수선'&&h('p',null,'수선할 부위와 희망 수령일을 알려 주고 작업 비용을 문의하세요.'));
  return h('section',{className:'business-menu'},h('h3',null,'메뉴·상품',h('span',null,' '+menu.length)),
    shop.business?.sample && h('p',{className:'place-note'},'시연용 메뉴·가격'),
    items.length ? h('ul',null,items.map((item,index)=>h('li',{key:index},
      h('span',null,item.name),h('strong',null,item.price.toLocaleString('ko-KR')+'원'))))
      : h('p',null,'메뉴와 가격이 아직 등록되지 않았어요.'));
}

function ShopReviews({posts}) {
  posts=posts.filter(post=>!post.catalog_post);
  return h('section',{className:'business-reviews'},h('h3',null,'이웃의 추천 ',posts.length),
    posts.length ? posts.map(post=>h('article',{key:post.id},h('strong',null,post.nickname),
      h('h4',null,post.headline),h('p',null,post.reason)))
      : h('p',null,'아직 등록된 추천글이 없어요.'));
}

function ShopInformationEditor({shop,session,onWrite,refreshShops,busy}) {
  const [open,setOpen]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [menuRows,setMenuRows]=useState(()=> (shop.business?.menu || []).map(item=>({name:item.name,price:String(item.price)})));
  useEffect(()=>{
    setMenuRows((shop.business?.menu || []).map(item=>({name:item.name,price:String(item.price)})));
  },[shop.id,open]);
  if(session.shop?.id!==shop.id)return null;
  const info=shop.business || {};
  function updateRow(index,field,value) {
    setMenuRows(rows=>rows.map((row,i)=>i===index?{...row,[field]:value}:row));
  }
  function addRow() {
    if (menuRows.length >= 40) return;
    setMenuRows(rows=>[...rows,{name:'',price:''}]);
  }
  function removeRow(index) {
    setMenuRows(rows=>rows.filter((_,i)=>i!==index));
  }
  function save(event) {
    event.preventDefault();
    const values=Object.fromEntries(new FormData(event.currentTarget));
    const menu=[];
    for(const row of menuRows) {
      const name=row.name.trim(), rawPrice=String(row.price ?? '').trim();
      if(!name && !rawPrice) continue;
      if(!name || !rawPrice || !/^\d+$/.test(rawPrice)) {
        setError('메뉴마다 이름과 0원 이상의 숫자 가격을 함께 입력해 주세요.');
        return;
      }
      menu.push({name,price:Number(rawPrice)});
    }
    setError('');setMessage('');
    onWrite(async()=>{
      await api('/shops/information',{
        address:values.address || '', directions:values.directions || '',
        hours:values.hours || '', phone:values.phone || '',
        shopId:shop.id,
        facilities:String(values.facilities || '').split(',').map(value=>value.trim()).filter(Boolean),
        menu
      });
      await refreshShops();
      setOpen(false);setMessage('가게 정보를 저장했어요.');
    });
  }
  return h('section',{className:'business-editor'},
    h(Button,{variant:'secondary',onClick:()=>setOpen(!open)},open?'정보 수정 닫기':'가게 정보 수정'),
    message&&h('p',{role:'status'},message),
    open&&h('form',{className:'gem-form',onSubmit:save},
      h('h3',null,'가게 정보 수정'),
      h(Field,{label:'주소'},h('input',{name:'address',maxLength:160,defaultValue:shop.address || ''})),
      shop.visitGuide && h('p',{className:'muted editor-hint'},'참고: 기본 등록 주소를 다르게 저장하면 기존 네이버 거리뷰 사진 표시가 해제됩니다.'),
      h(Field,{label:'찾아가는 길'},h('textarea',{name:'directions',maxLength:600,rows:3,defaultValue:info.directions || ''})),
      h(Field,{label:'영업시간·휴무일'},h('textarea',{name:'hours',maxLength:500,rows:3,defaultValue:info.hours || ''})),
      h(Field,{label:'전화번호'},h('input',{name:'phone',type:'tel',maxLength:30,defaultValue:info.phone || ''})),
      h(Field,{label:'편의시설 (쉼표로 구분)'},h('input',{name:'facilities',maxLength:370,defaultValue:info.facilities?.join(', ') || ''})),
      h('fieldset',{className:'menu-rows-editor'},
        h('legend',null,'메뉴·가격 (최대 40개)'),
        menuRows.length===0 && h('p',{className:'muted editor-hint'},'등록된 메뉴가 없어요. 아래 버튼으로 메뉴를 추가할 수 있어요.'),
        menuRows.map((row,index)=>h('div',{key:index,className:'menu-row-item'},
          h('input',{type:'text',value:row.name,maxLength:60,placeholder:'메뉴 이름 (예: 아메리카노)','aria-label':'메뉴 이름 '+(index+1),
            onChange:e=>updateRow(index,'name',e.target.value)}),
          h('input',{type:'number',min:0,max:100000000,step:1,inputMode:'numeric',value:row.price,placeholder:'가격 (원)','aria-label':'메뉴 가격 '+(index+1),
            onChange:e=>updateRow(index,'price',e.target.value)}),
          h(Button,{type:'button',variant:'text',onClick:()=>removeRow(index)},'삭제'))),
        menuRows.length<40 && h(Button,{type:'button',variant:'secondary',onClick:addRow},'+ 메뉴 추가')),
      error&&h('p',{role:'alert'},error),
      h(Button,{type:'submit',disabled:busy},'가게 정보 저장')));
}

export {ShopBusinessInfo,ShopMenu,ShopReviews,ShopInformationEditor};
