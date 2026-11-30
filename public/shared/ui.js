const h = React.createElement;
const { useEffect, useState } = React;
function Button({ children, onClick, variant = 'primary', disabled, type = 'button' }) {
  return h('button', { className: 'button ' + variant, type, disabled, onClick }, children);
}

function Field({ label, children }) {
  return h('label', { className: 'field' }, h('span', null, label), children);
}

function options(list){return list.map(v=>h('option',{key:v,value:v},v));}
function inputField(label,name,max,initial='',long=false){
  return h(Field,{label},h(long?'textarea':'input',{name,defaultValue:initial,maxLength:max,required:true}));
}

export { h, useEffect, useState, Button, Field, inputField, options };
