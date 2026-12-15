// 一整块弯曲的枫木，翼尖的漆带沿圆角延伸到背面。
export function createBoomerang(THREE) {
  const shape = new THREE.Shape();
  shape.moveTo(-.95, -.27);
  shape.quadraticCurveTo(-.62, .20, -.28, .53);
  shape.bezierCurveTo(-.12, .68, .12, .68, .28, .53);
  shape.quadraticCurveTo(.62, .20, .95, -.27);
  shape.bezierCurveTo(1.105, -.50, .89, -.68, .66, -.51);
  shape.lineTo(.16, -.096);
  shape.quadraticCurveTo(0, .045, -.16, -.096);
  shape.lineTo(-.66, -.51);
  shape.bezierCurveTo(-.89, -.68, -1.105, -.50, -.95, -.27);
  shape.closePath();
  const body = new THREE.ExtrudeGeometry(shape, {
    depth: .066, bevelSize: .078, bevelThickness: .082, bevelSegments: 6, curveSegments: 16,
  }).translate(0, 0, -.033);

  const paint = document.createElement('canvas');
  paint.width = paint.height = 256;
  const ctx = paint.getContext('2d');
  const wood = ctx.createLinearGradient(0, 38, 0, 200);
  wood.addColorStop(0, '#ffbd5a');
  wood.addColorStop(1, '#cc7527');
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, 256, 256);
  for (const side of [-1, 1]) {
    const band = ctx.createLinearGradient(128, 128, 128 + side * 64, 208);
    band.addColorStop(0, '#ffedc7');
    band.addColorStop(.66, '#ffedc7');
    band.addColorStop(.66, '#b33932');
    ctx.fillStyle = band;
    ctx.beginPath();
    ctx.moveTo(128, 199);
    ctx.lineTo(128 + side * 128, 96);
    ctx.lineTo(128 + side * 128, 256);
    ctx.lineTo(128, 256);
    ctx.fill();
  }
  const map = new THREE.CanvasTexture(paint);
  map.colorSpace = THREE.SRGBColorSpace;
  const { position, uv } = body.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / 2.3 + .5, position.getY(i) / 2.3 + .5);
  }
  return new THREE.Mesh(body, new THREE.MeshStandardMaterial({ map, roughness: .48 }));
}
