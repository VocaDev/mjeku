export function check(v,msg='Kontrollo të dhënat ose statusin.',status=400){
 if(!v)throw Object.assign(new Error(msg),{safe:true,status})
}
export function text(s,max=100){check(typeof s==='string'&&s.trim()&&s.trim().length<=max);return s.trim()}
export function id(v){check(typeof v==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(v));return v}
