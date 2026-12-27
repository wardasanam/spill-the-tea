const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const esbuild=require('esbuild');
const THREE=require('three');
const src=fs.readFileSync(require('path').join(__dirname,'../src/App.jsx'),'utf8');
const comp=src.slice(src.indexOf('function TouchMovePad('),src.indexOf('function Cafe3DCanvas('));
const handlers={},docHandlers={},cleanups=[];
const win={addEventListener:(k,fn)=>handlers[k]=fn,removeEventListener:(k)=>delete handlers[k]};
const doc={hidden:false,addEventListener:(k,fn)=>docHandlers[k]=fn,removeEventListener:(k)=>delete docHandlers[k]};
let captured=null,refs=[];
const node={getBoundingClientRect:()=>({left:10,top:600,width:116,height:116}),
 setPointerCapture:id=>captured=id,hasPointerCapture:id=>captured===id,releasePointerCapture:id=>{if(captured===id)captured=null;}};
const knob={style:{}};
const ctx={Math,window:win,document:doc,
 useRef(v){let r={current:v};refs.push(r);return r;},
 useEffect(fn){cleanups.push(fn());},
 React:{createElement(type,props,...children){return {type,props:props||{},children}}}};
vm.createContext(ctx);
vm.runInContext(esbuild.transformSync(comp+'\nthis.component=TouchMovePad;', {loader:'jsx',jsx:'transform'}).code,ctx);
const v={current:{x:0,y:0}},tree=ctx.component({vectorRef:v});
const pad=tree.children[0];pad.props.ref.current=node;
function findRef(n){ if(n?.props?.className==='stt-joystick-knob') return n.props.ref; for(const c of n?.children||[]){const result=findRef(c);if(result)return result;}}
findRef(pad).current=knob;
const e=(id,x,y,extra={})=>({pointerId:id,clientX:x,clientY:y,pointerType:'touch',isPrimary:false,button:0,currentTarget:node,cancelable:true,preventDefault(){},stopPropagation(){},...extra});
const press=pad.props.onPointerDown;
press(e(11,68,658));assert.equal(captured,11);assert.deepEqual(v.current,{x:0,y:0});
handlers.pointermove(e(11,68,610));assert.ok(v.current.y < -.99);assert.equal(v.current.x,0);
handlers.pointermove(e(22,400,320));assert.ok(v.current.y<-.99,'second thumb cannot steal joystick');
handlers.pointermove(e(11,101,691));assert.ok(v.current.x>.6 && v.current.y>.6);assert.ok(Math.abs(Math.hypot(v.current.x,v.current.y)-1)<1e-8);
handlers.pointermove(e(11,70,659));assert.deepEqual(v.current,{x:0,y:0});
handlers.pointerup(e(11,68,658));assert.equal(captured,null);assert.equal(knob.style.transform,'translate3d(0,0,0)');
press(e(33,105,658));assert.ok(v.current.x>.99);handlers.pointercancel(e(33,105,658));assert.deepEqual(v.current,{x:0,y:0});
press(e(44,30,658));assert.ok(v.current.x<-.99);handlers.blur();assert.deepEqual(v.current,{x:0,y:0});
cleanups[0]();
console.log('PASS actual joystick component: pointer ownership, forward/back/diagonal, deadzone, release, cancellation, blur and cleanup');
// Exercise the same camera code used in the scene with a non-primary second touch.
const start=src.indexOf('    const onPointerDown = (e) => {',src.indexOf('// Raycasting & Drag-to-Look'));
const end=src.indexOf('    const onPointerLeave',start);
const cameraCode=src.slice(start,end);
const cameraCtx={Math,performance:{now:()=>2000},stateRef:{current:{showIntro:false,overlayOpen:false,freeExplore:true}},touchMove:{current:{x:0,y:-1}},setHoveredNoteId(){},setHoveredStation(){},getPointer:e=>({rawX:e.clientX,rawY:e.clientY}),renderer:{domElement:{setPointerCapture(){},focus(){}}},onSceneTap(){throw Error('moving look should not be a tap')},moveKeys:{current:new Set()},clearKeys(){},document:{hidden:false}};
vm.createContext(cameraCtx);
vm.runInContext('let isDragging=false,dragDistance=0,activePointer=null,prevPointer={x:0,y:0},roamYaw=0,roamPitch=0,yawOffset=0,pitchOffset=0,lastTouchEnd=-1,wheelImpulse=0;'+cameraCode+'\nthis.api={onPointerDown,onPointerMove,onPointerUp,onPointerCancel,read:()=>({activePointer,roamYaw,roamPitch,isDragging})}',cameraCtx);
cameraCtx.api.onPointerDown(e(55,210,320));assert.equal(cameraCtx.api.read().activePointer,55);
cameraCtx.api.onPointerMove(e(55,310,345));assert.ok(cameraCtx.api.read().roamYaw<-.69);assert.ok(cameraCtx.api.read().roamPitch<-.13);
assert.equal(cameraCtx.touchMove.current.y,-1);
cameraCtx.api.onPointerUp(e(55,310,345));assert.equal(cameraCtx.api.read().activePointer,null);assert.equal(cameraCtx.api.read().isDragging,false);
console.log('PASS actual camera pointer logic: non-primary second finger rotates while joystick remains active; release resets');
// Use the actual collision/walking functions and validate that the free-space graph reaches all stations.
const collisionStart=src.indexOf('    const canWalk = (x,z) => {');
const collisionEnd=src.indexOf('    const onWheel',collisionStart);
const collisionCtx={Math,roamPosition:new THREE.Vector3(0,1.72,5.85)};
vm.createContext(collisionCtx);vm.runInContext(src.slice(collisionStart,collisionEnd)+'\nthis.canWalk=canWalk;this.walk=walk;',collisionCtx);
const {canWalk,walk,roamPosition}=collisionCtx;
for(let i=0;i<80;i++)walk(0,-.1);
assert.ok(roamPosition.z>2.42-0.01,'cannot cross central table');
walk(2.6,0);assert.ok(roamPosition.x>2.4,'can strafe around obstacle');
walk(0,-6);assert.ok(roamPosition.z<-3,'can walk behind central table');
const cell=.2;
const key=(x,z)=>Math.round(x/cell)+','+Math.round(z/cell);
let queue=[[0,5.8]],visited=new Set([key(0,5.8)]);
for(let i=0;i<queue.length;i++){const [x,z]=queue[i];for(const [dx,dz] of [[cell,0],[-cell,0],[0,cell],[0,-cell]]){const nx=Math.round((x+dx)/cell)*cell,nz=Math.round((z+dz)/cell)*cell,k=key(nx,nz);if(!visited.has(k)&&canWalk(nx,nz)){visited.add(k);queue.push([nx,nz])}}}
for(const [name,x,z] of [['wall',0,-4],['polls',-2.8,2.6],['tea counter',4,-1.2],['booth',3,3.2],['lounge',3.4,-4.2]])assert.ok(visited.has(key(x,z)),name+' unreachable');
console.log('PASS collision and route connectivity: cafe wall, polls, tea counter, booth and lounge reachable; '+visited.size+' connected cells');
