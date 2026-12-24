const paths={
back:'M10 5l-7 7 7 7M3 12h18', go:'M9 5l7 7-7 7',prev:'M10 4l-8 8 8 8M3 12h18',next:'M4 12h16m-7-7 7 7-7 7',x:'M5 5l14 14M5 19 19 5',
clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6.6V12l3.6 2', history:'M3 5v5h5m-5 0a9 9 0 1 1 1.6 7M12 7v5l3 2',
tune:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0m7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
dots:'M5 12h.05M12 12h.05M19 12h.05',
list:'M7 3.5h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4v-10q0-4 4-4ZM8 2v4m8-4v4m-8 7 2.7 2.6L16 10',
up:'M4.5 11 12 3.5l7.5 7.5M12 4v16.5', check:'M4 12l5 5L20 6',clip:'M16 6 8 14a2.1 2.1 0 1 0 3 3l8.5-8.5a4 4 0 0 0-5.6-5.6L4.6 12.1a6 6 0 0 0 8.5 8.5l7-7',
book:'M12 6.3C9 3.7 4.4 4 2 5v14c3.3-1 6.7-1.3 10 1.2 3.3-2.5 6.7-2.2 10-1.2V5c-2.4-1-7-1.3-10 1.3v13.9',
moon:'M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z',note:'M6 3h12c2.2 0 3 1 3 3v12c0 2-.8 3-3 3H6q-3 0-3-3V6q0-3 3-3Zm2 6h8M8 14h5'
};
function ic(k,n=20){return '<svg aria-hidden="true" class="ic" width="'+n+'" height="'+n+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="'+(k=='dots'?3.5:1.65)+'"><path d="'+paths[k]+'"/></svg>'}
paths.menu='M3 8h18M3 16h12';
paths.mail='M2 8Q2 5 5 5H19Q22 5 22 8V16Q22 19 19 19H5Q2 19 2 16ZM3 7L10.4 12.2Q12 13.2 13.6 12.2L21 7';
paths.pen='M4 20l1.4-5.3L16.6 3.5a2.8 2.8 0 0 1 4 4L9.3 18.7 4 20Zm10.8-14.5 4 4M13 20h7';
paths.listen='M5 11a7 7 0 1 1 13 3c-1 2-3 2-4 5-1 4-6 3-6 0M9 10a3 3 0 1 1 6 0c0 3-4 3-4 5';
paths.lock='M5 13q0-3 3-3h8q3 0 3 3v5q0 3-3 3H8q-3 0-3-3ZM8 10V7a4 4 0 0 1 8 0v3m-4 4v2';
paths.chat='M5 19c-2-2-3-4.2-3-7 0-5.2 4.2-9 10-9s10 3.8 10 9c0 5.1-4.2 9-10 9a11 11 0 0 1-4-.7L3 21ZM7 12q2 3 5 0t5 0';
paths.fast='M3 6l8 6-8 6V6Zm10 0 8 6-8 6V6Z';
paths.alert='M12 8v5m0 3v.2M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20';
paths.sun='M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10';
paths.down='M4 8l8 8 8-8';
paths.plus='M3 12h18M12 3v18';
paths.cut='M6 3H3v5m15-5h3v5M3 16v5h4m10 0h4v-5M7 12h10';
paths.settings=paths.tune;
paths.undo='M4 11h10c5 0 7 2 7 5.5S18 22 14 22h-3M9 5 3 11l6 6';

const alias={activity:'listen',settings:'tune',help:'alert',edit:'pen',next:'go',right:'next',arrow:'next',x:'x',close:'x',bell:'clock',chev:'go',more:'dots'}
export const glyphs=Object.keys(paths)
export function icon(name,size=20){
  const key=alias[name]||name
  if(!Object.hasOwn(paths,key))return ic('dots',size)
  return ic(key,size).replace('class="ic"','class="ic i-'+name+'"')
}
const image=(cls='paperHeart')=>'<img class="'+cls+'" src="/assets/talk-512.png?v=lift10" alt="" width="512" height="512" draggable="false">'
export const voiceHeart=image('voiceHeart')
export const mark=image('whisperMark')
export const brand='<b class="brand identity">'+mark+'传声筒</b>'
export const strip='<div class="loginArt">'+image()+'</div>'
export const thread=`<svg class="threadLine" viewBox="0 0 240 65" fill="currentColor" aria-hidden="true">
  <path d="M0 42C52 -8 83 12 128 35S209 67 240 18C217 67 172 62 125 40S54 5 0 42Z"/>
  <path opacity=".5" d="M0 47C94 -38 111 90 233 37C111 94 92 -33 0 47Z"/>
</svg>`
export const hero='<div class="whisperHero" role="img" aria-label="两句相向的悄悄话叠成一颗纸心"><div class="fold"><img class="paperHeart" src="/assets/logo.svg?v=lift10" width="1126" height="968" alt="" draggable="false"><svg viewBox="44 142 1126 968" aria-hidden="true"><path class="glance" pathLength="1" d="M180 765 C193 744.8 202.7 734.5 225 715 C270.1 675.5 328.8 647.7 385 628 C433.4 611.1 472.6 601.3 525 600 C586.3 598.5 588.2 608.4 645 607 C712.7 605.3 773.2 578.7 825 536 C867.2 501.2 916.7 443 918 388 C918.5 366.1 909.9 346.2 897 329 C881 307.7 867.9 301 845 294" stroke="#fffff4" stroke-width="8" stroke-linecap="round" fill="none"/></svg></div></div>'
export const stationery='<span class="stationery">'+image()+'</span>'
export const delivered='<span class="delivered">'+thread+'</span>'
