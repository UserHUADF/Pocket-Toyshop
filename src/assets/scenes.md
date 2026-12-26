# 发条橱窗剧场 · 美术素材与生成记录

本次美术评审由 Antigravity 的 Claude Opus 5.5 High 完成。选定暖色微缩纸剧场，四章的时间和天气各不相同。正文记录内置 imagegen 实际用到的提示词。场景、招牌和安装图标均为本项目新制，棋盘、木片、道具和光效各自绘制。

| 输出 | 制作方式 |
| --- | --- |
| [庭院](garden.webp) · [运河](canal.webp) · [秋日公园](maples.webp) · [冬夜街景](winter.webp) | 横向满幅背景转为 WebP。使用时按屏幕裁切，局内有暗角和轻景深 |
| [标题牌](marquee.webp) | 透明背景，按透明区域收边后转 WebP |
| [应用图标](../../apple/Assets.xcassets/AppIcon.appiconset/AppIcon.png) · [主屏幕 180](../../public/cloudpop-180.png) · [主屏幕 512](../../public/cloudpop-512.png) | 一幅金钥匙与绿积木原画，导出无透明通道的 1024、180、512 像素方形 PNG |
| [棋子和钥匙](enamel.webp) | [Three.js 程序化建模](../../scripts/models/enamel.mjs)，五色木片各 8 帧，黄铜钥匙 24 帧。每帧 160 × 160 像素 |
| [关卡齿盘](cog.svg) · [两侧幕布](wing.svg) | 手写矢量图。布景照明、进度灯、开合幕和谢幕彩纸由程序控制 |

## 四章景片

实际提示由公共前缀与各章文本拼接。第 2 至 4 章都附上第 1 章的原图作为造型和材质参考，并在各章文本后加入同一条参考图说明。

### 公共前缀

Use case: stylized-concept. Actual high-end 2.16:1 wide full-bleed landscape backdrop for a handcrafted mechanical toy theatre game called Pocket Toyshop. Generate finished art not a mockup. A breathtaking cinematic close-up of an intricately crafted colorful European paper toy diorama on a shallow round wooden turntable. From a slightly elevated near-frontal angle. Its silhouettes are cut from thick painted paper, stacked in layers like a theatrical pop-up book, lacquered maple toys with tactile beveled edges, larger-than-life details, charming whimsical Western animated film art direction. Softly painterly satin finish, subtle fibers, strong silhouettes, polished, richly pigmented but restrained, sophisticated warm-cool color separation, luminous soft rim lights, theatrical depth, soft shadows in crevices and bokeh accents. Balanced large readable masses. Focused central set, foreground deliberately cut off on each side. Compose the hero architecture across the MIDDLE band between 20 and 55 percent from top, skyline distant behind. Lower 42 percent is a continuous gently curving, quiet open rolling stage on which the user interface will later add the journey route. Place foreground interest at the lower outer 8% edges only. Very bottom suggests a warm polished curved thin wood stage lip. The sky center has quiet negative space to add a sign later. Scenic painting only, no curtains, no proscenium arch, no labels, no signs, no numbers, no lettering, no words, no game board, no trail or railroad, no tokens, no UI, no characters, no human beings, no animals, no logo, no border or margins. Fill the frame. Chapter setting:

### 晴光庭院

SUNLIT COURTYARD. A delightful toy town courtyard in spring sunlight. A wonderful peachy red tiled-roof miniature toymaker's cottage with a teal clock turret, round gold clock dial without numbers, cream scalloped awning, gold weathervane, wooden window boxes crammed with pink roses, at 34 percent from left. On right a tall cypress, honey yellow greenhouse and an arch of red flowers. Tiny pitched roofs climbing the background hills, pale blue mountain layers, folded ivory paper clouds drifting in sunny turquoise sky. Warm shafts of sunshine from upper left, specks of floating golden dust. Soft, luminous sage green velvet lawn in front. Inside the edges two big cutout oak trees with blossoms frame it. Charming, gentle and inviting.

### 运河小镇

