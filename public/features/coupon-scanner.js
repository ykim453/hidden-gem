import { h, useEffect, useState, Button } from '../shared/ui.js';
import { readCouponCode, readPracticeLink } from '../shared/coupon-qr.js';

async function loadDecoder() {
  await import('../vendor/jsQR.js');
  return window.jsQR;
}

function decodeFrame(source, canvas, decoder, limit) {
  const width = source.videoWidth || source.naturalWidth;
  const height = source.videoHeight || source.naturalHeight;
  if (!width || !height) return null;
  const scale = Math.min(1, limit/Math.max(width,height));
  const w = Math.max(1,Math.round(width*scale)), h = Math.max(1,Math.round(height*scale));
  if (canvas.width !== w || canvas.height !== h) { canvas.width=w; canvas.height=h; }
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source,0,0,w,h);
  const pixels=ctx.getImageData(0,0,w,h);
  return decoder(pixels.data,w,h,{inversionAttempts:'dontInvert'})?.data;
}

function CouponScanner({onCode, disabled, practice = false}) {
  const [camera, setCamera] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const [error, setError] = useState('');
  const video = React.useRef(null);
  const fileInput = React.useRef(null);
  const mounted = React.useRef(false);
  const onCodeRef = React.useRef(onCode);
  onCodeRef.current = onCode;
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);

  useEffect(()=>{
    if (!camera) return;
    let closed=false, stream, timer;
    const canvas=document.createElement('canvas');
    function stopTracks() { stream?.getTracks().forEach(track=>track.stop()); }
    function stopOnHide() { if (document.hidden) setCamera(false); }
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('unavailable');
        stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'}}});
        if (closed) {stopTracks();return;}
        video.current.srcObject=stream;
        await video.current.play();
        const decode=await loadDecoder();
        function scan() {
          if (closed || !video.current) return;
          try {
            const result=decodeFrame(video.current,canvas,decode,960);
            if (result) {
              setCamera(false);
              const code=readCouponCode(result,practice);
              if (code) onCodeRef.current(code,practice ? readPracticeLink(result)?.room : undefined);
              else setError(practice?'매장 쿠폰 시연에서 발급한 QR을 보여 주세요.':'숨은 보석에서 발급한 옆가게 쿠폰 QR을 보여 주세요.');
              return;
            }
            timer=setTimeout(scan,220);
          } catch {
            setCamera(false); setError('화면을 읽지 못했어요. QR 사진을 선택하거나 쿠폰 코드를 입력해 주세요.');
          }
        }
        scan();
      } catch {
        if (!closed) {
          setCamera(false);
          setError('카메라를 열 수 없어요. 카메라 권한을 확인하거나 QR 사진을 선택해 주세요.');
        }
      }
    }
    start();
    document.addEventListener('visibilitychange',stopOnHide);
    return ()=>{ closed=true; clearTimeout(timer); stopTracks(); document.removeEventListener('visibilitychange',stopOnHide); };
  },[camera,practice]);

  async function readPhoto(event) {
    const file=event.target.files[0];
    event.target.value='';
    if (!file) return;
    setCamera(false); setError(''); setReadingFile(true);
    const url=URL.createObjectURL(file);
    try {
      const image=new Image(); image.src=url;
      await image.decode();
      const decode=await loadDecoder();
      const result=decodeFrame(image,document.createElement('canvas'),decode,1800);
      if (!mounted.current) return;
      const code=result && readCouponCode(result,practice);
      if (!code) throw new Error();
      onCodeRef.current(code,practice ? readPracticeLink(result)?.room : undefined);
    } catch {
      if (mounted.current) setError('이 사진에서 쿠폰 QR을 찾지 못했어요. QR 전체가 선명하게 보이는 사진을 선택해 주세요.');
    } finally {
      URL.revokeObjectURL(url);
      if (mounted.current) setReadingFile(false);
    }
  }

  return h('div',{className:'coupon-scanner'},
    h('div',{className:'coupon-scan-actions'},
      h(Button,{variant:'secondary',disabled:disabled||readingFile,onClick:()=>{setError('');setCamera(!camera);}},camera?'카메라 닫기':'카메라로 QR 읽기'),
      h(Button,{variant:'secondary',disabled:disabled||readingFile,onClick:()=>{setCamera(false);fileInput.current?.click();}},readingFile?'사진 읽는 중…':'QR 사진 선택'),
      h('input',{type:'file',accept:'image/*',hidden:true,ref:fileInput,onChange:readPhoto})),
    camera && h('div',null,h('video',{className:'coupon-camera',ref:video,muted:true,playsInline:true,autoPlay:true,'aria-label':'쿠폰 QR 카메라'}),
      h('p',null,'QR 전체가 화면에 들어오도록 맞춰 주세요.')),
    error && h('p',{className:'coupon-feedback',role:'alert'},error));
}

export { CouponScanner };
