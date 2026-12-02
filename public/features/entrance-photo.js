import {h, useState} from '../shared/ui.js';

export function EntrancePhoto({shop}) {
  const guide = shop.visitGuide;
  const photo = guide?.photo;
  const [status, setStatus] = useState('loading');
  const [showMarker, setShowMarker] = useState(true);
  if (!photo) return null;

  const marker = photo.marker;
  const captionId = 'entrance-caption-' + shop.id;
  return h('figure', {className:'entrance-photo'},
    h('div', {className:'photo-toolbar'},
      h('h3', null, photo.title),
      marker && status === 'ready' && h('button', {
        type:'button', 'aria-pressed':showMarker,
        onClick:() => setShowMarker(!showMarker)
      }, '턱 위치 표시')),
    h('div', {className:'entrance-frame'},
      status === 'failed'
        ? h('iframe', {src:guide.streetUrl, title:shop.name+' 네이버 거리뷰', referrerPolicy:'no-referrer'})
        : h('img', {src:photo.url, alt:photo.alt, width:800, height:400,
          referrerPolicy:'no-referrer', 'aria-describedby':captionId,
          onLoad:() => setStatus('ready'), onError:() => setStatus('failed')}),
      marker && showMarker && status === 'ready' && h('span', {
        className:'entrance-pin', 'aria-hidden':true, style:{left:marker.x+'%', top:marker.y+'%'}
      }, h('span', null, marker.label))),
    h('figcaption', {id:captionId},
      h('p', null, photo.caption),
      h('small', null, '사진 © NAVER 거리뷰 · '+guide.filmed+' 촬영')));
}
