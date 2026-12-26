const assert=require('node:assert/strict');

// The click starts asynchronous replay. Observe a fresh result even if the
// previous restoration left exactly the same message in the feedback area.
module.exports=async function restoreCheckpoint(page,{failure=false}={}){
  const outcome=await page.locator('#save-feedback').evaluateHandle(element=>{
    const state={message:''};
    const observer=new MutationObserver(()=>{
      const text=element.textContent;
      if(!/^(已恢复保存时的状态|恢复失败|已取消重放)/.test(text))return;
      state.message=text;
      observer.disconnect();
    });
    observer.observe(element,{childList:true,characterData:true,subtree:true});
    return state;
  });
  try{
    await page.locator('#restore-state').click();
    await page.waitForFunction(state=>state.message!=='',outcome);
    const message=await outcome.evaluate(state=>state.message);
    assert.match(message,failure?/^恢复失败/:/^已恢复保存时的状态/);
  }finally{await outcome.dispose();}
};
