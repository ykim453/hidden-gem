import {h} from '../shared/ui.js';

function PlaceEvidence({shop,compact=false}) {
  const guide=shop.visitGuide;
  if(!guide)return null;
  return h('div',{className:'place-evidence'},
    h('div',{className:'evidence-heading'},h('strong',null,'거리뷰에서 본 입구'),h('span',null,guide.filmed+' 촬영')),
    h('p',null,guide.entrance),
    h('p',{className:'evidence-limit'},guide.scope),
    !compact&&h('div',{className:'evidence-question'},h('strong',null,'방문 전에 물어볼 말'),h('p',null,guide.ask)),
    h('div',{className:'evidence-links'},
      h('a',{href:guide.streetUrl,target:'_blank',rel:'noopener noreferrer'},'거리뷰 원본')));
}
export {PlaceEvidence};
