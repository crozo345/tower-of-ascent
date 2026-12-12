import * as T from 'three';

// Keep the shaft walls clear and concentrate the wayfinding at the starter ladder.
export function buildWindwardLobby(root:T.Group){
  const mat=new T.MeshStandardMaterial({color:0x13779a,roughness:.74});
  const gold=new T.MeshStandardMaterial({color:0xffcc54,roughness:.5});
  const rug=new T.PlaneGeometry(3.55,6.3).rotateX(-Math.PI/2);
  const lane=new T.Mesh(rug,mat);lane.position.set(0,.012,-8.7);root.add(lane);
  const trim=new T.PlaneGeometry(.078,6.3).rotateX(-Math.PI/2);
  for(const x of [-1.75,1.75]){const m=new T.Mesh(trim,gold);m.position.set(x,.021,-8.7);root.add(m);}
  const bar=new T.PlaneGeometry(1.08,.16).rotateX(-Math.PI/2);
  const arrows=new T.Group();root.add(arrows);
  for(const z of [-7.6,-9.3])for(const s of [-1,1]){
    const a=new T.Mesh(bar,gold);a.rotation.y=-s*.49;a.position.set(s*.44,.026,z);arrows.add(a);
  }
  return {update(t:number){arrows.position.z=.1*Math.sin(3*t)},dispose(){[mat,gold,rug,trim,bar].forEach(o=>o.dispose())}};
}
