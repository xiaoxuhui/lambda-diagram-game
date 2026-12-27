(function(root){
 'use strict';
 const C=root.LambdaCore||require('./core.js');
 const digits=Array.from({length:10},(_,index)=>Array.from({length:10},(_,n)=>'x'+n).reduceRight((body,param)=>C.L(param,body),C.V('x'+index)));
 const bitDigits=[C.parse('λa.λb.b'),C.parse('λa.λb.a')],errorTag=C.parse('λa.λb.λc.λd.λe.e');
 function natural(value){const text=String(value).trim();if(!/^[0-9]+$/.test(text))throw new C.LambdaError('数位列表只接受非负整数。');return text;}
 function encodeDigits(value){return C.churchList([...natural(value)].map(digit=>digits[Number(digit)]));}
 function encodeBinary(value){return C.churchList([...BigInt(natural(value)).toString(2)].map(bit=>bitDigits[Number(bit)]));}
 function encodeChurchDigits(value){return C.churchList([...natural(value)].map(digit=>C.parse(digit)));}
 function items(term){
  if(term?.type!=='abs'||term.body.type!=='abs'||term.param===term.body.param)return null;
  const out=[],c=term.param,n=term.body.param;let body=term.body.body;
  while(body.type==='app'&&body.fn.type==='app'&&body.fn.fn.type==='var'&&body.fn.fn.name===c){if(C.freeVars(body.fn.arg).has(c)||C.freeVars(body.fn.arg).has(n))return null;out.push(body.fn.arg);body=body.arg;}
  return body.type==='var'&&body.name===n?out:null;
 }
 function digitValue(term){const parameters=[];let node=term;for(let index=0;index<10;index++){if(node.type!=='abs'||parameters.includes(node.param))return null;parameters.push(node.param);node=node.body;}return node.type==='var'&&parameters.includes(node.name)?parameters.indexOf(node.name):null;}
 function readValue(term,encoding){
  const list=items(term);if(!list?.length)return null;const values=list.map(value=>encoding==='digits'?digitValue(value):encoding==='binary'?(C.equal(value,bitDigits[0])?0:C.equal(value,bitDigits[1])?1:null):C.churchNumber(value));
  if(values.some(value=>value===null||value<0||value>(encoding==='binary'?1:9)))return null;
  const written=values.join('');return {written,value:encoding!=='binary'?written.replace(/^0+(?=.)/,''):BigInt('0b'+written).toString()};
 }
 function error(term){
  if(term?.type!=='abs')return null;const body=term.body;
  if(body.type!=='app'||body.fn.type!=='app'||body.fn.fn.type!=='var'||body.fn.fn.name!==term.param||!C.equal(body.fn.arg,errorTag))return null;
  const code=C.churchNumber(body.arg);return code===0?'初始底数必须大于或等于2':code===1?'考拉兹起始数必须大于0':null;
 }
 function describe(term,encoding){
  const invalid=error(term);if(invalid)return '错误：'+invalid;
  const value=readValue(term,encoding),label=encoding==='digits'?'十进制数位列表':encoding==='list'?'丘奇十进制数位列表':'二进制数位列表';
  if(value)return label+' '+value.value+(encoding==='binary'?'（'+value.written+'₂）':'');
  const list=items(term);if(!list)return null;const parts=list.map(item=>readValue(item,encoding));if(parts.some(item=>!item))return null;
  return '数列 ['+parts.map(item=>item.value).join(', ')+'] · '+label;
 }
 const API={digits,natural,encodeDigits,encodeBinary,encodeChurchDigits,items,digitValue,readValue,error,describe,errorTag};root.LambdaDigitNumbers=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