CANAL TOWN at golden hour. Cool dusky turquoise canals, golden reflections. Sweeping miniature Venice-like waterfront in a toy town with a graceful single arched stone footbridge on left, a brass lantern on each side, a tiny ornate emerald and vermilion steamboat on right, miniature stacked lemon yellow, coral, teal painted town houses and clock tower silhouettes in layers. Peach light strokes against a turquoise and peach sky, papercut swallows. The lower foreground is a smooth, quiet, lustrous blue turquoise canal with delicate gold ripples over the wood stage. Cropped paper greenery and mooring posts with rope at the outer edges. Luminous, uplifting and intimate.

### 秋日公园

AUTUMN PARK in sunset. Golden, russet and carmine-red layered cutout maple tree canopies framing both sides of frame. A magical old-fashioned miniature carousel on the left third, scalloped cranberry and ochre tent canopy, teal panels with filigree and golden star ornaments, lit by warm miniature brass bulbs. Clusters of teal firs, a distant bandstand, tiny winding gardens, low mauve hills and apricot sky with folded ivory clouds. Amber and orange sunlight streams in from the upper right. The lower foreground is quiet, a dusty warm terracotta-orange empty velvety park lawn with a couple of fallen leaves, flanked by deep russet bushes at far edges.

### 冬夜街景

WINTER NIGHT STREET. A stunning snowy, warmly lit miniature European toy shop village under a luminous deep ultramarine sky dotted with little golden stars and cut paper snowflakes. Thin crescent moon off to right, sapphire shadows, violet distant layered hills. The toy maker's three-story wooden house with steep roof and tall clock tower on right third, warm lit amber windows and snow-laden balconies. A few dark teal snow-dusted pines with strands of tiny warm fairy lights on left. Warm shopfronts and brass lampposts. Quiet glistening smooth powdery moonlit snow stage in the foreground, edges with soft banks of snow. Magical and elegant.

### 第 2 至 4 章的参考图说明

Image 1 is a STYLE, aspect ratio and material reference only. Create an entirely new setting as specified above. Keep all these landscapes in a cohesive series.

## 标题牌

Use case: logo-brand. Deliver one single exquisite, original wide horizontal sculpted vintage marquee logo on a fully TRANSPARENT background, for a premium European handmade wind-up toy theatre mobile game. A compact smoothly curved chocolate walnut signboard with a rich dark peacock-teal lacquer face, elegant thick burnished brass bevel rims, four gold rivets, small painted brass flourishes. In the center EXACTLY FIVE very large, bold, highly legible, playful round sculpted ivory Chinese characters with golden lower bevel and dark red extrusion, spelled exactly “口袋玩具铺”. All five on one line, upright, same size, dominate the silhouette. Nest a small gold wind-up key like a butterfly handle at the very top center. At the bottom a snug, simply shaped rich cherry-red enamel ribbon with a thin brass rim bears the only other text, uppercase cream embossed lettering exactly “POCKET TOYSHOP”. A tiny gold four-point star on either end of the ribbon. High-end 3D mobile puzzle game logo art, Disney-free, original, lit from top left, carefully shaped highlights, saturated but sophisticated vintage palette. Clean balanced symmetrical silhouette, width to height of entire sign around 3:1. Show the WHOLE logo with very little transparent padding, no tangents or cropping. No other words, no quotes, no characters or toys, no hanging ropes, no backdrop, no floor, no confetti or external shadows. Use a wide canvas.

## 主屏幕图标

