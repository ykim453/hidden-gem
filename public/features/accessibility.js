import { h, useEffect, useState, Button, Field, options } from "../shared/ui.js";
import { readPhoto, PhotoField } from "../shared/photos.js";
import { dayKST } from "../shared/dates.js";
import {PlaceEvidence} from './place-evidence.js';
import { api } from "../shared/api.js";

const accessFields = [
  ['wheelchair','휠체어 진입',['혼자 진입 가능','도움이 필요함','진입 어려움','모름']],
  ['threshold','입구 문턱',['문턱 없음','경사로 있음','문턱 또는 계단 있음','모름']],
  ['stroller','유아차',['유아차 진입 가능','접어서 진입','진입 어려움','모름']],
  ['order','주문 방식',['직원 주문 가능','키오스크만 있음','모름']]
];

const routeOptions = ['이 구간에서 계단·턱을 보지 못함','계단 또는 턱이 있음','그 밖의 장애물이 있음','미확인'];
const facilityFields=[
  ['ramp','경사로',['경사로 있음','경사로 없음','모름']],
  ['door','출입문 종류',['자동문','여닫이문','미닫이문','모름']],
  ['elevator','층간 이동',['엘리베이터 있음','엘리베이터 없음','1층 매장','모름']],
  ['toilet','장애인 화장실',['장애인 화장실 있음','장애인 화장실 없음','모름']],
  ['parking','장애인 주차구역',['장애인 주차구역 있음','장애인 주차구역 없음','모름']]
];

