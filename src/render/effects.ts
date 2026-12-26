// Bake small transparent sprites once per scene instead of clipping hundreds of paths per frame.
export type EffectKey = 'fx:halo' | 'fx:ring' | 'fx:flash' | 'fx:trail' | 'fx:shadow' | 'fx:fence'
  | 'fx:focus' | 'fx:pair' | 'fx:hammer' | 'fx:arrow' | 'fx:exit' | 'fx:dial' | 'fx:hub' | 'fx:glimmer'
  | `fx:lamp:${string}` | `fx:petal:${string}`
  | 'fx:smoke' | 'fx:wave' | 'fx:twinkle' | `fx:chip:${string}` | `fx:dot:${string}` | `fx:ice:${string}`;

export function bakeEffect(key: EffectKey): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const size = key === 'fx:wave' || key === 'fx:dial' ? 384 : key === 'fx:ring' || key === 'fx:trail' ? 192 : 96;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 2, size / 2);
  const [, kind, color] = key.split(':');
  const radial = (...stops: [number, string][]) => {
    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [stop, shade] of stops) gradient.addColorStop(stop, shade);
    ctx.fillStyle = gradient;
    ctx.fillRect(-1, -1, 2, 2);
  };
  if (kind === 'halo') radial([0, '#fffcd3'], [.56, '#ffe397'], [1, '#ffde7500']);
  if (kind === 'lamp') radial([0, '#fffce4'], [.23, '#fffde8'], [.31, color], [.45, color + '88'], [1, color + '00']);
  if (kind === 'focus' || kind === 'hammer' || kind === 'pair') {
    ctx.fillStyle = kind === 'pair' ? '#51ffe826' : kind === 'hammer' ? '#ff80545c' : '#fff6ba39';
    ctx.strokeStyle = kind === 'pair' ? '#72ffef' : kind === 'hammer' ? '#ff9773' : '#ffe58f';
    ctx.lineWidth = .12;
    ctx.beginPath();
    ctx.roundRect(-.92, -.92, 1.84, 1.84, .32);
    ctx.fill();
    ctx.stroke();
  }
  if (kind === 'arrow' || kind === 'exit') {
    const arrow = new Path2D(kind === 'arrow' ? 'M-.61 0H.58M.12 -.48L.62 0 .12 .48' : 'M-.74 -.35L0 .4 .74 -.35Z');
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.lineWidth = kind === 'arrow' ? .58 : .3;
    ctx.strokeStyle = '#713915';
    ctx.stroke(arrow);
    ctx.lineWidth = .28;
    ctx.fillStyle = '#ffce4e';
    ctx.strokeStyle = '#ffface';
    if (kind === 'arrow') ctx.stroke(arrow);
    else ctx.fill(arrow);
  }
  if (kind === 'hub') {
    radial([0, '#133638'], [.53, '#122026'], [.57, '#ffe488'], [.68, '#bf6529'], [.73, '#5b2b13'], [1, '#38150400']);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.fillStyle = i < 4 ? '#ca812b' : '#ffdf83';
      ctx.strokeStyle = '#72360e';
      ctx.lineWidth = .04;
      ctx.beginPath();
      ctx.roundRect(-.106, -.815, .212, .187, .035);
      ctx.stroke();
      ctx.fill();
    }
  }
  if (kind === 'dial') {
    const bevel = ctx.createLinearGradient(-1, -.9, 1, .8);
    ['#ffeba1', '#b86920', '#fff5ac', '#bd7726', '#ffdc69'].forEach((shade, i) => bevel.addColorStop(i / 4, shade));
    ctx.beginPath();
    ctx.roundRect(-.91, -.91, 1.82, 1.82, .31);
    ctx.fillStyle = '#ad5d252d';
    ctx.fill();
    ctx.strokeStyle = '#582f1e';
    ctx.lineWidth = .128;
    ctx.stroke();
    ctx.strokeStyle = bevel;
    ctx.lineWidth = .076;
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      for (const x of [-.62, -.47, -.32, .32, .47, .62]) {
        ctx.fillStyle = bevel;
        ctx.fillRect(x - .04, -.987, .08, .065);
      }
      const a = new Path2D('M-.138 -.994L.142 -.907 -.138 -.792Z');
      ctx.strokeStyle = '#67320c';
      ctx.lineWidth = .032;
      ctx.stroke(a);
      ctx.fillStyle = '#fff1a6';
      ctx.fill(a);
    }
  }
  if (kind === 'glimmer') {
    radial([0, '#fffceb'], [.21, '#ffe69ebe'], [1, '#feb24200']);
    ctx.fillStyle = '#fffde9';
    ctx.fill(new Path2D('M0 -1Q.06 -.14 .81 0Q.06 .1 0 1Q-.08 .09 -.81 0Q-.05 -.1 0 -1Z'));
  }
  if (kind === 'petal') {
    const gradient = ctx.createLinearGradient(0, -1, 0, 1);
    gradient.addColorStop(0, color + '00');
    gradient.addColorStop(.54, color);
    gradient.addColorStop(.95, '#fffbe8');
    ctx.fillStyle = gradient;
    ctx.fill(new Path2D('M0 -1Q.93 .14 0 1Q-.93 .14 0 -1'));
  }
  if (kind === 'shadow') radial([0, '#3a1b25ac'], [.51, '#421e2978'], [1, '#421e2900']);
  if (kind === 'smoke') radial([0, '#fffceaed'], [.56, '#ffe2ac8c'], [1, '#ffcf8200']);
  if (kind === 'fence') {
    // 以 46px 单格为基准绘制，随棋盘等比缩放。
    ctx.scale(1 / 23, 1 / 23);
    ctx.fillStyle = '#8A5A32';
    ctx.fillRect(-3, -19, 6, 38);
    for (const y of [-19, 19]) {
      ctx.beginPath();
      ctx.arc(0, y, 4, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.fillStyle = '#F1DDBA';
    ctx.fillRect(-2, -15, 1, 30);
  }
  if (kind === 'wave') {
    radial([0, '#e46e1800'], [.6, '#ff9f140e'], [.85, '#ffaf2c94'], [.96, '#fffacaf5'], [1, '#ffe29400']);
  }
  if (kind === 'twinkle' || kind === 'flash') {
    radial([0, '#fffbe5'], [.32, '#fff2a0c9'], [.73, '#ffbd484d'], [1, '#ffa13100']);
    ctx.fillStyle = '#fffde5';
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-.24, -.17);
      ctx.quadraticCurveTo(-.08, -.21, 0, -.98);
      ctx.quadraticCurveTo(.08, -.21, .24, -.17);
      ctx.lineTo(0, .12);
      ctx.fill();
    }
    if (kind === 'flash') radial([0, '#fff'], [.31, '#fffbd4'], [.55, '#fff9bb00'], [1, '#fff0a900']);
  }
  if (kind === 'ring') {
    radial([0, '#ffac4600'], [.50, '#ffd07400'], [.62, '#ffcd6f9c'], [.665, '#fff7cee0'], [.7, '#fff5c400'], [1, '#ffe9a200']);
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      const length = [.98, .74, .86][i % 3];
      ctx.fillStyle = i % 2 ? '#ffca67' : '#fffde1';
      ctx.beginPath();
      ctx.moveTo(-.04, -.52);
      ctx.quadraticCurveTo(-.02, -.78, .06, -length);
      ctx.lineTo(.045, -.60);
      ctx.lineTo(0, -.47);
      ctx.fill();
    }
  }
  if (kind === 'trail') {
    // Two tapering tongues and a hot core. The right edge attaches to the nozzle.
    const tail = ctx.createLinearGradient(-1, 0, 1, 0);
    tail.addColorStop(0, '#ff683400');
    tail.addColorStop(.35, '#ff75356b');
    tail.addColorStop(.75, '#ffbd36f5');
    tail.addColorStop(1, '#fff8bf');
    ctx.fillStyle = tail;
    ctx.fill(new Path2D('M1 -.54 Q.48 -.6 -.88 -.32 L.15 -.22 L-1 .09 L.14 .26 L-.74 .52 Q.5 .39 1 .6Z'));
    ctx.fillStyle = '#ffed87';
    ctx.fill(new Path2D('M1 -.4 Q.76 -.46 -.25 -.01 Q.72 .55 1 .4Z'));
    ctx.fillStyle = '#ffffe7';
    ctx.fill(new Path2D('M1 -.24 Q.78 -.24 .23 .02 Q.77 .29 1 .21Z'));
  }
  if (kind === 'chip' || kind === 'ice') {
    ctx.fillStyle = color;
    ctx.beginPath();
    if (kind === 'chip') {
      ctx.moveTo(-.88, -.5);
      ctx.lineTo(.54, -.72);
      ctx.quadraticCurveTo(1.08, -.32, .71, .46);
      ctx.lineTo(-.55, .76);
    } else {
      ctx.moveTo(0, -.98);
      ctx.lineTo(.74, 0);
      ctx.lineTo(0, .98);
      ctx.lineTo(-.74, 0);
    }
    ctx.closePath();
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = '#55243370';
    ctx.fill(new Path2D('M-1 .47 L1 .05 V1 H-1Z'));
    ctx.fillStyle = '#fff9cba3';
    ctx.fill(new Path2D('M-1 -.13 L1 -.6 V-1 H-1Z'));
  }
  if (kind === 'dot') radial([0, '#fff8da'], [.48, color], [.82, color], [1, '#fffffd00']);
  return canvas;
}