Original mobile game app icon, full-bleed square, no rounded corners, no text. Hero: a polished warm-gold brass wind-up key with a figure-eight double-loop bow, three-quarter view tilted right, its shaft inserted into a mint-green soft-enamel diamond toy block with rounded bevels and an embossed leaf. Background: deep burgundy velvet theater curtains with folds at the sides, warm golden spotlight at center. Soft 3D toy render, bold clean silhouette, simple shapes, high contrast, readable at 40px. This is the single final iOS production artwork for an original game Pocket Toyshop. Square 1:1 ratio. Render the illustration edge-to-edge to all four sharp corners of the image; absolutely no UI, no squircle or inset icon, no border, no typography, no watermark, no people, no stars. Composition as if handcrafted for an upmarket Western animated toy theatre: one very chunky, friendly, sideways-figure-eight golden wind-up key with two large oval openings spanning about 72% of the image width in the upper half, and below it ONE chunky mint jade turquoise square wooden toy tile turned like a diamond, its front face visible, carrying a single centered same-tone debossed tiny leaf shape. The base of the shaft is physically attached into a socket on the upper surface of the green toy. Slightly diagonal hero group from upper left to lower right. The two openings read clearly wine red inside. Keep the hero group large but fully contained, 10% margin to each edge. Huge simple shapes with soft tactile rounded bevels, beautifully crafted highlights and convincing cast shadows. Rich burnished honey gold treated as satin brass rather than chrome. Simple uncluttered background of deep ruby cranberry theatre curtain folds, darker plum at corners.

## [木制道具图集](toys.webp)

原画由内置 imagegen 生成。以第一套木制玩具为基础，选取飞行玩具备选图左上角的红色飞机，单独导出机身，替换九宫格第六格。九件道具排成 720 × 720 的透明 WebP 图集，每格 240 × 240。游戏在机头的黄铜轴上实时绘制旋转的双叶螺旋桨。

### 木制玩具九宫格

```text
Use case: illustration-story, production sprite sheet for an original match-three mobile game. Make ONE SQUARE transparent PNG sprite sheet of exactly 9 different isolated polished icons, STRICTLY in a 3-column, 3-row regular grid, with NO visible grid or dividing lines. Each object independently centered at 1/6, 1/2, 5/6 of the canvas width and height. All use same visual weight and size. Each object completely enclosed within its own invisible square, occupying 76% of its cell's width OR height at most, wide clear transparent gutters on all sides; leave plenty of breathing room and no decorations outside each object. Full standalone cutouts on transparent background. No UI, no title, no labels, no background squares, no border, no external floor shadows or large halos.
ART DIRECTION: boutique, high-budget, beautifully art-directed modern Western cartoon puzzle game inventory assets. Tactile sculpted 3D volume, pleasing pert proportions with slightly exaggerated thick softened bevels, soft bounced fill, lit from top left, precise hand-painted highlights and rich occlusion at seams, beautiful warm edge reflections. Compact alluring iconic forms designed to still read at 38px. A limited, sophisticated medium-saturation palette. Rich colors but never neon or overly bright. Avoid thin black outlines, realism, clipart, tiny busy details, faces, characters and extraneous things. No text anywhere except the bold +2 symbol on object 9, no other numbers or letters.
Collection A: FINE PAINTED WOODEN TOYS. Premium whimsical midcentury European toy workshop. Beautiful, velvety lacquered maple, warm honey wood exposed at ends, soft wood grain subtly visible, cherry red, teal blue, ochre and dark petrol painted parts. Matte, beautifully dimensional like exquisite animated stop motion props, deliberately simple and chunky. NOT outlined, no arrows or symbols unless requested.
ROW 1 from left to right:
1. A little toylike tilted mallet with a cherry-red painted barrel head, thick pale maple end caps, an angled maple handle pointing down-left.
2. A horizontal sweeping brush stroke tool icon: a thick cylindrical turquoise-green PAINT ROLLER oriented VERTICALLY, leaving a short wide horizontal mint paint swath to its LEFT, with a bent warm brass arm and tiny wood handle at right. It reads as painting a ROW.
3. A heavy cobalt-blue painted bell-shaped toy WEIGHT with a thick brass loop on top and golden horizontal foot at its flat bottom; an ivory DOWN arrow inlaid on its center, pointing straight DOWN.
ROW 2:
4. A gorgeous tilted wooden spinning top with chunky rounded stripes teal, warm red and maple, small round peg on top, brass tip, playful diagonal spin.
5. A symmetric horizontally flying double-ended toy booster with two red rounded cone tips pointing left AND right and a barrel of brass, cream and teal in the middle. Bold form.
6. A front-facing four-blade toy pinwheel with four big folded vanes, alternating muted cherry-red, marigold, teal and sky blue lacquer, round brass hub, no handle, no stem, pinwheel only.
ROW 3:
7. A cherry-red cube-shaped toy surprise box, round corners, gold star on front, lid tipped up slightly as two tiny chunky golden stars pop out. One compact silhouette.
8. A beautiful multicolor round wooden sphere with curving rainbow painted bands, like an old-fashioned striped wooden ball, no base.
9. A chunky honey-gold admission ticket with one tiny semicircle notch on either end, a raised mint rim, center embossed dark teal "+2" very large and legible. No extra text.
```

