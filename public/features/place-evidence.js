import {h} from '../shared/ui.js';

function PlaceEvidence({shop,compact=false}) {
  const guide=shop.visitGuide;
  if(!guide)return null;
  const external={target:'_blank',rel:'noopener noreferrer'};
  return h('div',{className:'place-evidence'},
    h('div',{className:'evidence-heading'},h('strong',null,'거리뷰에서 본 입구'),h('span',null,guide.filmed+' 촬영')),
    h('p',null,guide.entrance),
    h('p',{className:'evidence-limit'},guide.scope),
    !compact&&h('div',{className:'evidence-question'},h('strong',null,'방문 전에 물어볼 말'),h('p',null,guide.ask)),
    h('div',{className:'evidence-links'},
      h('a',{...external,href:guide.streetUrl},'거리뷰 원본'),
      h('a',{...external,href:shop.sourceUrl},'네이버 업체 정보'),
      shop.business?.phone&&h('a',{href:'tel:'+shop.business.phone.replace(/[^0-9+]/g,'')},'매장에 전화')),
    !compact&&h('small',null,'온라인 자료 확인일 '+shop.sourceCheckedOn));
}
export {PlaceEvidence};
