(function(root){
  'use strict';
  const CURRENT='0.7.3';
  const releases=[
    {version:CURRENT,date:'2026-12-08',title:'组合教程、I进阶库与界面录像',kind:'patch',notes:['补齐Turner八个基元的完整原理与转换／收短分支；录像记录页面上下滚动并在回放和导出时还原。','修正教程化简开关：普通／化简结果对比、实际命中记录与68条独立规则讲解；补齐SKI输出收短及iota紧凑配方。','新增独立组合教程，逐种讲解转换规则和实际中间表达式；完整等号定义与算式一块复制，支持逐步计算。','新增SKI、BCSKI、BCKWI与Turner八组合子通用转换；k使用组合子名称，iota使用普通字母。','原导出录像使用隔离的真实存档界面回放并生成视频，不增加录屏或找回入口；保留0.7.2独立版本。']},
    {version:'0.7.2',date:'2026-12-07',title:'整个存档的时间线录像',kind:'patch',notes:['录像默认按整个存档时间线导出，包括输入、函数库编辑、多个计算会话、回退与各时间点的状态，不继续运行表达式。','自动持续记录时间点，刷新后保留，JSON存档导出与导入携带时间线；按recover编号隔离，支持时间定位和实时预览。','旧存档只有原先留下的保存点可恢复，中间未记录时段不会伪造；保留0.7.1版本和单次归约轨迹选项。']},
    {version:'0.7.1',date:'2026-12-07',title:'完整历史录像与视频播放',kind:'patch',notes:['新增导出录像：当前存档或选择的JSON存档从第0步到最后一步，完整保留实际归约与函数展开路径。','独立实时预览、播放暂停、逐帧查看和拖动定位，导出带平滑线路动画的视频。','内置本地视频播放器，支持进度拖动与倍速；录像不替换当前存档，保留0.7.0独立版本。']},
    {version:'0.7.0',date:'2026-12-06',title:'递推数列与十选一数位编码',notes:[
      '新增十进制数位列表和二进制数位列表编码。1304按1、3、0、4保存，每个十进制位保持十层λ选择器，不自动替换为丘奇自然数。',
      '新增考拉兹、吉思维杰特和古德斯坦的真实λ生成器，提供丘奇、二进制列表和十进制列表版本；吉思维杰特可指定项数，古德斯坦可指定起始数与初始底数。',
      '古德斯坦递归替换所有指数中的底数，完整模式真正到0才结束，并可单独查看前缀；列表版本在二进制位上运算，不把整值展开成丘奇数。',
      '新增36个示例与原理讲解，总计268个；新生成器草稿、编码和函数定义随存档保存，保留0.6.6独立快照。'
    ]},
    {version:'0.6.6',date:'2026-12-06',title:'随机归约',kind:'patch',notes:[
      '归约顺序新增随机归约，每步从全部可归约位置中等概率选取，包含λ内部；按需展开开启时也可随机展开自由函数引用。',
      '下一项选定后保持高亮，界面更新不会重新抽取；记录实际路径，回退和存档恢复不重新随机执行历史步骤。',
      '随机快速运行沿用等待时长保护，不因重复遇到一个表达式就判定无限循环；保留v0.6.5独立快照。'
    ]},
    {version:'0.6.5',date:'2026-12-06',title:'ι 单组合子与 BCSK 优化库',kind:'patch',notes:[
      '新增“转换成ι（iota）”：结果只用ι和应用，自动加入一个完整且闭合的ι定义；原有自由变量保留。',
      '新增“转换成BCSK（优化）”：只用b、c、s、k，以复合和交换缩短线性分支，不额外引入i或w。',
      '两个新库沿用特殊化简、重名策略、保存与存档恢复；转换不运行，保留0.6.4独立程序快照。'
    ]},
    {version:'0.6.4',date:'2026-11-30',title:'混合归约',kind:'patch',notes:[
      '归约顺序新增“混合归约”：初始采用应用序，每步归约后比较节点数；增长则下一步采用正规序，否则采用应用序。',
      '支持左右方向、逐层展开函数、单步与快速运行；界面显示下一步实际顺序，预览不提前执行归约。',
      '逐步记录实际采用的顺序和展开路径，回退、存档恢复和导入保持一致；保留v0.6.3独立快照。'
    ]},
    {version:'0.6.3',date:'2026-11-30',title:'函数转换为显式传参',kind:'patch',notes:[
      '表达式转换区域新增“转换为传参”：自动识别当前函数库中的自由函数名，将所需函数及依赖写为显式λ参数和实参。',
      '同一函数只传一次，保留真实运算参数、局部绑定与自由变量；转换不求值、不自动运行，也不修改已有函数定义。',
      '支持末尾算式前的等号定义，并沿用保存与重名处理；保留v0.6.2实际快照和各版本独立存档。'
    ]},
    {version:'0.6.2',date:'2026-11-29',title:'归约动画可选',kind:'patch',notes:[
      '运行按钮下方新增“归约动画”开关，默认开启；关闭后归约、函数展开与回退直接更新图示。',
      '运行中也能切换，关闭立即结束当前动画；归约顺序、步数、运行速度和历史继续保留。',
      '开关随保存、导出和导入恢复；旧存档默认开启动画。保留v0.6.1及更早版本，切换前导出备份。'
    ]},
    {version:'0.6.1',date:'2026-11-29',title:'示例载入去除辅助传参',kind:'patch',notes:[
      '所有示例载入入口统一在生成时替换已声明的辅助函数初始化绑定，不再先逐个传入true、pair、pred等定义。',
      '自由实验、讲解载入与快速运行示例使用同一处理；保留真实数据参数、运算和用户手写的归约步骤。',
      '保留v0.6.0实际快照，切换前保存并导出备份，现有页面和存档不自动刷新。'
    ]},
    {version:'0.6.0',date:'2026-11-29',title:'整数、有理数与小数全面升级',notes:[
      '再新增58个数字运算示例，总计232个；整数、有理数和小数各有独立章节、表达式、参数与原理讲解。',
      '整数支持负数四则、商和余数、比较、幂、最大公约数与最小公倍数；有理数支持约分、四则、负指数和取整。',
      '小数增加比较、截断、四舍五入、向上和向下取整，以及三种编码互转；有理数转小数显式指定输出位数。',
      '计算使用真实λ归约；长小数的比较和舍入直接处理数位列表。函数可加入函数库，原存档继续保留。'
    ]},
    {version:'0.5.3',date:'2026-11-29',title:'示例扩充 · 小版本',kind:'patch',notes:[
      '新增41个列表、二进制及组合应用示例，总计174个；覆盖空表、越界、重复项、前导零、不同位宽和连续进位。',
      '收录二维布尔列表的与非真值表：逐行用nth取两项，组合布尔选择器并返回结果列表。',
      '新增示例均有真实λ定义、参数、边界与讲解，支持加入函数库；列表程序直接展开依赖，不额外初始化辅助参数。'
    ]},
    {version:'0.5.2',date:'2026-11-29',title:'判题、存档与归约更新',notes:[
      '函数库展开直接替换依赖，不再为 iszero、pred 等辅助函数增加初始化传参。',
      '转换不再按 λ 形状猜数字或列表，nth 没写0时不凭空生成 n0，也不补缺失序号；普通输入和示例使用相同规则。',
      '闯关从空白开始，只显示题目和提示，删除答案入口；第一、二关题意与判定统一。',
      '关卡改用实际输入检验行为，接受不同正确写法；判零函数分别测试零和多个正数。默认等待1秒，未完成标为尚未确定，切关取消旧检验。',
      '新增自定义点击归约，记录并复用选择，按函数、数字与列表展开设置分别保留记录。',
      '网址 recover 编号支持任意文本，每个编号独立存档；加强双页面防覆盖，保留未提交的函数草稿。',
      '新增带再次确认的删除全部数据；原导出后清空继续保留。',
      '示例和教程按真实函数依赖收集定义，移除一次性包装，序对读取统一使用 fst、snd。',
      '统一 leq 比较定义，新增延迟与存储器示例、快速运行示例，以及单例／整章／全部加入函数库页面。',
      '整理桌面和手机的按钮顺序，消除列间大块留白；常用操作靠前，高级设置靠后。',
      '新增顶部切换版本与版本记录；切换前保存、导出备份，旧版采用独立存档。'
    ]},
    {version:'0.5.1',date:'2026-11-27',title:'上一个源码快照',source:'a1d1709',notes:[
      '保留本轮更新前的实际程序快照，包含当时的示例、教程、组合子、运行与布局。',
      '此版本使用独立工作区，不覆盖新版的表达式、函数或进度；可随时通过同一按钮切回新版。'
    ]}
  ];
  function targetURL(version,href){
    if(!releases.some(entry=>entry.version===version))throw Error('此版本不可用。');
    const here=new URL(href),historical=/\/versions\/[^/]+\.html$/.test(here.pathname),base=new URL(historical?'../':'./',here);
    const recover=here.searchParams.get('recover');let destination;
    if(version===CURRENT){
      const fallback=new URL(here.protocol==='file:'||/\/dist\/$/.test(base.pathname)?'lambda-lab.html':'index.html',base);
      try{const previous=new URL(here.searchParams.get('return'));destination=previous.origin===here.origin&&previous.protocol===here.protocol&&!/\/versions\//.test(previous.pathname)?previous:fallback;}catch{destination=fallback;}
      if(recover===null)destination.searchParams.delete('recover');else destination.searchParams.set('recover',recover);
    }else{
      destination=new URL('versions/'+version+'.html',base);
      if(recover!==null)destination.searchParams.set('recover',recover);
      destination.searchParams.set('return',historical?targetURL(CURRENT,href):here.href);
    }return destination.href;
  }
  function init({beforeSwitch}={}){
    if(document.getElementById('versions-dialog'))return;
    const current=document.documentElement.dataset.gameVersion||CURRENT,nav=document.querySelector('.mode-row');if(!nav)return;
    let open=document.getElementById('mode-versions');if(!open){open=document.createElement('button');open.id='mode-versions';open.type='button';open.className='button version-switch-button';open.textContent='切换版本';nav.append(open);}
    open.setAttribute('aria-haspopup','dialog');open.setAttribute('aria-controls','versions-dialog');open.setAttribute('aria-expanded','false');
    const style=document.createElement('style');style.textContent='.mode-row{flex-wrap:wrap;gap:10px}.mode-tabs{flex-wrap:wrap}.version-switch-button{flex:0 0 auto;white-space:nowrap}.mode-row>.progress-label{margin-left:auto}#versions-dialog{width:min(680px,calc(100% - 28px));max-height:85vh;padding:24px;border:1px solid #d8e2d6;border-radius:12px;color:var(--ink,#182238);background:var(--paper,#f5f4ef)}#versions-dialog::backdrop{background:#131c2d88}.versions-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}.versions-heading h2{margin:0;font-size:20px}.version-card{background:#fff;border:1px solid #d8e2d6;border-radius:10px;margin-top:16px;padding:16px}.version-card header{display:flex;align-items:center;justify-content:space-between;gap:10px}.version-card h3{margin:0;font-size:16px}.version-card p{font-size:12px;color:#66746a}.version-card ul{font-size:13px;padding-left:20px}.version-card li{margin:7px 0}#version-error{color:#a12e35}#versions-dialog .version-note{font-size:12px;color:#647468}@media(max-width:800px){.mode-row>.mode-tabs{flex-basis:100%}.mode-row>.progress-label{margin-left:0}.version-switch-button{margin-left:auto}#versions-dialog{padding:16px}}';document.head.append(style);
    const dialog=document.createElement('dialog');dialog.id='versions-dialog';dialog.setAttribute('aria-labelledby','versions-title');
    const heading=document.createElement('div');heading.className='versions-heading';const title=document.createElement('h2');title.id='versions-title';title.textContent='切换版本与更新记录';
    const close=document.createElement('button');close.type='button';close.className='button';close.textContent='关闭';close.addEventListener('click',()=>dialog.close());heading.append(title,close);dialog.append(heading);
    const note=document.createElement('p');note.className='version-note';note.textContent='切换前会保存并导出当前存档。旧版有独立工作区，首次打开从新工作区开始；切回新版可继续原来的进度。';dialog.append(note);
    const error=document.createElement('p');error.id='version-error';error.role='alert';error.hidden=true;dialog.append(error);
    let switching=false;
    for(const entry of releases){
      const card=document.createElement('article');card.className='version-card';const header=document.createElement('header'),label=document.createElement('h3');label.textContent='v'+entry.version+' · '+entry.title;
      const select=document.createElement('button');select.type='button';select.className='button';select.dataset.versionSelect=entry.version;select.disabled=entry.version===current;select.textContent=select.disabled?'当前版本':'切换到此版本';
      select.addEventListener('click',async()=>{
        if(switching)return;switching=true;select.disabled=true;error.hidden=true;
        try{if(!beforeSwitch)throw Error('当前状态尚未准备好，请稍后重试。');const archive=await beforeSwitch();root.LambdaDownload.saveBackup('lambda-lab-v'+current+'-before-switch-'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'.json',archive);location.assign(targetURL(entry.version,location.href));}
        catch(reason){error.textContent='未切换版本：'+reason.message;error.hidden=false;switching=false;select.disabled=false;}
      });
      header.append(label,select);const date=document.createElement('p');date.textContent=entry.date+(entry.source?' · 源码 '+entry.source:' · 本地版本');const list=document.createElement('ul');for(const text of entry.notes){const li=document.createElement('li');li.textContent=text;list.append(li);}card.append(header,date,list);dialog.append(card);
    }
    document.body.append(dialog);open.addEventListener('click',()=>{error.hidden=true;dialog.showModal();open.setAttribute('aria-expanded','true');});dialog.addEventListener('close',()=>{open.setAttribute('aria-expanded','false');open.focus();});
  }
  const API={CURRENT,releases,targetURL,init};root.LambdaVersions=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
