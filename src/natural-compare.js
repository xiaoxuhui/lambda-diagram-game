(function(root){
  'use strict';
  const C=root.LambdaCore||require('./core.js');
  // A pure Lambda definition shared by examples, streams and tutorial helpers.
  const source='λm.λn.iszero (sub m n)';
  const namedSource='λm.λn.ISZERO (SUB m n)';
  const pred=C.parse('λn.λf.λx.n (λg.λh.h (g f)) (λu.x) (λu.u)');
  const sub=C.substitute(C.parse('λm.λn.n pred m'),'pred',pred);
  const iszero=C.substitute(C.substitute(C.parse('λn.n (λx.false) true'),'true',C.parse('λa.λb.a')),'false',C.parse('λa.λb.b'));
  const term=C.substitute(C.substitute(C.parse(source),'iszero',iszero),'sub',sub);
  const API={source,namedSource,closedSource:C.format(term)};
  root.LambdaNaturalCompare=API;if(typeof module!=='undefined'&&module.exports)module.exports=API;
})(typeof globalThis!=='undefined'?globalThis:window);
