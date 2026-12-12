<template>
  <!--
    统一取色器浮层
    色轮由 iro.js 挂载到 .wn-cp-wheel 容器, 其余部分均为 Vue 模板; 外观沿用
    .wn-cp-* 样式表, 与迁移前逐类保持一致, 因此移动端底部大面板等规则不变。
  -->
  <Teleport to="body">
    <div
      ref="rootEl"
      class="wn-cp-overlay"
      :class="{ 'is-mobile': mobile }"
      @pointerdown="onPointerDown"
      @pointerup="onPointerUp"
      @pointercancel="pressedOutside = false"
    >
    <div
      ref="panelEl"
      class="wn-cp-panel"
      :class="{ 'is-mobile': mobile }"
      role="dialog"
      aria-modal="true"
      :style="panelStyle"
    >
      <div class="wn-cp-head">
        <span class="wn-cp-title">{{ dialog.title }}</span>
        <button type="button" class="wn-cp-close" :aria-label="t.close" @click="cancel">&times;</button>
      </div>
      <div class="wn-cp-body">
        <div class="wn-cp-left">
          <div ref="wheelEl" class="wn-cp-wheel" :aria-label="t.hue"></div>
        </div>
        <div class="wn-cp-right">
          <div class="wn-cp-fields">
            <label class="wn-cp-hex-row">
              <span>{{ t.hex }}</span>
              <input
                class="wn-cp-hex"
                type="text"
                maxlength="7"
                spellcheck="false"
                autocomplete="off"
                :value="hexText"
                @input="onHexInput"
                @blur="onHexBlur"
              />
            </label>
            <div class="wn-cp-rgb">
              <label><span>R</span><input class="wn-cp-r" type="number" min="0" max="255" step="1" :value="rgb.r" @input="onRgbInput('r', $event)" /></label>
              <label><span>G</span><input class="wn-cp-g" type="number" min="0" max="255" step="1" :value="rgb.g" @input="onRgbInput('g', $event)" /></label>
              <label><span>B</span><input class="wn-cp-b" type="number" min="0" max="255" step="1" :value="rgb.b" @input="onRgbInput('b', $event)" /></label>
            </div>
            <div v-show="swatches.length" class="wn-cp-swatches">
              <button
                v-for="s in swatches"
                :key="s"
                type="button"
                class="wn-cp-swatch"
                :data-hex="s"
                :title="s.toUpperCase()"
                :style="{ background: s }"
                @click="applyHex(s, 'swatch')"
              ></button>
            </div>
          </div>
        </div>
      </div>
      <div class="wn-cp-actions">
        <button type="button" class="wn-cp-btn wn-cp-cancel" @click="cancel">{{ t.cancel }}</button>
        <button type="button" class="wn-cp-btn wn-cp-ok" @click="commit">{{ t.ok }}</button>
      </div>
    </div>
    </div>
  </Teleport>
</template>

