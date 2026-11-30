function dayKST(value){return value?new Date(value.replace(' ','T')+'Z').toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}):'날짜 미기록';}

export { dayKST };
