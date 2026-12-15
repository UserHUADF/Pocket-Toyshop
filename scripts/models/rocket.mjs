// 机头朝 +X。四组尾翼与舷窗沿轴对称，滚转四分之一圈就能无缝循环。
export function createRocket(THREE) {
  const rocket = new THREE.Group();
  rocket.name = 'Maple Star';
  const grain = document.createElement('canvas');
  grain.width = grain.height = 256;
  const ctx = grain.getContext('2d');
  ctx.fillStyle = '#fffaf0';
  ctx.fillRect(0, 0, 256, 256);
  // 车制木件的纹理顺着轴线，圆周两侧重叠一条纹以隐藏接缝。
  for (let i = -1; i <= 64; i++) {
    ctx.strokeStyle = 'rgba(139,66,23,' + (.09 + .07 * Math.sin(i * 17)) + ')';
    ctx.lineWidth = 1.2 + .7 * Math.cos(i * 4);
    ctx.beginPath();
    const x = i * 4;
    const drift = 4 * Math.sin(i * Math.PI / 8);
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + drift, 70, x - 2 - drift, 150, x, 256);
    ctx.stroke();
  }
  const map = new THREE.CanvasTexture(grain);
  map.colorSpace = THREE.SRGBColorSpace;
  const finish = (color, roughness, metalness = 0, map = null) =>
    new THREE.MeshStandardMaterial({color, roughness, metalness, map});
  const maple = finish(0xffc879, .41, 0, map);
  const lacquer = finish(0xdf3628, .27, 0, map);
  const brass = finish(0xffb847, .27, .36);
  const bronze = finish(0x8c411c, .42, .18);
  const teal = finish(0x12958c, .31);
  const glass = finish(0x0b5666, .18, .12);
  const ivory = finish(0xffefac, .32);
  function part(parent, name, geometry, material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }
  function turn(name, material, profile) {
    const points = profile.map(([x,r]) => new THREE.Vector2(r,x));
    part(rocket, name, new THREE.LatheGeometry(points, 48), material).rotation.z = -Math.PI / 2;
  }
  turn('Body', maple, [
    [-.8,0],[-.8,.22],[-.76,.25],[-.63,.30],[-.43,.36],[-.26,.39],
    [-.14,.40],[.16,.40],[.31,.385],[.31,0]
  ]);
  turn('Nose', lacquer, [
    [.27,0],[.28,.41],[.39,.415],[.46,.401],[.54,.373],[.68,.31],
    [.81,.233],[.92,.159],[.964,.11],[.99,.064],[1,0]
  ]);
  turn('Ferrule shadow', bronze, [[.188,.39],[.20,.423],[.33,.43],[.37,.40]]);
  turn('Ferrule', brass, [[.202,.40],[.205,.43],[.231,.45],[.324,.45],[.35,.431],[.358,.406]]);
  turn('Tail hoop', brass, [[-.81,.2],[-.79,.27],[-.76,.285],[-.68,.295],[-.665,.28]]);
  turn('Bell', bronze, [[-1,.15],[-.98,.214],[-.93,.22],[-.84,.177],[-.78,.19]]);
  turn('Lip', brass, [[-.985,.14],[-1,.158],[-1,.21],[-.983,.23],[-.936,.23],[-.92,.211]]);
  turn('Throat', glass, [[-.998,0],[-.998,.175],[-.97,.18]]);

  const fin = new THREE.Shape();
  fin.moveTo(-.75,.2);
  fin.lineTo(-.874,.508);
  fin.quadraticCurveTo(-.918,.637,-.782,.60);
  fin.bezierCurveTo(-.54,.548,-.365,.43,-.285,.31);
  fin.lineTo(-.75,.2);
  const blade = new THREE.ExtrudeGeometry(fin, {
    depth:.083, bevelSize:.039, bevelThickness:.041, bevelSegments:5, curveSegments:10,
  });
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5, r = i % 2 ? .052 : .104;
    const x = Math.sin(a)*r, y = Math.cos(a)*r;
    if (!i) star.moveTo(x,y);
    else star.lineTo(x,y);
  }
  star.closePath();
  const side = new THREE.Group();
  part(side,'Fin',blade,teal).position.z = -.0415;
  part(side,'Bezel',new THREE.CylinderGeometry(.173,.198,.078,40).rotateX(Math.PI/2),bronze)
    .position.set(-.062,0,.377);
  part(side,'Port',new THREE.SphereGeometry(.154,32,16).scale(1,1,.38),glass)
    .position.set(-.062,0,.397);
  part(side,'Rim',new THREE.TorusGeometry(.159,.03,12,40),brass).position.set(-.062,0,.416);
  part(side,'Inlay',new THREE.ExtrudeGeometry(star, {
    depth:.012, bevelSize:.008, bevelThickness:.006, bevelSegments:2,
  }),ivory).position.set(-.062,0,.452);
  for (let i = 0; i < 4; i++) {
    const copy = side.clone();
    copy.rotation.x = i * Math.PI / 2;
    rocket.add(copy);
  }
  return rocket;
}
