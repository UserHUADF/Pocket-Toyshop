import { getLevelById } from '../levels/levels';
import { puzzleCount } from '../levels/clockwork';
import type { PlayerProfile } from '../meta/store';
import { getSpriteDataUrl } from '../render/sprites';
import logo from '../assets/marquee.webp';

export const CHAPTERS = ['晴光庭院', '运河小镇', '秋日公园', '冬夜街景'];

function track(tall: boolean): string {
  const d = tall ? 'M-30 62 C78 132 270 2 298 111 S114 104 114 258 S297 255 297 370 S85 351 85 442 Q90 490 115 515'
    : 'M-20 127 C125 179 205 55 300 55 S416 136 500 136 S616 55 700 55 S880 178 1020 127';
  return `<svg class="rail ${tall ? 'tall' : 'wide'}" preserveAspectRatio="none" viewBox="0 0 ${tall ? '400 500' : '1000 200'}" aria-hidden="true">
    <path id="track-${tall}" d="${d}"/>
    <use href="#track-${tall}"/><use href="#track-${tall}"/><use href="#track-${tall}"/><use href="#track-${tall}"/>
  </svg>`;
}

export function stageMap(profile: PlayerProfile, chapter: number, solved: number, seen: boolean): string {
  const levels = Array.from({ length: 5 }, (_, i) => getLevelById(chapter * 5 + i + 1));
  const next = profile.unlockedLevel;
  const stars = levels.reduce((n, level) => n + (profile.levelStars[level.id] ?? 0), 0);
  const here = Math.floor((next - 1) / 5) === chapter;
  const key = getSpriteDataUrl('icon:key');
  const chapterName = CHAPTERS[chapter % CHAPTERS.length];
  return `<main class="isles-view">
    <h1 class="shop-sign"><img src="${logo}" alt="口袋玩具铺 · Pocket Toyshop"></h1>
    <button id="btn-puzzles" class="${seen ? '' : 'swing'}" aria-label="发条谜局，已完成 ${solved} 道">
      <i class="clock-face" aria-hidden="true"><img src="${key}" alt="">
        ${Array.from({ length: puzzleCount }, (_, n) =>
          `<i style="--n:${n}" class="${n < solved ? 'lit' : ''}"></i>`).join('')}
      </i>
      <span>发条谜局<small>${solved} / ${puzzleCount}${solved === puzzleCount ? ' · 全部解开' : ''}</small></span>
    </button>
    <div class="stations">
      ${track(false)}${track(true)}
      ${levels.map((l, i) => {
        const current = l.id === next, locked = l.id > next;
        const rating = profile.levelStars[l.id] ?? 0;
        return `<button class="isle ${current ? 'here' : ''}" data-id="${l.id}" ${locked ? 'disabled' : ''}
          aria-label="第 ${l.id} 关 ${l.name} ${locked ? '未解锁' : '已获得' + rating + '星'}">
          ${i === 4 ? '<i class="flag"></i>' : ''}
          ${current ? `<img class="mascot" src="${getSpriteDataUrl('power:copter')}" alt="">` : ''}
          <strong style="--digits:${String(l.id).length}">${l.id}${locked ? '<i class="lock"></i>' : ''}</strong>
          ${rating ? `<em>${'★'.repeat(rating)}</em>` : ''}
          <span>${l.name}</span>
        </button>`;
      }).join('')}
    </div>
    <div class="apron">
      <button id="btn-lab" aria-label="道具试验场">
        <img src="${getSpriteDataUrl('power:rainbow')}" alt="">道具试验场
      </button>
      <div class="chapter">
        <button aria-label="上一章" id="chapter-prev" ${!chapter ? 'disabled' : ''}>‹</button>
        <div><span>第 ${chapter + 1} 章</span> ${chapterName} <small>★ ${stars}/15</small></div>
        <button aria-label="下一章" id="chapter-next">›</button>
      </div>
      <button id="btn-play-next"><img src="${key}" alt="">
        ${here ? '开演' : '回到进度'}<span>第 ${next} 关</span>
      </button>
    </div>
  </main>`;
}

export function celebrate(modal: HTMLElement, total: number): void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const score = modal.querySelector('.result-score span');
  if (score) {
    const format = new Intl.NumberFormat('zh-CN');
    const start = performance.now();
    const count = (time: number) => {
      if (!score.isConnected) return;
      const t = Math.max(0, Math.min(1, (time - start) / 640));
      score.textContent = format.format(Math.round(total * (1 - (1 - t) ** 3)));
      if (t < 1) requestAnimationFrame(count);
    };
    count(start);
  }
  const burst = document.createElement('div');
  burst.className = 'salute';
  burst.setAttribute('aria-hidden', 'true');
  modal.append(burst);
  for (let i = 0; i < 52; i++) {
    const fleck = document.createElement('i');
    const dir = i % 2 === 0 ? 1 : -1;
    const dx = dir * (5 + Math.random() * 47);
    const height = 42 + Math.random() * 61;
    fleck.style.left = dir === 1 ? '7%' : '93%';
    burst.append(fleck);
    const poses = Array.from({ length: 17 }, (_, j) => {
      const t = j / 16;
      const y = 4 * height * t * (t - 1);
      return { transform: `translate(${dx * t}vw,${y}vh) rotate(${dir * t * 690}deg) rotateX(${t * (740 + i * 8)}deg)`,
        opacity: Math.min(1, (1 - t) * 4) };
    });
    fleck.animate(poses, { duration: 1150 + Math.random() * 750, delay: (i % 5) * 55, fill: 'backwards' })
      .onfinish = () => fleck.remove();
  }
}
