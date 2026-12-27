(function(root){
  'use strict';
  const C=root.LambdaCore||require('./core.js');
  function order(history){
    const change=history?.peek(history.length-1)?.change;
    // Replacing one subtree changes the whole tree by exactly this difference.
    // Cached subtree sizes avoid traversing the entire expression at every step.
    return change&&C.inspect(change.replacement).nodes>C.inspect(change.before).nodes?'normal':'applicative';
  }
  function cycleCheck(term,nextOrder){
    let previousOrder=nextOrder();
    const checks=new Map([[previousOrder,C.cycleCheck(term)]]);
    const check=(term,change)=>{
      const strategy=nextOrder();check.reason='';
      const sameOrder=strategy===previousOrder;previousOrder=strategy;
      if(!checks.has(strategy)){checks.set(strategy,C.cycleCheck(term));return false;}
      // The next order is part of the state: revisiting an expression with a
      // different next order can still escape. Keep at most two checkpoints.
      const current=checks.get(strategy),repeated=current(term,sameOrder?change:undefined);if(repeated)check.reason=current.reason;return repeated;
    };
    return check;
  }
  const API={order,cycleCheck};root.LambdaMixedReduction=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
