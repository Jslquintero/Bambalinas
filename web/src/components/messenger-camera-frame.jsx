import { useId } from 'react';

const cameraPalettes={
  xp: {
    glass:['#b8e2f6','#c8d5dd','#b0c4d0','#b7d2e3'],
    edge:['#f6fcfe','#cfdee6','#7dc4d1','#32bdd4'],
    bevel:['#fff','#e5edf1','#d2e2eb'],
    outline:'#536e7d', inner:'#647078',
  },
  dark: {
    glass:['#303f59','#263248','#1b2537','#161e2d'],
    edge:['#7788a6','#526079','#3e4b63','#303f59'],
    bevel:['#667692','#46546e','#38445b'],
    outline:'#111824', inner:'#111824',
  },
  neon: {
    glass:['#522672','#3a2054','#19122b','#18294b'],
    edge:['#f2b7ff','#cf68ff','#a63df5','#658bff'],
    bevel:['#f2b7ff','#cf68ff','#658bff'],
    outline:'#8422ae', inner:'#170d26',
  },
  minimal: {
    glass:['#f0f1f4','#f0f1f4','#eceef2','#eceef2'],
    edge:['#fff','#fff','#e1e4e9','#e1e4e9'],
    bevel:['#fff','#fff','#f0f1f4'],
    outline:'#aeb3bb', inner:'#c7cbd2',
  },
  midnight: {
    glass:['#1b2a4a','#16233b','#0f1930','#0b1220'],
    edge:['#9dbdff','#4f8cff','#2e5fb8','#16233b'],
    bevel:['#7a9bdd','#3b5f9e','#1b2a4a'],
    outline:'#0b1220', inner:'#0b1220',
  },
  sunset: {
    glass:['#5b1f36','#42182a','#2f1120','#2a1220'],
    edge:['#ffc7b3','#ff7a59','#e0492b','#a12d4a'],
    bevel:['#ffb199','#ff7a59','#a12d4a'],
    outline:'#5b1f36', inner:'#2a1220',
  },
  ocean: {
    glass:['#0d4655','#0a3745','#082a33','#061f27'],
    edge:['#a5f3ff','#22b8cf','#128fa5','#0d4655'],
    bevel:['#7de4f4','#22b8cf','#0d4655'],
    outline:'#061f27', inner:'#082a33',
  },
  forest: {
    glass:['#1d4d33','#163d29','#0f2318','#0b1b12'],
    edge:['#b2f7cd','#4ade80','#22a35a','#1d4d33'],
    bevel:['#86efac','#4ade80','#1d4d33'],
    outline:'#0b1b12', inner:'#0f2318',
  },
  candy: {
    glass:['#ffd6e8','#ffe3ef','#fff0f7','#fff0f7'],
    edge:['#fff','#fbcfe8','#f472b6','#f472b6'],
    bevel:['#fff','#fbcfe8','#f9a8d4'],
    outline:'#f472b6', inner:'#fff0f7',
  },
  retro: {
    glass:['#dcc199','#e6d2b3','#f3e7cf','#f3e7cf'],
    edge:['#fff8ea','#e6cf9f','#c98a3c','#a86a24'],
    bevel:['#f6ead2','#dcc199','#c98a3c'],
    outline:'#a86a24', inner:'#f3e7cf',
  },
  aurora: {
    glass:['#123a4a','#0f2f3d','#0b2030','#0b1324'],
    edge:['#b6fff2','#5eead4','#a78bfa','#6d5bd0'],
    bevel:['#9ef7e8','#5eead4','#6d5bd0'],
    outline:'#0b1324', inner:'#0b1324',
  },
  synthwave: {
    glass:['#3b115e','#2a0d45','#1c0833','#140a2b'],
    edge:['#ffc2f4','#ff4fd8','#a21caf','#22d3ee'],
    bevel:['#ff9bea','#ff4fd8','#a21caf'],
    outline:'#3b115e', inner:'#140a2b',
  },
  pulse: {
    glass:['#0d3b22','#0a2e1b','#06120b','#06120b'],
    edge:['#b6ffd2','#39ff88','#16a34a','#0d3b22'],
    bevel:['#8affb9','#39ff88','#0d3b22'],
    outline:'#06120b', inner:'#06120b',
  },
  lava: {
    glass:['#4d1608','#3a0f05','#260903','#1e0a06'],
    edge:['#ffc7a3','#ff8a3d','#e03d00','#ff3d00'],
    bevel:['#ffb083','#ff8a3d','#e03d00'],
    outline:'#4d1608', inner:'#1e0a06',
  },
  custom: {
    glass:['#142b43','#142b43','#142b43','#142b43'],
    edge:['var(--accent, #7dd3fc)','var(--accent, #7dd3fc)','var(--accent, #7dd3fc)','var(--accent, #7dd3fc)'],
    bevel:['#d4edfa','#9db8cc','#678399'],
    outline:'#101c29', inner:'#101c29',
  },
};

