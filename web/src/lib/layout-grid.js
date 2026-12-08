import { messengerCameraKind, messengerCameraMinSide } from '../../../shared/layout.js';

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
  if(element.kind===messengerCameraKind){
    const min=messengerCameraMinSide(width,height);
    const current=element.w*width/100;
    const dirX=handle.includes('e')?1:handle.includes('w')?-1:0;
    const dirY=handle.includes('s')?1:handle.includes('n')?-1:0;
    // Grow/shrink from the dominant axis of the handle being dragged.
    const growth=dirX&&dirY
      ?(Math.abs(dx)>=Math.abs(dy)?dirX*dx:dirY*dy)
      :dirX?dirX*dx:dirY*dy;
    // The opposite edge stays anchored, so the square must fit from that anchor.
    const anchorX=dirX<0?(element.x+element.w)*width/100:element.x*width/100;
    const anchorY=dirY<0?(element.y+element.h)*height/100:element.y*height/100;
    const roomX=dirX<0?anchorX:width-anchorX;
    const roomY=dirY<0?anchorY:height-anchorY;
    const max=Math.min(roomX,roomY);
    const side=Math.max(min,Math.min(max,quantize(current+growth)));
    const next={w:side/width*100,h:side/height*100};
    if(dirX<0)next.x=((element.x+element.w)*width/100-side)/width*100;
    if(dirY<0)next.y=((element.y+element.h)*height/100-side)/height*100;
    return next;
  }
  const minW=5,minH=element.kind==='taskbar'?1:5;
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
