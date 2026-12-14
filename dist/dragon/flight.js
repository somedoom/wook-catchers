import * as T from '../vendor/three.module.min.js';
import {V,basis,forward,radius,steps,length,smooth,clamp} from './form.js';

const sky=V(0,1,0);
const curve = new T.CatmullRomCurve3([
  [1.12,.43,2.96],[-1.11,-.72,3.4],[-2.9,-1.56,1],[-3.25,.19,-1.25],
  [-1.76,2.39,-2.62],[.92,2.86,-1.68],[3.18,1.16,.47],[2.53,-1.5,2.49],
  [.21,-2.86,1.1],[-2.53,-1.74,-.36],[-3.23,.36,-1.85],[-1.82,2.12,.38],
  [.78,2.40,2.49],[2.91,.91,1.25],[2.55,-1.65,-.45],[.38,-2.67,-1.53],
  [-2.69,-1.5,-.62],[-3.17,1.11,.64],[-.85,2.93,-.57],[1.84,2.53,-1.63],
  [3.35,.7,.26],[2.94,.02,2.1]
].map(p=>V(...p)),true);
curve.arcLengthDivisions=1000;
const period=curve.getLength();
const route=d=>curve.getPointAt(((d%period)+period)%period/period);

export class Flight {
  constructor(){
    this.path=[];
    this.phase=0;
    this.speed=1.8;
    this.age=0;
    this.held=false;
    this.touch=V();
    this.lastMove=0;
    this.lure=0;
    this.ripple=0;
    this.affection=0;
    this.orbit=0;
    this.turn=0;
    this.spin=1;
    this.previousAngle=0;
    this.sweep=0;
    this.samples=Array.from({length:steps+1},()=>({p:V(),q:new T.Quaternion(),shift:V(),old:V()}));
    for(let k=280;k>=0;k--){
      const d=-k*.071;
      const v=route(d+.05).sub(route(d-.05)).normalize();
      this.add(route(d),v,.1);
    }
    this.head=this.path[0].p.clone();
    this.dir=forward.clone().applyQuaternion(this.path[0].q);
    this.coil=0;
    this.pose();
  }
  add(p,dir,dt){
    const prior=this.path[0];
    const up=prior?sky.clone().applyQuaternion(prior.q):sky.clone();
    // Right the head gently after passing through a vertical turn.
    const desired=sky.clone().addScaledVector(dir,-dir.y);
    const roll=up.clone().cross(desired).dot(dir);
    const angle=Math.atan2(roll,up.dot(desired));
    up.applyAxisAngle(dir,angle*(1-Math.exp(-dt*1.68))*desired.length());
    const q=basis(dir,up);
    this.path.unshift({p:p.clone(),q});
    if(this.path.length>2 && this.path[0].p.distanceToSquared(this.path[2].p)<.065**2)
      this.path.splice(1,1);
    if(this.path.length>580)this.path.length=580;
  }
  pose(){
    const chain=this.path;
    let j=0,sum=0;
    let span=chain[0].p.distanceTo(chain[1].p);
    for(let i=0;i<=steps;i++){
      const d=length*i/steps;
      while(j+2<chain.length && sum+span<d){
        sum+=span;j++;
        span=chain[j].p.distanceTo(chain[j+1].p);
      }
      const u=clamp((d-sum)/Math.max(.00001,span));
      const s=this.samples[i];
      s.p.lerpVectors(chain[j].p,chain[j+1].p,u);
      s.q.slerpQuaternions(chain[j].q,chain[j+1].q,u);
      // Ascend past the older rings while coiling. This also gives the
      // tail space to peel away behind the shoulders during a reversal.
      s.p.z-=this.coil*smooth(0,steps,i)*3.82;
      s.old.copy(s.p);
      s.p.addScaledVector(s.shift,.967);
    }
    this.separate();
  }
  separate(){
    const points=this.samples;
    const delta=V(),normal=V(),next=V();
    const nose=points[0].p.clone().addScaledVector(this.dir,.98);
    for(let pass=0;pass<3;pass++){
      for(let i=-2;i<steps-16;i+=2){
        const leader=i<0?nose:points[i].p;
        const width=i<0 ? .55:radius(i/steps)+(i<13 ? .29:.07);
        for(let j=Math.max(17,i+16);j<=steps;j+=2){
          const p=points[j].p, gap=leader.distanceToSquared(p);
          if(gap>3.25)continue;
          const limit=width+radius(j/steps)+.18+.38*smooth(106,123,j);
          if(gap>=limit*limit)continue;
          delta.subVectors(p,leader);
          if(gap<.0001)delta.set(0,0,-1);
          delta.normalize().multiplyScalar(Math.min(.125,(limit-Math.sqrt(gap))*.68));
          const share=i<0?0:.38*smooth(0,26,i);
          p.addScaledVector(delta,1-share);
          if(share)points[i].p.addScaledVector(delta,-share);
        }
      }
      // Smooth over several scale rows so a contact cannot kink the spine.
      for(let i=1;i<=steps;i++){
        const s=points[i];
        s.shift.subVectors(s.p,s.old);
      }
      for(let j=0;j<2;j++)for(let i=1;i<steps;i++){
        const s=points[i];
        next.addVectors(points[i-1].shift,points[i+1].shift).multiplyScalar(.5);
        s.shift.lerp(next,.6);
        s.p.addVectors(s.old,s.shift);
      }
    }
    // Spread any sharp deflection over adjacent joints. Work on the
    // rendered pose only so the stored flight path keeps its arc length.
    for(let pass=0;pass<5;pass++){
      for(let i=1;i<steps;i++){
        const prev=points[i-1].p, p=points[i].p, after=points[i+1].p;
        delta.addVectors(prev,after).multiplyScalar(.5).sub(p);
        const weight=smooth(.004,.015,delta.length());
        p.addScaledVector(delta,.12+.51*weight);
      }
    }
    // Orient scales along the displaced tangent, keeping the original bank.
    for(let i=1;i<=steps;i++){
      const a=points[Math.max(0,i-2)],b=points[Math.min(steps,i+2)],s=points[i];

      delta.subVectors(a.p,b.p).normalize();
      normal.copy(sky).applyQuaternion(s.q);
      s.q.copy(basis(delta,normal));
    }
  }
  call(x=0,y=0,hold=false){
    const radius=Math.hypot(x,y);
    const f=Math.min(1,4.3/Math.max(radius,.01));
    this.touch.set(x*f,y*f,2.65);
    this.held=hold;
    this.orbit=0;
    this.lastMove=this.age;
    this.lure=3.1;
    this.ripple=1;
    this.sweep=0;this.previousAngle=null;
    this.spin=this.dir.x*y-this.dir.y*x>0?-1:1;
    this.affection=0;
  }
  move(x,y){
    const dx=x-this.touch.x,dy=y-this.touch.y;
    const speed=Math.hypot(dx,dy)/Math.max(.01,this.age-this.lastMove);
    if(Math.hypot(dx,dy)>.025)this.lastMove=this.age;
    this.touch.x=x;this.touch.y=y;
    const a=Math.atan2(y,x);
    if(this.previousAngle!==null && Math.hypot(x,y)>.86){
      const delta=a-this.previousAngle;
      this.sweep+=Math.atan2(Math.sin(delta),Math.cos(delta));
      if(Math.abs(this.sweep)>3.7){
        this.spin=Math.sign(this.sweep);
        this.orbit=3.55;
        this.sweep=0;
        this.ripple=1;
      }
    }
    this.previousAngle=a;
    // Compare on the pearl plane, even when the head is far away.
    const scale=(18-this.touch.z)/(18-this.head.z);
    if(speed<6 && Math.hypot(x-this.head.x*scale,y-this.head.y*scale)<1.45)this.affection=1;
  }
  release(){
    this.held=false;
    this.lure=Math.min(this.lure,1.65);
  }
  step(dt){
    this.age+=dt;
    this.lure=this.held?3.1:Math.max(0,this.lure-dt);
    this.orbit=Math.max(0,this.orbit-dt);
    this.ripple=Math.max(0,this.ripple-dt*.88);
    this.affection=Math.max(0,this.affection-dt*.42);
    const {head,dir,age:t}=this;
    const circling=this.orbit>0;
    const close=this.held && t-this.lastMove>.48;
    const interested=this.lure>0 || circling;
    this.coil+=((interested?1:0)-this.coil)*(1-Math.exp(-dt*1.52));
    const speed=circling?4.63:interested?
      (close?1.66:2.1)+smooth(1,4,this.touch.distanceTo(head))*1.7:
      1.72+.36*Math.sin(t*1.22);
    this.speed+=(speed-this.speed)*(1-Math.exp(-3*dt));
    let target;
    if(interested){
      const center=circling?V(0,0,1):this.touch.clone().multiplyScalar(close ? .50:.74);
      const a=Math.atan2(head.y-center.y,head.x-center.x)+this.spin*(circling ? .58:.71);
      const r=circling?2.55:close?1.81:.65;
      target=center.add(V(r*Math.cos(a),r*Math.sin(a),circling?1.42*Math.sin(2*a):.74*Math.cos(a)));
      this.rejoin=true;
    }else{
      if(this.rejoin){
        // Rejoin the nearest forward-going part of the route, preserving speed.
        let best=Infinity;
        for(let i=0;i<140;i++){
          const d=period*i/140,p=route(d);
          const score=p.distanceTo(head)+2*(1-route(d+.27).sub(p).normalize().dot(dir));
          if(score<best){best=score;this.phase=d;}
        }
        this.rejoin=false;
      }
      this.phase+=dt*this.speed;
      target=route(this.phase+1.12);
      target.add(V(.165*Math.sin(t*.85),.12*Math.cos(t*1.51),.17*Math.cos(t*.75)));
    }
    const aim=target.sub(head);
    // Let the tail pass behind the muzzle on a crossing. The steering
    // force is distributed along a short look-ahead, never a position snap.
    const ahead=head.clone().addScaledVector(dir,.93);
    for(let i=24;i<steps;i+=3){
      const away=ahead.clone().sub(this.samples[i].p);
      const gap=away.length();
      if(gap<1.48)aim.addScaledVector(away,(1.48-gap)*.37/(gap+.15));
    }
    const forecast=head.clone().addScaledVector(dir,1.46);
    const rim=Math.hypot(forecast.x,forecast.y);
    const bound=3.55-.16*Math.max(0,head.z);
    if(rim>bound && (interested||rim>3.8)){
      const inward=V(-forecast.x,-forecast.y,-.46).normalize();
      const bank=V(-forecast.y,forecast.x,0).normalize();
      const sign=bank.dot(dir)>0?1:-1;
      const deflect=inward.multiplyScalar(.74).addScaledVector(bank,sign*.78);
      aim.normalize().lerp(deflect,smooth(bound,bound+.87,rim));
    }

    if(Math.abs(head.z)>3.28)aim.z-=(head.z-Math.sign(head.z)*3.28)*2;
    if(aim.lengthSq()<.001)aim.copy(dir);
    aim.normalize();
    const axis=dir.clone().cross(aim);
    const maxTurn=this.speed/(interested?1.07:1.39);
    const turn=Math.min(maxTurn,dir.angleTo(aim)*3.7);
    dir.applyAxisAngle(axis.normalize(),dt*turn).normalize();
    this.turn+=(axis.z*turn-this.turn)*(1-Math.exp(-3.6*dt));
    head.addScaledVector(dir,this.speed*dt);
    this.add(head,dir,dt);this.pose();
  }
}
