// 传声筒的双色纸杯和线性图标。
const paths={
back:'M10 5l-7 7 7 7M3 12h18', go:'M9 5l7 7-7 7',prev:'M10 4l-8 8 8 8M3 12h18',next:'M4 12h16m-7-7 7 7-7 7',x:'M5 5l14 14M5 19 19 5',
clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6.6V12l3.6 2', history:'M3 5v5h5m-5 0a9 9 0 1 1 1.6 7M12 7v5l3 2',
tune:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
dots:'M5 12h.05M12 12h.05M19 12h.05',
lock:'M6 10h12q1 0 1 1v9q0 1-1 1H6q-1 0-1-1v-9q0-1 1-1ZM8 10V7a4 4 0 1 1 8 0v3m-4 4v3',
pen:'m5 14 11-11q1.5-1.5 3 0l2 2q1 1.5-.5 3L10 18.5 4 20zM14 5l5 5M14 20h7',
chat:'M8.5 20l-5 1 1.6-4.3C-.7 9.9 5.8 3.2 12.5 3.2c5.4 0 9.6 3.7 9.2 8.9-.3 5.6-6.1 9.8-13.2 7.9ZM8.4 12v.2m3.7-.2v.2m3.7-.2v.2',
mail:'M4 4.5h16A2 2 0 0 1 22 6.5v11a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2ZM2.6 6l8 6q1.4 1 2.8 0l8-6',
list:'M7 3.5h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4v-10q0-4 4-4ZM8 2v4m8-4v4m-8 7 2.7 2.6L16 10',
up:'M4.5 11 12 3.5l7.5 7.5M12 4v16.5', check:'M4 12l5 5L20 6',clip:'M16 6 8 14a2.1 2.1 0 1 0 3 3l8.5-8.5a4 4 0 0 0-5.6-5.6L4.6 12.1a6 6 0 0 0 8.5 8.5l7-7',
wave:'M3 11v2M7.5 7v10M12 3v18m4.5-13v8m4.5-5v2',
book:'M12 6.3C9 3.7 4.4 4 2 5v14c3.3-1 6.7-1.3 10 1.2 3.3-2.5 6.7-2.2 10-1.2V5c-2.4-1-7-1.3-10 1.3v13.9',
moon:'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',note:'M6 3h12c2.2 0 3 1 3 3v12c0 2-.8 3-3 3H6q-3 0-3-3V6q0-3 3-3Zm2 6h8M8 14h5'
};
function ic(k,n=20){return '<svg aria-hidden="true" class="ic" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="'+(k=='dots'?3.5:1.8)+'"><path d="'+paths[k]+'"/></svg>'}
function pair(w){
 const cup=(x,y,r,a,b)=>'<g transform="translate('+x+' '+y+') rotate('+r+')"><path fill="'+a+'" d="M-6 0H6L4.1 10.8Q0 12-4.1 10.8Z"/><path fill="#fff" d="M-5.5 3Q0 4.4 5.5 3L5 5.6Q0 7-5 5.6Z"/><ellipse rx="6.6" ry="1.9" fill="'+a+'"/><ellipse rx="4.7" ry=".93" fill="'+b+'"/></g>';
 return '<svg aria-hidden="true" class="pair" width="'+w+'" height="'+w*.61+'" viewBox="0 0 52 32"><path d="M12 16C14 24 18 30 26 24C40 13 29 12 26 17C23 12 12 13 26 24C33 29 39 24 41 14" stroke="#344875" stroke-width="1.55" stroke-linecap="round" fill="none"/>'+cup(8,6,-20,'#ff6045','#ad2b17')+cup(44,4,19,'#406ceb','#19398f')+'</svg>'
}
paths.menu='M3 7h18M3 15.5h13';
paths.down='M4 8l8 8 8-8';
paths.plus='M3 12h18M12 3v18';
paths.cut='M6 3H3v5m15-5h3v5M3 16v5h4m10 0h4v-5M7 12h10';
paths.settings=paths.tune;
paths.undo='M4 11h10c5 0 7 2 7 5.5S18 22 14 22h-3M9 5 3 11l6 6';

const alias={activity:'wave',settings:'tune',help:'alert',edit:'pen',next:'go',right:'next',arrow:'next',x:'x',close:'x',bell:'clock',chev:'go',more:'dots'}
export const glyphs=[...Object.keys(paths),'fast','sun','alert','cup']
export function icon(name,size=20){
  const key=alias[name]||name
  if(key==='cup')return pair(size)
  if(!Object.hasOwn(paths,key))return '<span aria-hidden="true" class="ico i-'+(['fast','sun','alert'].includes(key)?key:'more')+'"></span>'
  return ic(key,size).replace('class="ic"','class="ic i-'+name+'"')
}
export const brand='<b class="brand identity">'+pair(44)+'传声筒</b>'
export const hero='<img class="poster" src="/assets/bay.png" width="1254" height="1254" alt="海湾两岸，纸杯间的线绕成一颗爱心">'
export const strip='<div class="cups">'+pair(68)+'</div>'
export const stamp='<span class="postage" aria-hidden="true"><svg viewBox="0 0 66 26" fill="none" stroke="#7798e5"><path d="M1 6Q9 0 17 6T33 6T49 6 M1 11Q9 5 17 11T33 11T49 11 M1 16Q9 10 17 16T33 16T49 16"/></svg></span>'
