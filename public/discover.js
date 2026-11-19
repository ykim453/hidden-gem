const accessFields = [
  ['wheelchair','휠체어 진입',['혼자 진입 가능','도움이 필요함','진입 어려움','모름']],
  ['threshold','입구 문턱',['문턱 없음','경사로 있음','문턱 또는 계단 있음','모름']],
  ['stroller','유아차',['유아차 진입 가능','접어서 진입','진입 어려움','모름']],
  ['order','주문 방식',['직원 주문 가능','키오스크만 있음','모름']]
];
const talkCategories=['질문','소식','동행'];
function Community({shops,onWrite,busy,onError}){
  const [list,setList]=useState([]),[district,setDistrict]=useState(''),[topic,setTopic]=useState(''),[compose,setCompose]=useState(false);
  const [open,setOpen]=useState(null);
  const reload=async()=>setList(await api('/gems/community'));
  useEffect(()=>{reload().catch(e=>onError(e.message));},[]);
  const districts=[...new Set(shops.map(s=>s.district).concat(list.map(t=>t.district)))];
  const visible=list.filter(t=>(!district||t.district===district)&&(!topic||t.category===topic));
  return h('section',{className:'gem-profile'},h('p',{className:'eyebrow'},'동네 커뮤니티'),h('h1',null,'동네톡'),
    h('div',{className:'gem-actions'},h(Field,{label:'동네'},h('select',{value:district,onChange:e=>setDistrict(e.target.value)},h('option',{value:''},'전체 동네'),options(districts))),
      h(Field,{label:'분류'},h('select',{value:topic,onChange:e=>setTopic(e.target.value)},h('option',{value:''},'전체 분류'),options(talkCategories))),
      h(Button,{onClick:()=>onWrite(async()=>setCompose(true))},'글쓰기')),
    compose&&h('form',{className:'gem-form',onSubmit:e=>{e.preventDefault();const body=Object.fromEntries(new FormData(e.currentTarget));onWrite(async()=>{
      await api('/gems/community',body);setDistrict(body.district);setTopic(body.category);await reload();setCompose(false);
    });}},h(Field,{label:'글을 올릴 동네'},h('select',{name:'district',defaultValue:district||districts[0]},options(districts))),
      h(Field,{label:'글 분류'},h('select',{name:'category',defaultValue:topic||'질문'},options(talkCategories))),
      inputField('제목','title',70),inputField('내용','body',600,'',true),
      h('div',{className:'gem-actions'},h(Button,{type:'submit',disabled:busy},'게시하기'),h(Button,{variant:'secondary',onClick:()=>setCompose(false)},'닫기'))),
    visible.map(t=>h('article',{className:'gem-note',key:t.id},
      h('small',null,t.district+' · '+t.category+' · '+t.nickname),h('h2',null,t.title),h('p',null,t.body),
      h(Button,{variant:'text',onClick:()=>setOpen(open===t.id?null:t.id)},'댓글 '+t.replies+'개'),
      open===t.id&&h(TalkReplies,{key:t.id,t,onWrite,onError,busy,reload}))),
    !visible.length&&h('p',{className:'empty'},'이 동네의 첫 글을 남겨 보세요. 가게에 대한 질문, 골목 소식, 함께 갈 이웃을 올릴 수 있어요.'));
}
function TalkReplies({t,onWrite,onError,busy,reload}){
  const [items,setItems]=useState([]),[message,setMessage]=useState('');
  const url='/gems/community/'+t.id;
  useEffect(()=>{api(url).then(setItems).catch(e=>onError(e.message));},[url]);
  return h('div',null,items.map(v=>h('p',{key:v.id},h('strong',null,v.nickname+' · '),v.body)),
    h('form',{onSubmit:e=>{e.preventDefault();onWrite(async()=>{await api(url,{body:message});setMessage('');setItems(await api(url));await reload();});}},
      h(Field,{label:'댓글'},h('input',{value:message,onChange:e=>setMessage(e.target.value),maxLength:300,required:true})),h(Button,{type:'submit',disabled:busy},'댓글 등록')));
}
function options(list){return list.map(v=>h('option',{key:v,value:v},v));}
function inputField(label,name,max,initial='',long=false){
  return h(Field,{label},h(long?'textarea':'input',{name,defaultValue:initial,maxLength:max,required:true}));
}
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
function RecommendationForm({shops,shop,post,onWrite,refreshGems,refreshShops,close,busy}){
  const [choice,setChoice]=useState(String(shop?.id||shops[0]?.id||'new'));
  async function save(e){
    e.preventDefault(); const data=new FormData(e.currentTarget);
    onWrite(async()=>{
      const body=Object.fromEntries(data);delete body.file;
      body.shopId=Number(choice);body.id=post?.id;body.photo=await readPhoto(data.get('file'))||post?.photo||'';
      await api('/gems/post',body);await Promise.all([refreshShops(),refreshGems()]);close();
    });
  }
  return h('form',{className:'gem-form',onSubmit:save},h('h2',null,post?'내 추천 수정':'가게 추천하기'),
    !post && h(Field,{label:'추천할 가게'},h('select',{value:choice,onChange:e=>setChoice(e.target.value)},
      shops.map(s=>h('option',{key:s.id,value:s.id},s.district+' · '+s.name)),h('option',{value:'new'},'새 가게 등록'))),
    !post && choice==='new' && h(React.Fragment,null,inputField('가게 이름','name',60),inputField('동네','district',32),inputField('주소','address',90),h(Field,{label:'업종'},h('select',{name:'category'},options(categories)))),
    inputField('한 줄 추천','headline',65,post?.headline),inputField('왜 숨은 보석인가요?','reason',500,post?.reason,true),
    h(PhotoField),h('div',{className:'gem-actions'},h(Button,{type:'submit',disabled:busy},'추천 저장'),h(Button,{variant:'secondary',onClick:close},'닫기')));
}
function ReactionButtons({p,onWrite,refreshGems,busy}){
  return h('div',{className:'gem-actions'},[['want','가보고 싶어요',p.saved,p.want],['visited','저도 가봤어요',p.been,p.visited]].map(([kind,label,on,count])=>
    h('button',{key:kind,className:'react-chip',type:'button',disabled:busy,'aria-pressed':!!on,onClick:()=>onWrite(async()=>{
      await api('/gems/react',{id:p.id,kind,on:!on});await refreshGems();
    })},label+' '+count)));
}
function DiscoveryFeed(props){
  const {gems,shops,selectShop,onWrite}=props;
  const [filter,setFilter]=useState('전체'),[district,setDistrict]=useState(''),[form,setForm]=useState(false);
  const store=id=>shops.find(s=>s.id===id);
  const posts=gems.posts.filter(p=>store(p.shop_id) && (!district || store(p.shop_id).district===district) &&
    (filter!=='저장한 곳'||p.saved) && (filter!=='접근성 확인'||gems.badges.includes(p.shop_id)));
  if(filter==='관심순') posts.sort((a,b)=>b.want-a.want);
  return h('section',{className:'discovery'},
    h('div',{className:'gem-cover'},h('div',null,h('p',{className:'eyebrow'},'주민이 만드는 동네 가게 지도'),h('h1',null,'골목에서 찾은',h('br'),'숨은 보석'),h('p',null,'직접 가본 이웃의 한 줄 추천을 만나보세요.'),
      h(Button,{onClick:()=>onWrite(async()=>setForm(true))},'가게 추천하기')),h('img',{src:'/images/atelier.jpg',alt:'작은 동네 작업실의 풍경'})),
    form && h(RecommendationForm,{...props,close:()=>setForm(false)}),
    h('div',{className:'section-head'},h('h2',null,'발견 피드'),h(Field,{label:'동네'},h('select',{value:district,onChange:e=>setDistrict(e.target.value)},h('option',{value:''},'전체 동네'),options([...new Set(shops.map(s=>s.district))])))),
    h('div',{className:'gem-actions filters-row'},['전체','관심순','저장한 곳','접근성 확인'].map(v=>h('button',{className:'react-chip',key:v,'aria-pressed':v===filter,onClick:()=>setFilter(v)},v))),
    h('div',{className:'gem-grid'},posts.map(p=>{const s=store(p.shop_id);return h('article',{className:'gem-card',key:p.id},
      h('button',{className:'story-link',onClick:()=>selectShop(s)},p.photo?h('img',{src:p.photo,alt:'',loading:'lazy'}):h(ShopArt,{shop:s}),
        h('div',{className:'story-content'},h('span',{className:'meta'},s.district+' · '+s.category+' · '+s.name),h('h3',null,p.headline),h('p',null,p.reason),
          h('small',null,p.nickname+'의 추천'),gems.badges.includes(s.id)&&h('strong',{className:'gem-label'},'배리어프리 · 진입 제보 확인'),
          gems.partners.some(pair=>[pair.sender,pair.receiver].includes(s.id))&&h('strong',{className:'gem-label'},'이웃가게 제휴 중'))),
      h(ReactionButtons,{...props,p}));})),
    !posts.length&&h('p',{className:'empty'},filter==='저장한 곳'?'‘가보고 싶어요’를 누른 추천글이 여기에 모여요.':'이 조건에 맞는 추천글이 아직 없어요.'));
}
function GemProfile(props){
  const {shop,gems,shops,selectShop,onBack,onWrite,refreshGems,onError,busy}=props;
  const [edit,setEdit]=useState(null);
  const partners=gems.partners.filter(p=>p.sender===shop.id||p.receiver===shop.id).map(p=>shops.find(s=>s.id===(p.sender===shop.id?p.receiver:p.sender))).filter(Boolean);
  return h('section',{className:'gem-profile'},h(Button,{variant:'text',onClick:onBack},'목록으로'),h('p',{className:'eyebrow'},shop.district+' · '+shop.category),h('h1',null,shop.name),
    h('p',{className:'muted'},shop.address||shop.description),h('h2',null,'주민의 추천'),
    gems.posts.filter(p=>p.shop_id===shop.id).map(p=>h('article',{className:'gem-note',key:p.id},p.photo&&h('img',{className:'note-img',src:p.photo,alt:shop.name+' 추천 사진'}),
      h('h3',null,p.headline),h('p',null,p.reason),h('small',null,p.nickname),h(ReactionButtons,{...props,p}),
      !!p.mine && h('div',{className:'gem-actions'},h(Button,{variant:'text',onClick:()=>setEdit(p)},'수정'),h(Button,{variant:'text',onClick:()=>onWrite(async()=>{
        if(window.confirm('내 추천글을 삭제할까요?')){await api('/gems/remove',{id:p.id});await refreshGems();}
      })},'삭제')))),
    h(Button,{variant:'secondary',onClick:()=>onWrite(async()=>setEdit({}))},'이 가게 추천하기'),
    edit && h(RecommendationForm,{...props,post:edit.id?edit:null,close:()=>setEdit(null)}),
    h(AccessReports,{...props,onError,busy}),
    partners.length>0 && h('section',{className:'gem-note'},h('h2',null,'함께 들를 이웃가게'),partners.map(p=>h(Button,{key:p.id,variant:'secondary',onClick:()=>selectShop(p)},p.name+' · '+p.benefit))));
}
function AccessReports({shop,onWrite,onError,busy,refreshGems}){
  const [records,setRecords]=useState([]),[form,setForm]=useState(false);
  const url='/gems/access/'+shop.id;
  const refresh=async()=>setRecords(await api(url));
  useEffect(()=>{let active=true; api(url).then(v=>{if(active)setRecords(v);}).catch(e=>onError(e.message));return()=>{active=false;};},[url]);
  return h('section',{className:'gem-note'},h('h2',null,'배리어프리 · 접근성 제보'),h('p',{className:'muted'},'방문객이 직접 본 정보를 모아요. 작성자 외 3명이 확인한 최신 제보에서 휠체어 단독 진입이 가능하면 배지를 표시해요.'),
    records.map((r,i)=>h('article',{className:'access-record',key:r.id},h('img',{src:r.photo,alt:shop.name+' 접근성 현장 사진',loading:'lazy'}),
      h('div',null,h('strong',null,(i===0?'최근 제보 · ':'이전 제보 · ')+r.created_at.slice(0,10)),
        h('ul',null,accessFields.map(([k,label])=>h('li',{key:k},label+' · '+r.details[k]))),
        h('p',null,(r.checks>=3?'주민 확인됨 · ':'확인 중 · ')+r.checks+'명'),i===0&&r.checks>=3&&r.details.wheelchair==='혼자 진입 가능'&&h('p',{className:'gem-label'},'배리어프리 · 진입 제보 확인'),
        !r.mine && !r.checked && h(Button,{variant:'secondary',disabled:busy,onClick:()=>onWrite(async()=>{await api('/gems/confirm',{id:r.id});await Promise.all([refresh(),refreshGems()]);})},'직접 보고 확인했어요')))),
    !records.length&&h('p',null,'아직 이 가게의 현장 제보가 없어요.'),
    h(Button,{variant:'secondary',onClick:()=>onWrite(async()=>setForm(true))},'현장 사진으로 제보'),
    form && h('form',{className:'gem-form',onSubmit:e=>{e.preventDefault();const data=new FormData(e.currentTarget);onWrite(async()=>{
      const body=Object.fromEntries(data);delete body.file;body.shopId=shop.id;body.photo=await readPhoto(data.get('file'));
      await api('/gems/access',body);await Promise.all([refresh(),refreshGems()]);setForm(false);
    });}},accessFields.map(([key,label,list])=>h(Field,{key,label},h('select',{name:key,defaultValue:'모름'},options(list)))),h(PhotoField,{required:true}),
      h('div',{className:'gem-actions'},h(Button,{type:'submit',disabled:busy},'제보 등록'),h(Button,{variant:'secondary',onClick:()=>setForm(false)},'닫기'))));
}