<script setup>
import { nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue';

const props = defineProps({ dialog: { type: Object, required: true } });
const emit = defineEmits(['close']);

const t = props.dialog.t;
const swatches = props.dialog.swatches || [];

const rootEl = ref(null);
const panelEl = ref(null);
const wheelEl = ref(null);
const hexText = ref('');
const rgb = reactive({ r: 0, g: 0, b: 0 });
const mobile = ref(false);
const panelStyle = ref({});

let picker = null;
let currentHex = normalizeHex(props.dialog.color) || '#4cc2ff';
let syncing = false;          // 程序回写输入框时抑制 input 回调
let pressedOutside = false;   // 遮罩按下: 只记一次, 抬起同在外侧才关闭

function normalizeHex(value) {
  let v = String(value || '').trim();
  if (v.charAt(0) !== '#') v = '#' + v;
  if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(v)) {
    return ('#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3]).toLowerCase();
  }
  return null;
}

function clampByte(n) {
  n = Number(n);
  if (!isFinite(n)) return 0;
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r, g, b) {
  const pad = (n) => (n < 16 ? '0' : '') + n.toString(16);
  return '#' + pad(clampByte(r)) + pad(clampByte(g)) + pad(clampByte(b));
}

// 把当前颜色回写到三个输入框
function syncInputs() {
  syncing = true;
  hexText.value = currentHex.slice(1).toUpperCase();
  rgb.r = parseInt(currentHex.slice(1, 3), 16);
  rgb.g = parseInt(currentHex.slice(3, 5), 16);
  rgb.b = parseInt(currentHex.slice(5, 7), 16);
  syncing = false;
}

function emitInput() {
  const cb = props.dialog.handlers && props.dialog.handlers.onInput;
  if (typeof cb === 'function') {
    try { cb(currentHex); } catch (e) { console.warn('取色器 onInput 回调异常:', e); }
  }
}

// 由 HEX / RGB / 色板输入驱动: 同步 iro 内部颜色, 并触发实时预览
function applyHex(hex, source) {
  hex = normalizeHex(hex);
  if (!hex) return;
  currentHex = hex;
  syncing = true;
  if (picker) {
    try { picker.color.hexString = hex; } catch (e) {}
  }
  if (source !== 'wheel') syncInputs();
  syncing = false;
  emitInput();
}

function onHexInput(e) {
  if (syncing) return;
  const raw = String(e.target.value || '').replace(/[^0-9a-fA-F]/g, '').slice(0, 6);
  const hex = normalizeHex(raw);
  if (hex) applyHex(hex, 'hex');
}

function onHexBlur(e) {
  if (!normalizeHex(e.target.value)) e.target.value = currentHex.slice(1).toUpperCase();
}

function onRgbInput(channel, e) {
  if (syncing) return;
  rgb[channel] = e.target.value;
  applyHex(rgbToHex(rgb.r, rgb.g, rgb.b), 'rgb');
}

function onPointerDown(e) {
  pressedOutside = !panelEl.value.contains(e.target);
}

// 要求在遮罩上按下并在面板外抬起才关闭: 面板内拖动/滑出色轮时不会误关
function onPointerUp(e) {
  const outside = !panelEl.value.contains(e.target);
  if (pressedOutside && outside) cancel();
  pressedOutside = false;
}

function cancel() {
  emit('close', null);
}

function commit() {
  emit('close', currentHex);
}

// 桌面端贴着触发点弹出, 空间不足时翻转到上方并夹在视口内
function positionPanel() {
  const rect = props.dialog.anchorRect;
  const vw = window.innerWidth || document.documentElement.clientWidth;
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const pw = panelEl.value.offsetWidth || 300;
  const ph = panelEl.value.offsetHeight || 300;
  const margin = 8;
  let left, top;
  if (rect) {
    left = rect.left;
    top = (rect.bottom || rect.top) + 6;
    if (top + ph > vh - margin) top = (rect.top || 0) - ph - 6;
    left = Math.max(margin, Math.min(vw - pw - margin, left));
    top = Math.max(margin, Math.min(vh - ph - margin, top));
  } else {
    left = Math.max(margin, (vw - pw) / 2);
    top = Math.max(margin, (vh - ph) / 2);
  }
  panelStyle.value = { left: Math.round(left) + 'px', top: Math.round(top) + 'px' };
}

function createPicker(width) {
  if (!window.iro || !window.iro.ColorPicker || !wheelEl.value) {
    console.warn('iro.js 未加载, 无法创建取色器');
    return;
  }
  picker = new window.iro.ColorPicker(wheelEl.value, {
    width: width,
    color: currentHex,
    layout: [
      { component: window.iro.ui.Wheel },
      { component: window.iro.ui.Box },
    ],
  });
  picker.on('color:change', (color) => {
    if (syncing) return;
    currentHex = color.hexString;
    syncInputs();
    emitInput();
  });
}

function onKeydown(e) {
  if (e.key === 'Escape' || e.key === 'Esc') {
    e.preventDefault();
    e.stopPropagation();
    cancel();
  }
}

onMounted(async () => {
  mobile.value = (window.innerWidth || document.documentElement.clientWidth) < 720;
  document.addEventListener('keydown', onKeydown, true);
  syncInputs();
  await nextTick();
  createPicker(mobile.value ? 220 : 118);
  if (!mobile.value) positionPanel();
});

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown, true);
  if (picker) {
    try { picker.off('color:change'); } catch (e) {}
    picker = null;
  }
});
</script>
