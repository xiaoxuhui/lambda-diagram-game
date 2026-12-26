(function(root){
  'use strict';
  // Historical programs must never write the latest program's storage keys.
  const version=document.documentElement.dataset.gameVersion;if(!version)return;
  const recover=new URL(location.href).searchParams.get('recover')??'',prefix='lambda-lab-release:'+encodeURIComponent(version)+':recover:'+encodeURIComponent(recover)+':';
  let nativeLocal;
  for(const name of ['localStorage','sessionStorage']){
    try{const native=root[name];if(name==='localStorage')nativeLocal=native;
      const keys=()=>Array.from({length:native.length},(_,i)=>native.key(i)).filter(key=>key?.startsWith(prefix));
      const view={getItem:key=>native.getItem(prefix+String(key)),setItem:(key,value)=>native.setItem(prefix+String(key),String(value)),removeItem:key=>native.removeItem(prefix+String(key)),key:index=>keys()[index]?.slice(prefix.length)??null,clear:()=>{for(const key of keys())native.removeItem(key);}};
      Object.defineProperty(view,'length',{get:()=>keys().length});Object.defineProperty(root,name,{configurable:true,get:()=>view});
    }catch{/* The original program retains its storage-unavailable handling. */}
  }
  root.addEventListener('storage',event=>{
    if(!event.isTrusted)return;event.stopImmediatePropagation();if(event.key!==null&&!event.key.startsWith(prefix))return;
    root.dispatchEvent(new StorageEvent('storage',{key:event.key===null?null:event.key.slice(prefix.length),oldValue:event.oldValue,newValue:event.newValue,url:event.url,storageArea:nativeLocal}));
  },true);
})(window);
