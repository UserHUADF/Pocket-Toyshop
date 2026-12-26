const fs = require('node:fs')
const { join } = require('node:path')
const { createRequire } = require('node:module')
const assert = require('node:assert/strict')
const root = process.cwd()
const project = createRequire(join(root,'package.json'))
const esbuild = createRequire(project.resolve('vite'))('esbuild')
const cases = [
 ['炸弹 + 火箭', '同时清除三行和三列', 'bomb', 'rocket_h'],
 ['双回旋镖', '两枚交换，三枚回旋镖分别飞向木箱', 'copter', 'copter'],
 ['回旋镖 + 炸弹', '命中木箱，在落点引爆炸弹', 'copter', 'bomb'],
 ['回旋镖 + 火箭', '命中木箱，在落点发射火箭', 'copter', 'rocket_h'],
 ['双迪斯科球', '两球相遇，旋转的彩色激光扫过整个棋盘', 'rainbow', 'rainbow'],
 ['双炸弹', '清除中心周围 7 × 7 的区域', 'bomb', 'bomb'],
 ['双火箭', '横向与纵向同时发射', 'rocket_h', 'rocket_v'],
 ['迪斯科球 + 火箭', '同色木片全部变成火箭，同时发射', 'rainbow', 'rocket_h'],
 ['迪斯科球 + 炸弹', '同色木片全部变成炸弹，同时引爆', 'rainbow', 'bomb'],
 ['迪斯科球 + 回旋镖', '同色木片全部变成回旋镖，同时飞出', 'rainbow', 'copter'],
 ['合成回旋镖', '四个红方块拼成 2 × 2，再轻点回旋镖', 'copter'],
 ['木槌 · 单格', '挥落木槌，敲击单个木箱', 'hammer'],
 ['滚筒 · 整行', '从左向右刷过一整行', 'row'],
 ['砝码 · 整列', '从上向下清除一整列', 'column'],
 ['陀螺 · 重排', '陀螺旋转，带动棋子重新排列', 'shuffle'],
 ['普通消除', '红方块向下交换，消去一组三连', 'animal:0'],
 ['铺浅色木地板', '火箭扫过木地板，沿整行铺开', 'carpet'],
 ['回旋镖 · 单格命中', '越过木片，只击中右上方的木箱一次', 'copter'],
 ['迪斯科球 · 单点', '旋转发射激光，依次清除同色木片', 'rainbow'],
 ['超级迪斯科球 · 指定颜色', '与相邻木片交换，清除指定颜色', 'super_rainbow'],
 ['七格阶梯 · 合成彩球', '红方块向右滑，接通七格阶梯，合成迪斯科球', 'rainbow'],
]
const data = {exports:{}}
new Function('module',bundle(`
import { LEVELS } from './src/levels/levels'
import { shapeLevel } from './src/levels/shape'
export const comboLevel={id:5,name:'木制道具',rows:8,cols:8,colors:[0,1,2,3,4],moves:20,
 layout:['##....##','#......#','........','........','........','........','#......#','##....##']}
export const planeLevel=shapeLevel(LEVELS[6],232)`,'node'))(data)
const scenes = `
import { initLevel, performSwap, performTapPower, useLineTool, useHammerTool, useShuffleTool } from './src/core/engine'
const comboLevel = ${JSON.stringify(data.exports.comboLevel)}
const planeLevel = ${JSON.stringify(data.exports.planeLevel)}
const cases = ${JSON.stringify(cases)}
function prepare(index) {
 const [title,detail,first,second] = cases[index]
 if(index===20) {
   const a={r:3,c:2},b={r:3,c:3}
   const presetPieces=[[2,2],[2,3],[3,2],[3,4],[4,4],[4,5],[5,5]].map(([r,c])=>({r,c,kind:'animal',color:0}))
   const state=initLevel({...comboLevel,presetPieces,goals:[{type:'animal',color:0,target:12}]},{seed:3254})
   return {title,detail,first,stairs:true,state,a,b,act:()=>performSwap(state,a,b)}
 }
 if(index>=15 && index<=17) {
   const match=index===15
   const a=match?{r:2,c:3}:index===16?{r:3,c:3}:{r:5,c:1}
   const b=match?{r:3,c:3}:a
   const setup=match?{
     goals:[{type:'animal',color:0,target:10}],
     presetPieces:[[3,2,0],[3,3,1],[3,4,0],[2,3,0]].map(([r,c,color])=>({r,c,color,kind:'animal'}))
   }:index===16?{
     goals:[{type:'carpet',target:0}],carpet:[1,2,3,4,5,6].map(r=>({r,c:3})),
     presetPieces:[{...a,kind:'power',power:'rocket_h'}]
   }:{
     goals:[{type:'crate',target:0}],crates:[{r:2,c:6,hp:2}],
     presetPieces:[{...a,kind:'power',power:'copter'}]
   }
   const state=initLevel({...comboLevel,...setup},{seed:match?3:1})
   const act=()=>match?performSwap(state,a,b):performTapPower(state,a)
   return {title,detail,first,state,a,b,act}
 }
 const plane = first==='copter' && !second
 const ball = first==='rainbow' || first==='super_rainbow'
 const tool = second || plane || ball ? undefined : first
 const a = plane ? {r:6,c:5} : tool ? {r:1,c:2} : {r:3,c:3}
 const b = plane ? {r:6,c:6} : tool ? a : {r:3,c:4}
 const level = plane ? planeLevel : {
   ...comboLevel,
   crates:[[1,2],[1,5],[6,1],[6,6]].map(([r,c])=>({r,c,hp:2})),
   goals:[{type:'crate',target:0}],
   presetPieces: tool ? [] : [{...a,kind:'power',power:first},...(second?[{...b,kind:'power',power:second}]:[])]
 }
 const state=initLevel(level,{seed:plane ? 232 : 308})
 const act=()=>ball&&!second&&first==='rainbow'?performTapPower(state,a):tool==='hammer'?useHammerTool(state,a):tool==='shuffle'?useShuffleTool(state):tool?useLineTool(state,a,tool==='row'?'h':'v'):performSwap(state,a,b)
 return {title,detail,first,second,plane,tool,state,a,b,act}
}
const planeLanding={r:7,c:6}
const tapPlane=state=>performTapPower(state,planeLanding)
`
function bundle(contents,platform) {
 return esbuild.buildSync({stdin:{contents,resolveDir:root,loader:'ts'},platform,
 alias:{phaser:'phaser/dist/phaser.esm.js'},
 format:platform==='node'?'cjs':'iife',minify:true,charset:'utf8',target:'es2020',bundle:true,
 loader:{'.webp':'dataurl','.wav':'dataurl'},write:false,legalComments:'none'}).outputFiles[0].text
}
const checked = {exports:{}}
new Function('module',bundle(scenes+';export {prepare,tapPlane}','node'))(checked)
for(let i=0;i<cases.length;i++) {
 const scene=checked.exports.prepare(i)
 const pieces=scene.state.grid.flat().filter(c=>c.piece?.kind==='animal'&&!c.overlay).map(c=>c.piece.color)
 const result=scene.act()
 assert(result.valid && result.status!=='lost',scene.title)
 if(scene.second) assert(result.events.some(e=>e.type==='combo_merge'))
 if(i===1) assert.equal(result.events.find(e=>e.type==='copter_launch').flights.length,3)
 if(i>=7 && i<=9) {
   const zaps=result.events.filter(e=>e.type==='rainbow_zap')
   assert.equal(zaps.length,1)
   const count=pieces.filter(color=>color===zaps[0].targetColor).length
   assert(count>9)
   assert.equal(zaps[0].createdPowers.length,count)
 }
 if(scene.plane) {
   const merge=result.events.find(e=>e.type==='match_merge')
   assert(merge.created.power==='copter' && merge.color===0 && merge.cells.length===4)
   assert.equal(new Set(merge.cells.map(p=>p.r)).size,2)
   assert.equal(new Set(merge.cells.map(p=>p.c)).size,2)
   const flight=checked.exports.tapPlane(scene.state)
   assert(flight.valid && flight.events.some(e=>e.type==='copter_launch'))
 }
 if(scene.stairs) {
   const merge=result.events.find(e=>e.type==='match_merge')
   assert(merge.created.power==='rainbow' && merge.color===0 && merge.cells.length===7)
   assert.deepEqual(merge.target,scene.b)
   assert.equal(result.scoreGained,105)
 }
 if(i===18 || i===19) {
   const zaps=result.events.filter(e=>e.type==='rainbow_zap')
   assert.equal(zaps.length,1)
   assert(zaps[0].targets.length && !zaps[0].createdPowers)
   assert.equal(zaps[0].superMode,i===19)
 }
 if(i>=15 && i<=17) {
   const hits=result.events.filter(e=>e.type==='damage').flatMap(e=>e.hits)
   if(i===15) assert(hits.length===3 && hits.every(h=>h.piece?.color===0) && result.scoreGained===45)
   if(i===16) {
     const spread=result.events.find(e=>e.type==='carpet_spread')
     assert.equal(spread.cells.length,7)
     assert(scene.state.grid[3].every(cell=>cell.underlay?.type==='carpet'))
   }
   if(i===17) {
     const flights=result.events.find(e=>e.type==='copter_launch').flights
     assert.equal(flights.length,1)
     assert.deepEqual(flights[0].from,{r:5,c:1})
     assert.deepEqual(flights[0].to,{r:2,c:6})
     assert.equal(hits.length,1)
     assert.deepEqual(hits[0].pos,flights[0].to)
     assert.equal(hits[0].remainingHp,1)
   }
 }
}
const code = bundle(scenes+`
import { GameBoard } from './src/render/playScene'
import { loadToys, getSpriteDataUrl } from './src/render/sprites'
import { sfx } from './src/audio/sfx'
const el=id=>document.getElementById(id)
const choose=el('choose'),stage=el('stage'),icons=el('icons'),detail=el('detail')
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
let controller,board
async function play() {
 controller?.abort()
 board?.destroy()
 controller=new AbortController()
 const signal=controller.signal
 if (sfx.isEnabled()) { sfx.setEnabled(false); sfx.setEnabled(true) }
 const scene=prepare(+choose.value)
 const {title,first,second,plane,stairs,tool,state,a,b,act}=scene
 detail.textContent=scene.detail
 icons.replaceChildren()
 for(const key of [first,second].filter(Boolean)) {
    if(icons.childElementCount)icons.append(' + ')
    const icon=new Image()
    icon.alt=''
    icon.src=getSpriteDataUrl(key==='animal:0'||key==='carpet' ? key : (tool ? 'tool:' : 'power:')+key)
    icons.append(icon)
 }
 const view=board=new GameBoard(stage,{onTapCell(){},onSwapAttempt(){}})
 stage.querySelector('canvas').setAttribute('aria-label',title)
 view.syncFromState(state)
 view.setBusy(true)
 if(tool!=='shuffle')view.setHint([a,first==='rainbow' && !second && !stairs ? a : b])
 await wait(640)
 if(signal.aborted)return
 const exchange=plane || stairs ? structuredClone(state) : null
 const {events}=act()
 if(exchange){
   const first=exchange.grid[a.r][a.c],second=exchange.grid[b.r][b.c]
   ;[first.piece,second.piece]=[second.piece,first.piece]
   await view.playTimeline([events[0]],exchange,signal)
   if(signal.aborted)return
   await wait(450)
   if(signal.aborted)return
   await view.playTimeline(events.slice(1),state,signal)
   if(signal.aborted || stairs)return
   await wait(480)
   if(signal.aborted)return
   view.setHint([planeLanding,planeLanding])
   await wait(550)
   if(signal.aborted)return
   await view.playTimeline(tapPlane(state).events,state,signal)
 }else{
   await view.playTimeline(events,state,signal,tool)
 }
}
async function start(){
 await Promise.all([loadToys(),sfx.loadBank()])
 sfx.setEnabled(false)
 let group
 cases.forEach(([name],i)=>{
   if([0,10,11,15,18].includes(i)){
    group=document.createElement('optgroup')
    group.label=i===0?'组合技':i===10?'合成与触发':i===11?'手动工具':i===15?'棋盘细节':'迪斯科球'
    choose.append(group)
   }
   group.append(new Option(name,String(i)))
 })
 const selected=Number(new URLSearchParams(location.search).get('scene') ?? 18)
 choose.value=String(cases[selected]?selected:0)
 choose.onchange=play
 el('replay').onclick=play
 el('sound').onclick=()=>{
   const on=!sfx.isEnabled()
   sfx.setEnabled(on)
   el('sound').setAttribute('aria-pressed',String(on))
   el('sound').setAttribute('aria-label',on?'关闭音效':'开启音效')
   if(on)sfx.select()
 }
 el('previous').onclick=()=>{choose.value=String((+choose.value+cases.length-1)%cases.length);play()}
 el('next').onclick=()=>{choose.value=String((+choose.value+1)%cases.length);play()}
 document.body.classList.add('ready')
 play()
}
start()
`,'browser')
const bg=fs.readFileSync(join(root,'src/assets/garden.webp')).toString('base64')
const html=`<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>木制道具演示 · Pocket Toyshop</title>
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;height:100vh;height:100dvh;overflow:hidden;background:linear-gradient(#1e414b1c,#173e402e),url(data:image/webp;base64,${bg}) center/cover;color:#324c58;font:700 15px/1.35 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;display:flex;align-items:center;justify-content:center;padding:max(9px,env(safe-area-inset-top)) env(safe-area-inset-right) max(12px,env(safe-area-inset-bottom)) env(safe-area-inset-left)}
main{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(5px,2.4vh,27px);opacity:0}
.ready main{opacity:1}
#stage{position:relative;width:min(100%,820px);max-height:min(101vw,810px);min-height:0;flex:1}
canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
aside{flex:none;width:min(93%,390px);background:linear-gradient(#fff8e9,#f9e6c9);box-shadow:inset 0 -3px 1px #e5c49f,0 6px 18px #172e415c;border:2px solid #fff9ed;border-radius:25px;padding:12px 14px 16px;display:grid;gap:10px;text-align:center}
.head,.bar,.pick,#icons,button{display:flex;justify-content:center;align-items:center}
.head{gap:12px}
#icons{gap:4px;min-width:39px}
#icons img{width:39px;height:39px;object-fit:contain}
.pick{position:relative;flex:1}
.pick:after{position:absolute;right:14px;content:"";width:7px;height:7px;transform:rotate(45deg);border-bottom:2px solid;border-right:2px solid;pointer-events:none;top:15px}
select,button{appearance:none;-webkit-appearance:none;border:none;cursor:pointer;font:inherit;color:inherit;touch-action:manipulation}
select{border:1px solid #ddc3a0;background:#f4e1c3;border-radius:13px;width:100%;height:42px;padding:0 31px 0 10px;font-size:clamp(14px,4.4vw,17px);font-weight:800;text-align:center;text-align-last:center}
#detail{margin:0;font-size:14px;min-height:1.35em}
.bar{gap:10px}
button{border:1px solid #ecffffa8;height:43px;min-width:43px;padding:0;border-radius:50%;box-shadow:inset 0 1px 1px #ffffff70,0 3px #214f63;background:linear-gradient(#5f98ad,#38748e);color:#fff}
button:active{transform:translateY(2px)}
button svg{width:21px;height:21px;stroke:currentColor;stroke-width:2.2;fill:none;stroke-linejoin:round;stroke-linecap:round}
#replay{flex:1;gap:7px;border-radius:30px;background:linear-gradient(#ffe68a,#ffb14b);border-color:#fff5c0;box-shadow:inset 0 2px 1px #fff8af,0 3px #b77930;color:#703d16;letter-spacing:1px;font-size:17px}
#sound{margin-left:auto}
#sound[aria-pressed=true] .muted,#sound[aria-pressed=false] .loud{display:none}
@media (orientation:landscape) and (min-width:555px){
main{flex-direction:row;width:min(100%,1180px);gap:clamp(3px,1vw,18px);padding:0 1vw}
#stage{height:100%;min-width:0;max-width:min(98vh,800px)}
aside{width:clamp(242px,31vw,340px);padding:18px 13px;gap:16px}
.head{flex-direction:column;gap:12px}
.pick{width:100%}
#icons img{width:clamp(49px,10vh,74px);height:clamp(49px,10vh,74px)}
.bar{gap:8px}
}
@media (max-width:370px),(max-height:340px){aside{padding:9px 9px 13px;gap:8px}.head{gap:6px}#icons img{width:32px;height:32px}#detail{font-size:13px}button{min-width:39px;height:39px}.bar{gap:6px}#replay{font-size:15px}select{font-size:14px}}
</style></head><body>
<main><div id="stage"></div><aside aria-label="木制道具演示">
<div class="head"><span id="icons" aria-hidden="true"></span><div class="pick"><select id="choose" aria-label="选择道具演示"></select></div></div>
<p id="detail" aria-live="polite"></p>
<div class="bar">
<button id="previous" aria-label="上一个"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button>
<button id="replay"><svg viewBox="0 0 24 24"><path d="M4 9a8.5 8.5 0 1 1 .8 8M4 3v6h6"/></svg>重播</button>
<button id="next" aria-label="下一个"><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>
<button id="sound" aria-pressed="false" aria-label="开启音效"><svg viewBox="0 0 24 24"><path d="M4 9h4l5-5v16l-5-5H4Z"/><path class="muted" d="m17 10 5 5m0-5-5 5"/><path class="loud" d="M16 8q4 4 0 8m3-11q7 7 0 14"/></svg></button>
</div></aside></main>
<script>${fs.readFileSync(join(root,'scripts/engine-license.txt'),'utf8')}${code.replace(/<\/script/gi,'<\\/script')}</script>
</body></html>`
const out=join(root,'dist','toys.html')
// Phaser probes localStorage.getItem availability. The demo must never load or write a player profile.
assert(!/cloudpop_isles_v3|cloudpop_township_profile_v2|localStorage\.(setItem|removeItem|clear)/.test(html)&&!html.includes('/Users/'))
fs.writeFileSync(out,html)
console.log(out,fs.statSync(out).size)
