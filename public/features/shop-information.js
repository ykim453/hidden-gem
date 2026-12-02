import {h,useState,Button,Field} from '../shared/ui.js';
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
      info.facilities?.length>0&&h('div',null,h('dt',null,'편의시설'),h('dd',null,info.facilities.join(' · ')))),
    shop.sourceUrl && h('p',{className:'business-source'},
      h('a',{href:shop.sourceUrl,target:'_blank',rel:'noopener noreferrer'},'네이버 지도에서 최신 정보 확인'),
      h('small',null,'공개 정보 확인일 '+shop.sourceCheckedOn+' · 영업시간과 가격은 변경될 수 있어요.')));
}

function ShopMenu({shop,limit}) {
  const menu=shop.business?.menu || [];
  const items=limit ? menu.slice(0,limit) : menu;
  if(!items.length&&shop.visitGuide)return h('section',{className:'business-menu'},h('h3',null,'이용 안내'),
    h('p',null,shop.visitGuide.service),shop.category==='옷수선'&&h('p',null,'수선할 부위와 희망 수령일을 알려 주고 작업 비용을 문의하세요.'),
    shop.category==='책방'&&h('a',{href:shop.sourceUrl,target:'_blank',rel:'noopener noreferrer'},'네이버 지도에서 책방 방문 기록 보기'));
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
      post.id<0 && h('span',{className:'place-note'},' · 시연용 추천'),
      h('h4',null,post.headline),h('p',null,post.reason)))
      : h('p',null,'아직 등록된 추천글이 없어요.'));
}

function ShopInformationEditor({shop,session,onWrite,refreshShops,busy}) {
  const [open,setOpen]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  if(session.shop?.id!==shop.id)return null;
  const info=shop.business || {};
  function save(event) {
    event.preventDefault();
    const values=Object.fromEntries(new FormData(event.currentTarget));
    const lines=String(values.menu || '').split('\n').map(line=>line.trim()).filter(Boolean);
    const menu=[];
    for(const line of lines) {
      const [name,rawPrice,...extra]=line.split('|').map(part=>part.trim());
      if(!name || !rawPrice || !/^\d+$/.test(rawPrice) || extra.length) {
        setError('메뉴는 한 줄에 이름 | 가격 형식으로 입력해 주세요. 가격은 숫자만 적어 주세요.');
        return;
      }
      menu.push({name,price:Number(rawPrice)});
    }
    setError('');setMessage('');
    onWrite(async()=>{
      await api('/shops/information',{...values,shopId:shop.id,
        facilities:values.facilities.split(',').map(value=>value.trim()).filter(Boolean),menu});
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
      h(Field,{label:'찾아가는 길'},h('textarea',{name:'directions',maxLength:600,rows:3,defaultValue:info.directions || ''})),
      h(Field,{label:'영업시간·휴무일'},h('textarea',{name:'hours',maxLength:500,rows:3,defaultValue:info.hours || ''})),
      h(Field,{label:'전화번호'},h('input',{name:'phone',type:'tel',maxLength:30,defaultValue:info.phone || ''})),
      h(Field,{label:'편의시설 (쉼표로 구분)'},h('input',{name:'facilities',maxLength:370,defaultValue:info.facilities?.join(', ') || ''})),
      h(Field,{label:'메뉴·가격 (한 줄에 이름 | 가격)'},h('textarea',{name:'menu',rows:6,maxLength:3500,
        placeholder:'아메리카노 | 4500',defaultValue:info.menu?.map(item=>item.name+' | '+item.price).join('\n') || ''})),
      error&&h('p',{role:'alert'},error),
      h(Button,{type:'submit',disabled:busy},'가게 정보 저장')));
}

export {ShopBusinessInfo,ShopMenu,ShopReviews,ShopInformationEditor};
