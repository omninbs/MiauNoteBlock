<template>
  <Teleport to="body">
    <div
      v-if="menu.visible"
      ref="menuEl"
      class="vue-inst-menu"
      role="menu"
      :style="menuStyle"
    >
      <button
        v-for="item in menu.items"
        :key="item.value"
        type="button"
        role="menuitemradio"
        :aria-checked="item.value === menu.selected"
        class="vue-inst-item"
        :class="{ 'is-selected': item.value === menu.selected }"
        @click="choose(item)"
      >
        <span class="vue-inst-swatch" :style="{ background: item.color || '#d4a96a' }">
          <img
            v-if="item.icon"
            :src="item.icon"
            alt=""
            aria-hidden="true"
            @error="onIconError($event)"
          />
        </span>
        <span class="vue-inst-name">{{ item.name }}</span>
      </button>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { ui } from '../store';

const menu = ui.instrumentMenu;
const menuEl = ref(null);
const pos = reactive({ left: 0, top: 0 });

const SAFE_MARGIN = 12;
const GAP = 6;

const menuStyle = computed(() => ({
  left: pos.left + 'px',
  top: pos.top + 'px',
  // 高度不超过可视高度的 2/3, 超出滚动
  maxHeight: Math.round((window.innerHeight || 1) * 2 / 3) + 'px',
  maxWidth: Math.max(1, (window.innerWidth || 1) - SAFE_MARGIN * 2) + 'px',
}));

function onIconError(e) {
  e.target.style.display = 'none';
}

async function place() {
  await nextTick();
  const el = menuEl.value;
  if (!el) return;
  // 先放到视口外测量真实尺寸
  el.style.left = '-10000px';
  el.style.top = '-10000px';
  const rect = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const a = menu.anchor;
  let left = a.right - rect.width;
  let top = a.top - rect.height - GAP;
  if (top < SAFE_MARGIN) top = a.bottom + GAP;
  left = Math.max(SAFE_MARGIN, Math.min(left, vw - rect.width - SAFE_MARGIN));
  top = Math.max(SAFE_MARGIN, Math.min(top, vh - rect.height - SAFE_MARGIN));
  pos.left = Math.round(left);
  pos.top = Math.round(top);
}

function choose(item) {
  if (typeof menu.onSelect === 'function') menu.onSelect(item.value);
  menu.visible = false;
}

function onPointerDown(e) {
  if (!menu.visible) return;
  const el = menuEl.value;
  if (el && el.contains(e.target)) return;
  // 触发按钮自行负责开关, 避免与 toggle 冲突
  if (e.target.closest && e.target.closest('#btn-instrument-selector')) return;
  menu.visible = false;
}

function onKeydown(e) {
  if (!menu.visible) return;
  if (e.key === 'Escape' || e.key === 'Esc') menu.visible = false;
}

function onResize() {
  if (menu.visible) place();
}

watch(() => menu.visible, (v) => { if (v) place(); });

onMounted(() => {
  // capture 阶段: 点击空白处立即关闭
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('keydown', onKeydown);
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
});

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPointerDown, true);
  document.removeEventListener('keydown', onKeydown);
  window.removeEventListener('resize', onResize);
  window.removeEventListener('orientationchange', onResize);
});
</script>

<style scoped>
.vue-inst-menu {
  position: fixed;
  z-index: 9998;
  min-width: 200px;
  padding: 6px 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  background: rgba(32, 32, 32, 0.82);
  border-radius: 8px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.36);
  backdrop-filter: blur(28px) saturate(1.25);
  -webkit-backdrop-filter: blur(28px) saturate(1.25);
  color: var(--text-primary, #eaeaea);
  font-size: 13px;
  scrollbar-width: thin;
  scrollbar-color: rgba(255, 255, 255, 0.28) transparent;
}

.vue-inst-item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 40px;
  padding: 8px 14px;
  margin: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 0.12s ease;
}

.vue-inst-item:hover {
  background: rgba(255, 255, 255, 0.08);
}

.vue-inst-item.is-selected {
  background: rgba(78, 205, 196, 0.15);
}

.vue-inst-swatch {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  border-radius: 3px;
  overflow: hidden;
}

.vue-inst-swatch img {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 20px;
  height: 20px;
  image-rendering: pixelated;
}

.vue-inst-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
