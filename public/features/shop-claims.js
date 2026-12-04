import { h, useState, Button, Field } from "../shared/ui.js";
import { room, api } from "../shared/api.js";

function ClaimShop({shop,session,onWrite,busy,refreshSession,refreshShops}){
  const [form,setForm]=useState(false);
  const claim=session.claims?.find(c=>c.shop_id===shop.id);
  if(shop.claimed)return h('p',{className:'gem-label'},session.shop?.id===shop.id?'내가 관리하는 가게':'점주 연결됨');
  if(session.shop)return null;
  if(claim?.status==='pending')return h('p',{className:'gem-note'},'점주 확인 대기 · 신청번호 '+claim.id+' (운영자에게 이 번호를 알려주세요.)');
  return h('section',{className:'gem-note'},h('h2',null,'이 가게 사장님인가요?'),
    h('p',null,'운영자가 매장 소유를 확인하면 옆가게 제휴 쿠폰, 도장 적립·재방문 할인, 영업정보 수정을 관리할 수 있어요. 제휴 혜택은 승인 후에도 등록할 수 있어요.'),
    claim?.status==='declined'&&h('p',null,'이전 신청이 반려됐어요. 정보를 확인하고 다시 신청할 수 있어요.'),
    form?h('form',{onSubmit:e=>{e.preventDefault();const benefit=new FormData(e.currentTarget).get('benefit');onWrite(async()=>{
      await api('/claims',{shopId:shop.id,benefit});await Promise.all([refreshSession(),refreshShops()]);setForm(false);
    });}},h(Field,{label:'옆가게 제휴 시 제공할 혜택 (선택)'},h('input',{name:'benefit',maxLength:80})),h(Button,{type:'submit',disabled:busy},'점주 연결 신청하기')):
    h(Button,{variant:'secondary',onClick:()=>onWrite(async()=>setForm(true))},'점주 연결 신청'));
}
function ClaimsDesk(){
  const [key,setKey]=useState(''),[list,setList]=useState(null),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
  async function load(body){
    setBusy(true);setErr('');
    try{const headers={'X-Swap-Room':room,'X-Gem-Admin':key,'Content-Type':'application/json'};
      async function call(payload){const res=await fetch('/api/management/claims',{headers,method:payload?'POST':'GET',body:JSON.stringify(payload)});const v=await res.json();if(!res.ok)throw Error(v.error);return v;}
      if(body)await call(body);setList(await call());
    }catch(e){setErr(e.message);}finally{setBusy(false);}
  }
  return h('section',{className:'gem-profile'},h('h1',null,'점주 연결 심사'),h('p',null,'신청번호와 매장을 대조하고 현장 또는 독립적으로 확인한 매장 연락처를 통해 소유를 검증한 뒤 승인하세요.'),
    h('form',{className:'gem-form',onSubmit:e=>{e.preventDefault();load();}},h(Field,{label:'비공개 운영자 키'},h('input',{type:'password',value:key,onChange:e=>{setKey(e.target.value.trim());setList(null);},required:true})),h(Button,{type:'submit',disabled:busy},'신청 조회')),
    err&&h('p',{role:'alert'},err),list?.length===0&&h('p',null,'대기 중인 신청이 없습니다.'),
    list?.map(c=>h('article',{className:'gem-note',key:c.id},h('h2',null,c.shopName+' · 신청 '+c.id),h('p',null,c.benefit?c.nickname+' · '+c.benefit:c.nickname),
      h(Button,{disabled:busy,onClick:()=>load({id:c.id,status:'approved'})},'소유 확인 후 승인'),h(Button,{variant:'secondary',disabled:busy,onClick:()=>load({id:c.id,status:'declined'})},'반려'))));
}

export { ClaimsDesk, ClaimShop };