function cameraPalette(theme) {
  if(theme?.startsWith('custom-'))return cameraPalettes.custom;
  return Object.hasOwn(cameraPalettes,theme)?cameraPalettes[theme]:cameraPalettes.xp;
}

export function messengerCameraDefaultColor(theme) {
  return cameraPalette(theme).glass[0];
}
const artSize=110;
const opening={x:7.5,y:7.5,width:95,height:95,rx:3};
const rimPath='M12 .5h86Q108.5 .5 109.5 12v86q0 11-11.5 11.5H12Q.5 109.5 .5 98V12Q.5 1 12 .5Z';
const loopColors=['#29dcdc','#658bff','#c381f4','#8cde72'];

export function MessengerCameraOpening({ element, width, height }) {
  return <rect {...opening} fill="black" transform={`translate(${element.x*width/100} ${element.y*height/100}) scale(${element.w*width/100/artSize} ${element.h*height/100/artSize})`}/>;
}

export function MessengerCameraFrame({ theme='xp', color, animated }) {
  const id=useId().replace(/[^a-zA-Z0-9_-]/g,'');
  const palette=cameraPalette(theme);
  const tint=color&&color!==palette.glass[0]
    ? [1,3,5].map(index=>Number.parseInt(color.slice(index,index+2),16))
    : null;
  const shade=(original,gray,amount)=>tint
    ? `rgb(${tint.map(channel=>Math.round(channel+(gray-channel)*amount)).join(',')})`
    : original;
  const trim=(original,gray,amount)=>theme==='xp'?shade(original,gray,amount):original;
  return <svg viewBox={`0 0 ${artSize} ${artSize}`} width="100%" height="100%" preserveAspectRatio="none" display="block" aria-hidden="true">
    <defs>
      <mask id={id+'-rim'} maskUnits="userSpaceOnUse" x="0" y="0" width={artSize} height={artSize}>
        <rect width={artSize} height={artSize} fill="white"/>
        <rect {...opening} fill="black"/>
      </mask>
      <linearGradient id={id+'-glass'} x2=".15" y2="1">
        <stop stopColor={shade(palette.glass[0],255,.32)}/>
        <stop offset=".51" stopColor={shade(palette.glass[1],255,.45)}/>
        <stop offset=".52" stopColor={shade(palette.glass[2],100,.14)}/>
        <stop offset="1" stopColor={shade(palette.glass[3],255,.18)}/>
      </linearGradient>
      <linearGradient id={id+'-edge'} x1="0" x2=".65" y2="1">
        <stop stopColor={trim(palette.edge[0],255,.92)}/>
        <stop offset=".39" stopColor={trim(palette.edge[1],255,.55)}/>
        <stop offset=".66" stopColor={trim(palette.edge[2],255,.14)}/>
        <stop offset="1" stopColor={trim(palette.edge[3],80,.12)}/>
      </linearGradient>
      <linearGradient id={id+'-bevel'} x1="0" x2=".7" y2="1">
        <stop stopColor={palette.bevel[0]}/>
        <stop offset=".58" stopColor={trim(palette.bevel[1],255,.78)}/>
        <stop offset="1" stopColor={trim(palette.bevel[2],255,.64)}/>
      </linearGradient>
    </defs>
    <path d={rimPath} fill={`url(#${id}-glass)`} mask={`url(#${id}-rim)`}/>
    {animated&&<g fill="none" strokeWidth="4.6" strokeLinecap="round" strokeOpacity=".8" mask={`url(#${id}-rim)`}>
      {loopColors.map((hue,index)=>{
        const offset=-index*25;
        // Each dash and gap add up to one normalized lap around the rim.
        return <rect key={hue} x="3.9" y="3.9" width="102.2" height="102.2" rx="8" pathLength="100" stroke={hue} strokeDasharray="24 76" strokeDashoffset={offset}>
          <animate attributeName="stroke-dashoffset" from={offset} to={offset-100} dur="4s" repeatCount="indefinite"/>
        </rect>;
      })}
    </g>}
    <path d={rimPath} fill="none" stroke={trim(palette.outline,52,.62)} strokeOpacity=".8"/>
    <rect x="1.5" y="1.5" width="107" height="107" rx="10" fill="none" stroke={`url(#${id}-edge)`}/>
    <rect x="5.8" y="5.8" width="98.4" height="98.4" rx="4.7" fill="none" stroke={`url(#${id}-bevel)`} strokeWidth="1.4"/>
    <rect x="7" y="7" width="96" height="96" rx="3.5" fill="none" stroke={trim(palette.inner,56,.58)}/>
  </svg>;
}
