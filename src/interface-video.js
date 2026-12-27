(function(root){
 'use strict';
 function create(parent){
  const holder=document.createElement('div');holder.className='recording-interface';holder.style.cssText='position:relative;overflow:hidden;background:#f5f4ef;border:1px solid #cad5cc;border-radius:10px';
  const iframe=document.createElement('iframe');iframe.title='存档界面回放（只读）';iframe.dataset.lambdaReplay='true';iframe.setAttribute('sandbox','allow-scripts allow-same-origin');iframe.style.cssText='display:block;border:0;transform-origin:top left;pointer-events:none';holder.append(iframe);parent.append(holder);
  let initialized=null,width=0,height=0,lastWorkspace=null,outputSize=null;
  async function ready(){
   if(initialized)return initialized;
   initialized=(async()=>{if(!root.LambdaReplayHTML)throw Error('界面回放资源未准备好，请重新构建网页。');iframe.srcdoc=root.LambdaReplayHTML;const started=performance.now();while(!iframe.contentWindow?.LambdaReplay?.ready){if(performance.now()-started>20000)throw Error('界面回放初始化超时。');await new Promise(resolve=>setTimeout(resolve,12));}})();return initialized;
  }
  function resize(view={}){width=view.windowWidth??root.innerWidth;height=view.windowHeight??root.innerHeight;iframe.width=width;iframe.height=height;iframe.style.width=width+'px';iframe.style.height=height+'px';const scale=Math.min(1,(parent.clientWidth||width)/width);iframe.style.transform='scale('+scale+')';holder.style.height=Math.round(height*scale)+'px';}
  async function render(frame,fallback,duration=0,signal){await ready();signal?.throwIfAborted();lastWorkspace=frame.workspace??fallback;resize(lastWorkspace.view);await iframe.contentWindow.LambdaReplay.render(frame,lastWorkspace,duration);signal?.throwIfAborted();}
  async function capture(canvas,signal){signal?.throwIfAborted();const view=iframe.contentWindow,size=outputSize??{width:root.innerWidth,height:root.innerHeight},scale=Math.min(1,size.width/width,size.height/height);const image=await root.html2canvas(view.document.documentElement,{width,height,windowWidth:width,windowHeight:height,x:view.scrollX,y:view.scrollY,scrollX:view.scrollX,scrollY:view.scrollY,scale,backgroundColor:'#f5f4ef',logging:false,imageTimeout:3000,removeContainer:true});signal?.throwIfAborted();outputSize??=size;if(canvas.width!==outputSize.width)canvas.width=outputSize.width;if(canvas.height!==outputSize.height)canvas.height=outputSize.height;const ctx=canvas.getContext('2d'),fit=Math.min(canvas.width/image.width,canvas.height/image.height),w=image.width*fit,h=image.height*fit;ctx.fillStyle='#f5f4ef';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,(canvas.width-w)/2,(canvas.height-h)/2,w,h);}
  return {holder,iframe,render,capture,resize,ready,resetOutput:()=>{outputSize=null;}};
 }
 root.LambdaInterfaceVideo={create};
})(window);
