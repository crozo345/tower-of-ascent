import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Bake the static scenery into vertex-coloured batches. No physics or shadow passes.
export function skyRealm(parent: T.Group) {
  const world = new T.Group();
  world.name = 'Windward Isles';
  parent.add(world);
  const material = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  const parts: T.BufferGeometry[] = [];
  const batches: T.BufferGeometry[] = [];
  const up = new T.Vector3(.38,.84,.4).normalize(), bounce = new T.Color(0x6396db);
  const gold='#ffb338', ivory='#fff2cc', navy='#325482', red='#ec5344';
  function add(base:T.BufferGeometry, x:number,y:number,z:number, color:string, tilt=0) {
    const g = base.index ? base.toNonIndexed() : base;
    if (base!==g) base.dispose();
    g.deleteAttribute('uv');
    g.rotateZ(tilt).translate(x,y,z);
    const normals=g.getAttribute('normal');
    const c=new T.Color(color), n=new T.Vector3(), tint=new T.Color();
    const values=new Float32Array(normals.count*3);
    for(let i=0;i<normals.count;i++) {
      const light=n.fromBufferAttribute(normals,i).dot(up);
      tint.copy(c).multiplyScalar(.69+.43*light).lerp(bounce,.16*(1-light));
      tint.toArray(values,i*3);
    }
    g.setAttribute('color',new T.BufferAttribute(values,3)); parts.push(g);
  }
  function bake(name:string) {
    const g=mergeGeometries(parts)!;
    parts.splice(0).forEach(p=>p.dispose()); batches.push(g);
    const m=new T.Mesh(g,material); m.name=name; world.add(m); return m;
  }
  function drum(x:number,y:number,z:number,top:number,bottom:number,h:number,c:string,sides=12){
    add(new T.CylinderGeometry(top,bottom,h,sides),x,y,z,c);
  }
  function cloud(x:number,y:number,z:number,s:number){
    for(let i=-3;i<=3;i++) {
      const r=(1.5-.25*Math.abs(i)+.31*Math.sin(i*5+x))*s;
      add(new T.SphereGeometry(r,10,7).scale(1,.84,1),x+i*s*.92,y+r*.48,z+i*s*.15,'#ffffff');
    }
  }
  function isle(x:number,y:number,z:number,r:number,windmill:boolean){
    drum(x,y-r*.7,z,r*.94,r*.34,r*1.17,'#826c81',9);
    drum(x,y-r*1.42,z,r*.38,.02,r*.48,'#595c85',9);
    drum(x,y-r*.16,z,r,r*.93,r*.22,'#cf905c');
    drum(x,y,z,r*.94,r*1.02,r*.17,'#88d858');
    for(let i=0;i<7;i++){
      const a=2.4*i, tx=x+Math.sin(a)*r*.72,tz=z+Math.cos(a)*r*.64;
      if(tz>z && Math.abs(tx-x)<r*.36)continue;
      const h=r*(.26+.13*(i%3));
      drum(tx,y+h*.32,tz,r*.035,r*.05,h*.65,'#905747',6);
      drum(tx,y+h*.86,tz,.01,h*.45,h,'#14867a',8);
      drum(tx,y+h*1.2,tz,.01,h*.36,h*.85,'#45bd7c',8);
    }
    for(let j=-2;j<=2;j++){
      const len=r*(1.6+.35*Math.cos(j*2));
      drum(x+j*r*.071,y-len*.5+r*.04,z+r*.985,r*.054,.03,len,j%2?'#99fafa':'#39cfef',6);
    }
    if(windmill){
      drum(x,y+.43*r,z,.19*r,.265*r,.76*r,ivory);
      drum(x,y+.96*r,z,0,.3*r,.37*r,red);
      for(let j=0;j<4;j++){
        const a=.47+j*Math.PI/2;
        add(new T.BoxGeometry(r*.109,r*.41,r*.035),x-Math.sin(a)*r*.236,y+r*(.724+Math.cos(a)*.236),z+.32*r,ivory,a);
      }
      add(new T.SphereGeometry(r*.07,8,6),x,y+r*.724,z+.35*r,gold);
    }
  }
  // A lantern-shaped crown and terraced floating foundation.
  drum(0,324,0,24,22,5,ivory,24); drum(0,327,0,25,25,2,gold,24);
  drum(0,330,0,22,25,4,navy,24);
  for(let j=0;j<12;j++){
    const a=j*Math.PI/6,x=Math.cos(a)*19,z=Math.sin(a)*19;
    drum(x,338,z,1.22,1.52,17,ivory,8);
    drum(x,347,z,1.92,1.92,2,gold,8);
  }
  drum(0,349,0,23,25,3,gold,24);drum(0,357,0,8,24,14,'#149db6',24);
  drum(0,365,0,8,10,2,gold,24);drum(0,373,0,0,8,16,navy);
  drum(0,384,0,.55,.78,14,gold,8);
  add(new T.BoxGeometry(15,7,.7),7.4,387,0,red);
  for(let f=0;f<=10;f++){
    const y=f*32;
    add(new T.CylinderGeometry(22.8,21.5,2.3,24,1,true),0,y,0,ivory);
    add(new T.CylinderGeometry(22.8,22.8,1,24,1,true),0,y+1.6,0,gold);
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4;
      drum(Math.cos(a)*20.8,y,Math.sin(a)*20.8,1.56,1.56,6,gold,6);
    }
  }
  isle(0,-10,0,54,false);
  drum(0,-5,0,26,32,8,ivory,24);
  drum(0,-8,0,32,33,2,gold,24);
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4,x=30*Math.cos(a),z=30*Math.sin(a);
    drum(x,-2,z,3.7,4.8,14,ivory,8);
    drum(x,5,z,4.7,4.7,1.6,gold,8);
    drum(x,10,z,.1,4.95,9,'#188aa4',8);
  }
  bake('Sunspire');
  for(let i=0;i<28;i++){
    const a=i*2.4, r=220+(i%4)*82;
    cloud(Math.cos(a)*r, -48+(i%5)*22,Math.sin(a)*r,22+i%7*3);
  }
  cloud(-195,274,-210,16);cloud(147,292,-168,14);cloud(-35,230,-326,10);
  cloud(116,125,-72,11);cloud(-92,142,-48,8);
  isle(94,146,36,25,true);isle(-96,207,-52,17,false);
  isle(162,237,-113,16,false);isle(-175,88,-123,40,true);
  isle(36,54,-102,18,false);isle(-145,32,86,32,false);
  const isles=bake('Drift');
  const balloons=[red,'#e78123','#ab62ce'].map((color,j)=>{
    for(let k=0;k<12;k++){
      const a=k*Math.PI/6;
      add(new T.SphereGeometry(8,3,9,a,Math.PI/6).scale(1,1.24,1),0,0,0,k%2?ivory:color);
    }
    drum(0,-9,0,4,2,4,color);drum(0,-11,0,2.3,2.3,.67,gold);
    for(const x of [-1.45,1.45])drum(x,-12.7,0,.116,.116,4,navy,5);
    drum(0,-15,0,2,1.56,2.4,'#a35932',8);drum(0,-14,0,2.15,2.15,.58,gold,8);
    return bake('Voyager '+j);
  });
  return {
    world,
    tick(t:number){
      isles.position.y=Math.sin(t*.19)*2;
      balloons.forEach((m,i)=>{
        m.position.set([72,-64,121][i]+Math.sin(t*.11+i)*7,[276,119,201][i]+5*Math.cos(.31*t+i),[35,65,0][i]);
        m.rotation.z=.06*Math.sin(t*.44+i); m.scale.setScalar([1.25,.8,.62][i]);
      });
    },
    dispose(){batches.forEach(g=>g.dispose());material.dispose();}
  };
}
