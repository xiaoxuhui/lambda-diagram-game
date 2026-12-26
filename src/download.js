(function(root){
  'use strict';
  function save(name,content,mime) {
    if(typeof root.LambdaAndroid?.saveFile==='function') {
      root.LambdaAndroid.saveFile(name,content,mime);return;
    }
    const url=URL.createObjectURL(new Blob([content],{type:`${mime};charset=utf-8`}));
    const anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function saveBackup(name,content) {
    if(typeof root.LambdaAndroid?.saveFile==='function') {
      if(typeof root.LambdaAndroid.saveFileConfirmed!=='function')throw new Error('当前安卓版无法确认备份保存结果，请更新安卓版后再清空。');
      if(root.LambdaAndroid.saveFileConfirmed(name,content,'application/json')!==true)throw new Error('存档保存失败，当前内容未清空。');
      return 'saved';
    }
    save(name,content,'application/json');return 'requested';
  }
  async function saveBlob(name,blob) {
    if(root.LambdaAndroid){
      if(typeof root.LambdaAndroid.saveBinaryFile!=='function')throw new Error('当前安卓版还不支持保存视频，请更新安卓外壳；生成的视频仍可在播放器中查看。');
      const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.slice(reader.result.indexOf(',')+1));reader.onerror=()=>reject(Error('无法读取视频内容。'));reader.readAsDataURL(blob);});
      if(root.LambdaAndroid.saveBinaryFile(name,data,blob.type.split(';')[0])!==true)throw new Error('视频保存失败，可点击“保存刚生成的视频”重试。');
      return;
    }
    const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download=name;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }
  root.LambdaDownload={save,saveBackup,saveBlob};
})(typeof globalThis!=='undefined'?globalThis:window);
