const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));

// Pointer deltas are logical canvas pixels, independent of preview zoom.
// `resize` accepts `true` (bottom-right, legacy), a handle such as `nw`/`n`/`se`
// or `top` (legacy alias for the top edge).
export function gridTransform(element,dx,dy,width,height,{resize=false,step=8,snap=true,lockAxis=false}={}) {
  if(lockAxis&&!resize){if(Math.abs(dx)>=Math.abs(dy))dy=0;else dx=0;}
  const quantize=value=>snap?Math.round(value/step)*step:value;
  const axis=(key,delta,size,min,max)=>{
    // Keep the untouched axis in place, even if it was initially off the grid.
    if(delta===0)return element[key];
    return clamp(quantize(element[key]*size/100+delta)*100/size,min,max);
  };
  const handle=resize===true?'se':resize==='top'?'n':resize;
  if(!handle)return {x:axis('x',dx,width,0,Math.min(99,100-element.w)),y:axis('y',dy,height,0,Math.min(99,100-element.h))};
  const minW=element.kind==='fill'?1:5,minH=(element.kind==='taskbar'||element.kind==='fill')?1:5;
  const movesW=handle.includes('w'),movesE=handle.includes('e'),movesN=handle.includes('n'),movesS=handle.includes('s');
  const rect={x:element.x,y:element.y,w:element.w,h:element.h};
  if(movesW){
    const right=element.x+element.w;
    const x=clamp(quantize(element.x*width/100+dx)*100/width,0,right-minW);
    rect.x=x;rect.w=right-x;
  }else if(movesE){
    rect.w=axis('w',dx,width,minW,100-element.x);
  }
  if(movesN){
    const bottom=element.y+element.h;
    const y=clamp(quantize(element.y*height/100+dy)*100/height,0,bottom-minH);
    rect.y=y;rect.h=bottom-y;
  }else if(movesS){
    rect.h=axis('h',dy,height,minH,100-element.y);
  }
  const next={};
  if(movesW){next.x=rect.x;next.w=rect.w;}else if(movesE)next.w=rect.w;
  if(movesN){next.y=rect.y;next.h=rect.h;}else if(movesS)next.h=rect.h;
  return next;
}