function accessValue(record,key){
  if(!record)return '미확인';
  const value=record.details[key];
  if(key==='ramp'&&(!value||value==='모름')&&record.details.threshold==='경사로 있음')return '경사로 있음';
  return value&&value!=='모름'?value:'미확인';
}
function AccessRecord({record,shopName,latest,onConfirm,busy}){
  const { routeCondition, routeFrom, routeNote } = record.details;
  const hasRoute = routeCondition && routeCondition !== '미확인';
  return h('article',{className:'access-record'},
    h('img',{src:record.photo,alt:shopName+' 입구 현장 제보 사진',loading:latest?'eager':'lazy'}),
    h('div',{className:'observation'},
      h('div',{className:'observed-date'},h('span',null,'현장 확인일'),
        record.observed_on?h('time',{dateTime:record.observed_on},record.observed_on.replaceAll('-','. ')):h('strong',null,'기록 없음')),
      h('ul',null,[...accessFields,...facilityFields].map(([key,label])=>h('li',{key},label+' · '+accessValue(record,key))),
        h('li',null,'출입문 통과 폭 · '+(record.details.doorWidth?record.details.doorWidth+'cm (직접 측정)':'미측정'))),
      h('div', { className:'access-route' },
        h('h3', null, '가게까지 오는 길'),
        hasRoute ? h(React.Fragment, null,
          h('p', null, routeFrom + ' → 가게 입구'),
          h('strong', null, routeCondition),
          routeNote && h('p', null, routeNote),
          h('p', {className:'muted'}, '제보자가 확인한 구간의 기록이에요.'))
          : h('p', {className:'muted'}, '오는 길의 장애물은 아직 확인되지 않았어요.')),
      h('p',null,'제보 등록일 '+dayKST(record.created_at)+' · 다른 주민의 최근 확인일 '+(record.last_check?dayKST(record.last_check):'기록 없음')),
      h('p',null,'추가 확인 '+record.checks+'건'),
      !record.mine && !record.checked && h(Button,{variant:'secondary',disabled:busy,onClick:()=>onConfirm(record.id)},'직접 보고 확인했어요')));
}
function AccessReports({shop,onWrite,busy,refreshGems,embedded=false,openAccessReport,startWriting=false,session}){
  const [records,setRecords]=useState(null),[form,setForm]=useState(startWriting);
  const [loadError,setLoadError]=useState(false);
  const url='/gems/access/'+shop.id;
  const refresh=async()=>setRecords(await api(url));
  useEffect(()=>{
    let active=true;
    api(url).then(v=>{if(active)setRecords(v);}).catch(()=>{if(active)setLoadError(true);});
    return ()=>{active=false;};
  },[url,session?.user?.id]);
  function confirmReport(id){
    onWrite(async()=>{
      await api('/gems/confirm',{id});
      await Promise.all([refresh(),refreshGems()]);
    });
  }
  const reports=(records||[]).slice().sort((a,b)=>(b.observed_on||'').localeCompare(a.observed_on||''));
  const [latest,...earlier]=reports;
  const reportProps={shopName:shop.name,onConfirm:confirmReport,busy};
  return h('section',{className:'gem-note entrance'},embedded
    ? h('h3',null,shop.name+(form?' · 새 현장 기록':' 접근성 기록'))
    : h('h2',null,'배리어프리 · 가는 길과 입구'),
    !form && h(PlaceEvidence,{shop}),
    !(embedded&&form) && latest && h(AccessRecord,{...reportProps,record:latest,latest:true}),
    !(embedded&&form) && earlier.length>0 && h('details',{className:'earlier-reports'},
      h('summary',null,'다른 현장 제보 '+earlier.length+'건 보기'),
      earlier.map(record=>h(AccessRecord,{...reportProps,record,key:record.id}))),
    records===null && (loadError
      ? h('p', { role:'alert' }, '접근성 정보를 불러오지 못했어요. 잠시 후 다시 열어 주세요.')
      : h('p', { role:'status' }, '입구와 오는 길 제보를 불러오는 중이에요.')),
    !form&&records?.length===0&&h('p',{className:'no-photo'},'주민 현장 기록 0건 · 직접 확인한 날짜와 사진을 남길 수 있어요.'),
    !form && h(Button,{variant:'secondary',onClick:()=>{
      if(!embedded && openAccessReport){openAccessReport(shop.id);return;}
      onWrite(async()=>setForm(true));
    }},embedded?'입구·가는 길 사진 올리기':'내 활동에서 사진 제보'),
    form && h('form',{className:'gem-form',onSubmit:e=>{e.preventDefault();const data=new FormData(e.currentTarget);onWrite(async()=>{
      const body=Object.fromEntries(data);delete body.file;body.shopId=shop.id;body.photo=await readPhoto(data.get('file'));
      await api('/gems/access',body);await Promise.all([refresh(),refreshGems()]);setForm(false);
    });}},
      h('p',{className:'access-form-note'},'직접 확인한 항목을 하나 이상 선택해 주세요. 이 기록은 확인한 구간의 참고 정보이며 공식 인증이나 이동 가능 여부를 보장하지 않아요.'),
      h('div',{className:'access-evidence-fields'},
        h(Field,{label:'현장 확인 날짜'},h('input',{type:'date',name:'observedOn',required:true,max:new Date(Date.now()+9*3600000).toISOString().slice(0,10)})),
        h(PhotoField,{required:true})),
      h('fieldset',{className:'access-observations'},h('legend',null,'직접 확인한 입구 정보'),
        accessFields.map(([key,label,list])=>h(Field,{key,label},h('select',{name:key,defaultValue:'모름'},options(list))))),
      h('details',{className:'access-facility-fields'},h('summary',null,'경사로·출입문·화장실·주차 정보 더 남기기 (선택)'),
        h('div',{className:'access-observations'},
          facilityFields.map(([key,label,list])=>h(Field,{key,label},h('select',{name:key,defaultValue:'모름'},options(list)))),
          h(Field,{label:'직접 측정한 출입문 통과 폭 (cm, 선택)'},h('input',{type:'number',name:'doorWidth',min:30,max:500,step:'any',placeholder:'측정한 경우에만 입력'}))),
        h('p',{className:'access-form-note'},'사진만 보고 폭을 추측하지 말고, 확인하지 않은 시설은 모름으로 남겨주세요.')),
      h('fieldset', {className:'access-route'},
        h('legend', null, '가게까지 오는 길'),
        h(Field, {label:'확인한 구간의 장애물'}, h('select', {name:'routeCondition', defaultValue:'미확인'}, options(routeOptions))),
        h(Field, {label:'확인한 구간의 출발 지점'}, h('input', {name:'routeFrom', maxLength:80, placeholder:'예: 지하철역 2번 출구 앞'})),
        h(Field, {label:'오는 길 설명 (선택)'}, h('textarea', {name:'routeNote', maxLength:240, rows:3, placeholder:'예: 골목 초입에 높은 턱이 있고 건너편에는 경사로가 있어요.'}))),
      h('div',{className:'gem-actions'},h(Button,{type:'submit',disabled:busy},'제보 등록'),h(Button,{variant:'secondary',onClick:()=>setForm(false)},'닫기'))));
}

export { accessFields, facilityFields, accessValue, AccessReports };