### 飞行玩具备选图

```text
Use case: illustration-story, game sprite sheet. Reference image is only for material, detail, lighting, design language, palette and proportions. Create a NEW square 2-by-2 collection of FOUR brand new, isolated miniature wooden toy icons on a genuinely transparent background. FOUR different playful flying toys, each reads from 38px like a professionally designed premium Western cartoon puzzle game power-up. Not a collage with the reference. Do not reproduce any of the objects from the reference. No pinwheel.
Perfect 2 x 2 grid of 4 standalone objects, no cells or lines or backgrounds. Each object compact and generous in size, centered in one of the four quadrants in an invisible square. Maximum object dimension 39% of full canvas. All edges entirely contained. Wide empty transparent space between icons and around the square. Soft light above left, no floor or drop shadows outside object, no text or numerals, no speed streaks or stars floating around.
Follow the premium midcentury European toy workshop look of the reference: simple iconic chunky silhouettes, velvety satin lacquer over finely grained carved maple, perfectly rounded edges, small accents of lightly burnished antique brass at the joints, tactile wood grain on large curves, crisp highlights, rich occlusion, rich but restrained muted pigments, no black outlines. Reduce details to the essentials.
TOP LEFT, 1. A beautiful plump vintage red wooden toy PROPELLER MONOPLANE, in 3/4 view banking slightly, viewed a little from above, flying to the upper right. Short rounded cherry-red fuselage with a tiny blue-green cockpit, two chunky warm marigold-yellow wooden wings, little tail, bright cream wood two-blade propeller with a honey brass spinner on its nose. No wheels, no pilot, no markings. Make it read unmistakably as a miniature airplane.
TOP RIGHT, 2. A beautiful carved wooden bluebird toy in flight up and right, round deep blue and teal body with natural pale maple breast and an amber beak, simple black bead eye, a pair of raised sculpted turquoise wings with a single brass hinge, short forked navy tail. Like a beautifully designed cut wooden automaton. No realistic feathers.
BOTTOM LEFT, 3. A little chubby golden-yellow and very dark brown striped mechanical bumblebee toy, flying to the right, a small brass wind-up key peeking up from the back between two pale aqua rounded wood wings, round wooden yellow head, two tiny antennae with round tips, simple glossy bead eyes, tiny curved smile. Adorable and refined, minimal details.
BOTTOM RIGHT, 4. A single classic two-arm curved V-shaped wooden sports boomerang toy, middle bend at top with just one inlaid small golden star, arms sloping to bottom left and bottom right. Warm exposed honey maple at the elbow going out to two widened chunky rounded ends lacquered cherry red and petrol teal, one ivory stripe on each end. Dynamic tilted pose, a clear simple curved shape. No other elements.
```

### 单独导出机身

```text
Edit the supplied original wooden toy asset sheet. Output ONLY the exact red toy monoplane from the upper-left quadrant on a truly clean transparent background, enlarged to fill a square canvas with a bit of margin on every side. Isolate the red airplane and remove BOTH beige wooden propeller blades from its nose. KEEP the round brass spinner cap at the very center of the nose and the brass ring behind it. I will separately animate two spinning blades on top of this small brass cap in the game. This is an animation layer. The front should have only the circular brass housing and the brass spinner, absolutely no blades. Preserve its current viewing angle, orientation facing right, red wooden fuselage, golden yellow wings, teal cockpit, proportions, color, lighting and charming wooden grain exactly. No other toys. No foggy or colored halos. No outer shadows. Clean edges, completely transparent outside the plane.
```
