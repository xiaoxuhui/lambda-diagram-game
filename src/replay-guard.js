(function(root){
 'use strict';
 if(root.frameElement?.dataset.lambdaReplay!=='true')return;
 const memory=()=>{const data=new Map();return {get length(){return data.size;},key:index=>[...data.keys()][index]??null,getItem:key=>data.get(String(key))??null,setItem:(key,value)=>data.set(String(key),String(value)),removeItem:key=>data.delete(String(key)),clear:()=>data.clear()};};
 root.LambdaReplay={ready:false,local:memory(),session:memory()};
 document.addEventListener('DOMContentLoaded',()=>{document.body.inert=true;});
})(window);
