<template>
  <!--
    音符纹理选择器 (Vue)
    挂在设置 → 显示 → 音符显示的面板容器内: 两张卡片直接用真实贴图在乐器底色上按画布的
    叠加方式预览, 用户点卡片即可切换; 保存与重绘由原生设置模块通过 onChange 回调完成。
  -->
  <Teleport to="#note-texture-picker">
    <div class="vue-ntex" role="radiogroup" aria-label="音符纹理">
      <button
        v-for="opt in options"
        :key="opt.value"
        type="button"
        role="radio"
        class="vue-ntex-card"
        :class="{ 'is-active': ui.noteTexture.value === opt.value }"
        :aria-checked="ui.noteTexture.value === opt.value"
        @click="choose(opt.value)"
      >
        <span class="vue-ntex-preview" aria-hidden="true">
          <span
            v-for="(color, i) in previewColors"
            :key="i"
            class="vue-ntex-block"
            :style="{ background: color }"
          >
            <img :src="opt.src" alt="" draggable="false" />
          </span>
        </span>
        <span class="vue-ntex-name">{{ opt.label }}</span>
        <span class="vue-ntex-desc">{{ opt.desc }}</span>
      </button>
    </div>
  </Teleport>
</template>

<script setup>
import { ui } from '../store';

// 素材路径与钢琴卷帘一致: file:// 与 http(s) 都由 STATIC_BASE 统一前缀
const spriteBase = (window.STATIC_BASE || '/static') + '/sprites/spr_block/';

const options = [
  { value: 'default', src: spriteBase + 'note_block.png', label: '原版默认', desc: '32×32 材质，细节丰富' },
  { value: 'lowpixel', src: spriteBase + 'note_block_lowpixel.png', label: '低像素', desc: '12×12 材质，色块简洁' },
];

// 预览底色取画布真实乐器色 (竖琴/贝斯/钟), 与原设置预览的三个示例音符一致
const NOTE_COLORS = window.NOTE_COLORS || ['#e8a840', '#6b3a1f', '#f0e060'];
const previewColors = [NOTE_COLORS[0], NOTE_COLORS[1], NOTE_COLORS[7]];

function choose(name) {
  if (ui.noteTexture.value === name) return;
  ui.noteTexture.value = name;
  if (typeof ui.noteTexture.onChange === 'function') ui.noteTexture.onChange(name);
}
</script>

<style scoped>
.vue-ntex {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.vue-ntex-card {
  display: flex;
  flex: 1 1 168px;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 10px;
  border: 1px solid var(--border, rgba(255, 255, 255, 0.14));
  border-radius: 6px;
  background: rgba(255, 255, 255, 0.03);
  color: var(--text-primary, #eaeaea);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.12s ease, background 0.12s ease;
}

.vue-ntex-card:hover {
  background: rgba(255, 255, 255, 0.06);
}

.vue-ntex-card.is-active {
  border-color: var(--accent, #4cc2ff);
  background: rgba(76, 194, 255, 0.12);
}

.vue-ntex-preview {
  display: flex;
  gap: 6px;
}

.vue-ntex-block {
  position: relative;
  flex: 0 0 34px;
  width: 34px;
  height: 34px;
  border-radius: 2px;
  overflow: hidden;
}

.vue-ntex-block img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0.4;
  image-rendering: pixelated;
}

.vue-ntex-name {
  font-size: 13px;
  font-weight: 600;
}

.vue-ntex-desc {
  font-size: 11px;
  color: var(--text-tertiary, rgba(255, 255, 255, 0.52));
}
</style>
