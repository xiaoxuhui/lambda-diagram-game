(function(root){
  'use strict';
  const bases={auto:'lambda-lab-v2',checkpoint:'lambda-lab-checkpoint-v2',legacy:'lambda-lab-v1',previous:'lambda-lab-previous-v2',checkpointPrevious:'lambda-lab-checkpoint-previous-v2',functionDraft:'lambda-lab-page-function-draft-v1'};
  function create(href){
    const params=new URL(href).searchParams,id=params.get('recover')||null,suffix=id===null?'':':recover:'+encodeURIComponent(id);
    const keys=Object.fromEntries(Object.entries(bases).map(([name,key])=>[name,key+suffix]));
    function migrate(storage){
      // Copy the old shared workspace into slot 1 once, retaining the originals.
      // Existing numbered saves, including intentionally empty saves, always win.
      if(id!=='1'||storage.getItem(keys.auto)!==null||storage.getItem(keys.legacy)!==null)return false;
      const originals=Object.entries(bases).filter(([name])=>name!=='functionDraft').map(([name,key])=>[keys[name],storage.getItem(key)]);
      if(!originals.some(([key,value])=>(key===keys.auto||key===keys.legacy)&&value!==null))return false;
      const copied=[];
      try{for(const [key,value]of originals)if(value!==null&&storage.getItem(key)===null){storage.setItem(key,value);copied.push(key);}}
      catch(error){for(const key of copied.reverse())try{storage.removeItem(key);}catch{}throw error;}
      return true;
    }
    return {id,keys,migrate,draftOnly:id==='1'||params.get('draft')==='1'};
  }
  const API={create};root.LambdaStorageScope=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
