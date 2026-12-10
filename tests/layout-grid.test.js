import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gridTransform} from '../web/src/lib/layout-grid.js';
import {messengerCameraDimensions,messengerCameraKind} from '../shared/layout.js';

test('grid snaps logical pixels, preserves untouched axes and supports fine adjustments',()=>{
  const e={x:5,y:5,w:40,h:25,kind:'frame'};
  const moved=gridTransform(e,15,0,1080,1920);
  assert.equal(moved.x*1080/100,72);
  assert.equal(moved.y,5);
  const free=gridTransform(e,15,0,1080,1920,{snap:false});
  assert.equal(free.x*1080/100,69);
  const locked=gridTransform(e,15,5,1080,1920,{lockAxis:true});
  assert.deepEqual(locked,moved);
  const fine=gridTransform(e,1,0,1440,1440,{snap:false});
  assert.equal(fine.x*1440/100,73);
});

test('grid resizing and movement respect canvas bounds at custom resolutions',()=>{
  const e={x:60,y:50,w:40,h:25,kind:'frame'};
  assert.deepEqual(gridTransform(e,5000,-5000,1440,2560),{x:60,y:0});
  assert.deepEqual(gridTransform(e,5000,-5000,1440,2560,{resize:true}),{w:40,h:5});
  const resized=gridTransform({...e,x:0},17,17,1440,2560,{resize:true,step:16});
  assert.ok(Math.abs(resized.w*1440/100-592)<1e-8);
  assert.equal(resized.h*2560/100,656);
});

test('Messenger camera resizes freely on each axis like a window and stays in bounds',()=>{
  const width=1080,height=1920;
  const element={kind:messengerCameraKind,x:50,y:50,...messengerCameraDimensions(432,width,height)};
  const frame={...element,kind:'frame'};
  for(const resize of ['w','e','n','s','nw','ne','sw','se']){
    assert.deepEqual(
      gridTransform(element,40,-60,width,height,{resize,snap:false}),
      gridTransform(frame,40,-60,width,height,{resize,snap:false}),
      `The ${resize} handle must behave like a window`,
    );
  }
  const wider=gridTransform(element,100,0,width,height,{resize:'e',snap:false});
  assert.ok(Math.abs(wider.w-(element.w+100/width*100))<1e-9);
  const taller=gridTransform(element,0,100,width,height,{resize:'s',snap:false});
  assert.ok(Math.abs(taller.h-(element.h+100/height*100))<1e-9);
  assert.equal(gridTransform(element,4000,0,width,height,{resize:'e'}).w,50);
  assert.equal(gridTransform(element,0,4000,width,height,{resize:'s'}).h,50);
});

test('shape handles resize down to thin dividers while windows keep their minimum',()=>{
  const shape={kind:'fill',x:20,y:20,w:40,h:30};
  assert.deepEqual(gridTransform(shape,-1000,0,1000,1000,{resize:'e',snap:false}),{w:1});
  assert.deepEqual(gridTransform(shape,0,-1000,1000,1000,{resize:'s',snap:false}),{h:1});
  assert.equal(gridTransform({...shape,kind:'frame'},-1000,0,1000,1000,{resize:'e',snap:false}).w,5);
  assert.equal(gridTransform({...shape,kind:'frame'},0,-1000,1000,1000,{resize:'s',snap:false}).h,5);
});
test('top taskbar handle resizes a docked bar without moving its bottom or sides',()=>{
  const bar={kind:'taskbar',x:0,y:96,w:100,h:4};
  assert.deepEqual(gridTransform(bar,50,-40,1200,1000,{resize:'top'}),{y:92,h:8});
  assert.deepEqual(gridTransform(bar,0,100,1200,1000,{resize:'top'}),{y:99,h:1});
});

test('every edge and corner handle resizes while keeping the opposite edge anchored',()=>{
  const e={x:20,y:20,w:40,h:30,kind:'frame'};
  assert.deepEqual(gridTransform(e,100,0,1000,1000,{resize:'e',snap:false}),{w:50});
  assert.deepEqual(gridTransform(e,-100,0,1000,1000,{resize:'w',snap:false}),{x:10,w:50});
  assert.deepEqual(gridTransform(e,0,100,1000,1000,{resize:'s',snap:false}),{h:40});
  assert.deepEqual(gridTransform(e,0,-100,1000,1000,{resize:'n',snap:false}),{y:10,h:40});
  assert.deepEqual(gridTransform(e,100,100,1000,1000,{resize:'se',snap:false}),{w:50,h:40});
  assert.deepEqual(gridTransform(e,-100,-100,1000,1000,{resize:'nw',snap:false}),{x:10,w:50,y:10,h:40});
  assert.deepEqual(gridTransform(e,100,-100,1000,1000,{resize:'ne',snap:false}),{w:50,y:10,h:40});
  assert.deepEqual(gridTransform(e,-100,100,1000,1000,{resize:'sw',snap:false}),{x:10,w:50,h:40});
});
