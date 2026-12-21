// Execute Studio's original input handlers, swim and spin functions with a
// fixed clock, common first pose and no GPU or canvas. No replacement physics.
const fs=require("fs"),vm=require("vm"),path=require("path");
const base=path.resolve(__dirname,"../..");
const read=n=>fs.readFileSync(path.join(base,'dist',n+'.js'),'utf8');
const src=read('chumbii');
const between=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+1));
const wake=read("chumbii-wake").replaceAll('export ','');
const harness=`
 const water={feed(){},step(){}},dt=1/60;
 const pet={x:120,y:106,vx:5,vy:-2,age:0,phase:.8,roll:0,arms:[],period:2.95};
 let seed=initial; Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)>>>8)/16777216;
 const restRadius=18*1.47*(.82+.29*.8)*(.82+.33*Math.random());
 pet.r=restRadius;pet.angle=(Math.random()-.5)*1.62;pet.swim=Math.random();
 let rollSpeed=0,burstStart=-Infinity,lastBellTap=-Infinity,depth=.55,target=null,contact=null,glow=0,ring=null;
 const rainbowBurst=()=>null,performance={now:()=>pet.age*1000};
 const glass={setPointerCapture(){},getBoundingClientRect:()=>({left:0,top:0,width:240,height:240})},drawVolume=null;
 ${between('let lean =','  water.step([], dt);')}
 }
 ${between('function position(event)',"document.querySelector('#petCall')")}
 let held=false;
 for(let i=0;i<frames;i++){
   const [x,y,touch]=input[i];
   const type=touch?(held?'pointermove':'pointerdown'):'pointerup';
   if((touch||held) && !(held && touch && input[i-1][0]===x && input[i-1][1]===y))glass['on'+type]({type,button:0,pointerId:1,timeStamp:pet.age*1000,clientX:x,clientY:y});
   held=touch;
   step();step();
   output.push([pet.x,pet.y,pet.vx,pet.vy,pet.angle,pet.roll,rollSpeed,pet.spinPitch,pet.spinLight,depth,pet.swim,pet.period]);
 }
`;
for(const name of ['cw','ccw','drag','miss','hold','tap','swerve']){
 let input=[],output=[];
 for(let i=0;i<420;i++){
   const a=(name==='ccw'?-1:1)*(i-15)*.14;
   const x=Math.round(120+49*Math.cos(a)),y=Math.round(106+49*Math.sin(a));
   let p=[x,y,+(i>=15&&i<=(name==='miss'?45:60))];
   if(name==='drag')p=[Math.round(100+65*Math.sin(i/17)),75+i,+(i>=10&&i<=91)];
   if(name==='hold')p=[110,95,+(i>=11&&i<66)];
   if(name==='tap')p=[72,78,+(i>=9&&i<=11)];
   if(name==='swerve'){
     const a=Math.max(0,Math.min(1,(i-15)/48)),b=Math.max(0,Math.min(1,(i-63)/58));
     // Match the capture's nearest-even rounding at half pixels.
     const pixel=x=>x%2===.5?Math.floor(x):Math.round(x);
     p=[pixel(120+27*(1-Math.cos(Math.PI*a))-55*(1-Math.cos(Math.PI*b))),
        pixel(103+26*Math.sin(Math.PI*(a-b))),+(i>=15&&i<135)];
   }
   input.push(p);
 }
 vm.runInNewContext(wake+harness,{initial:0x7148,frames:input.length,input,output});
 fs.writeFileSync(name+'.input',input.map(p=>p.join(' ')).join('\n')+'\n');
 fs.writeFileSync(name+'.ref',output.map(p=>p.join(' ')).join('\n')+'\n');
}

// Exercise Studio's four independent stretch and bend springs with the
// same pressure pulses used in the native check. No renderer substitutions.
const folds=[];
vm.runInNewContext(wake+`
 const arms=Array.from({length:4},(_,i)=>createFrond(i));
 for(let frame=0;frame<600;frame++){
   const pressure={at:z=>frame%120<32?1.1-.25*z:0};
   for(const arm of arms){
     arm.advance(pressure,1/60);
     folds.push([arm.fold,arm.tipFold,arm.stretch,arm.bend]);
   }
 }`,{folds});
fs.writeFileSync('folds.ref',folds.map(a=>a.join(' ')).join('\n'));
