<template>
  <!--
    查找/替换面板 (Vue 外壳)
    结构与 id 与原生模块 11-find.js 完全一致, 逻辑仍由原生代码驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
    <div class="find-panel" id="find-panel" style="display: none" aria-hidden="true">
      <div class="find-panel-header" id="find-panel-header">
        <i class="fa-solid fa-magnifying-glass find-panel-icon" aria-hidden="true"></i>
        <span id="find-panel-title">查找与替换</span>
        <div class="find-modes">
          <button class="find-mode active" type="button" data-find-mode="find">查找</button>
          <button class="find-mode" type="button" data-find-mode="replace">替换</button>
        </div>
        <button class="find-panel-close" id="find-panel-close" type="button" title="关闭">&times;</button>
      </div>

      <div class="find-panel-body">
        <div class="find-row">
          <span class="find-row-label">音色</span>
          <button class="find-pick-btn" id="find-inst-btn" type="button">
            <i class="fa-solid fa-sliders" aria-hidden="true"></i><span>选择音色</span>
          </button>
          <span class="find-pick-sum" id="find-inst-sum"></span>
        </div>

        <div class="find-row">
          <span class="find-row-label">音调</span>
          <div class="find-seg find-key-mode-seg">
            <button class="find-seg-btn active" type="button" data-key-mode="single">单个</button>
            <button class="find-seg-btn" type="button" data-key-mode="range">范围</button>
          </div>
        </div>
        <div class="find-row find-row-sub find-key-single" id="find-key-single">
          <button class="find-pick-btn" id="find-key-single-btn" type="button"><span>选择音调</span></button>
          <span class="find-pick-sum" id="find-key-single-sum"></span>
        </div>
        <div class="find-row find-row-sub find-key-range" id="find-key-range" style="display: none">
          <button class="find-pick-btn find-pick-btn-sm" id="find-key-range-start-btn" type="button"><span>起点</span></button>
          <span class="find-pick-sum find-pick-sum-sm" id="find-key-range-start-sum"></span>
          <span class="find-range-tilde">~</span>
          <button class="find-pick-btn find-pick-btn-sm" id="find-key-range-end-btn" type="button"><span>终点</span></button>
          <span class="find-pick-sum find-pick-sum-sm" id="find-key-range-end-sum"></span>
        </div>

        <div class="find-row">
          <span class="find-row-label">音量</span>
          <div class="find-seg find-vel-mode-seg">
            <button class="find-seg-btn active" type="button" data-vel-mode="single">数值</button>
            <button class="find-seg-btn" type="button" data-vel-mode="range">范围</button>
          </div>
        </div>
        <div class="find-row find-row-sub find-vel-single" id="find-vel-single">
          <input class="assist-number find-num" type="number" id="find-vel-eq" min="0" max="100" step="1" placeholder="不限" />
        </div>
        <div class="find-row find-row-sub find-vel-range" id="find-vel-range" style="display: none">
          <input class="assist-number find-num" type="number" id="find-vel-min" min="0" max="100" step="1" />
          <span class="find-range-tilde">~</span>
          <input class="assist-number find-num" type="number" id="find-vel-max" min="0" max="100" step="1" />
        </div>

        <div class="find-result-bar">
          <button class="find-nav-btn" id="find-prev" type="button" title="上一个">&uarr;</button>
          <span class="find-count" id="find-result-count">0/0</span>
          <button class="find-nav-btn" id="find-next" type="button" title="下一个">&darr;</button>
          <button class="find-mini-btn find-select-all" id="find-select-all" type="button">全部选择</button>
          <button class="find-mini-btn" id="find-reset" type="button">重置</button>
          <button class="find-mini-btn" id="find-clear-all" type="button">清空</button>
        </div>

        <div class="find-replace-area" id="find-replace-area" style="display: none">
          <div class="find-sec-title">替换为</div>
          <div class="find-row">
            <span class="find-row-label">音色</span>
            <button class="find-pick-btn" id="find-replace-inst-btn" type="button"><span>选择音色</span></button>
            <span class="find-pick-sum" id="find-replace-inst-sum"></span>
          </div>
          <div class="find-row">
            <span class="find-row-label">音调</span>
            <button class="find-pick-btn" id="find-replace-key-btn" type="button"><span>选择音调</span></button>
            <span class="find-pick-sum" id="find-replace-key-sum"></span>
          </div>
          <div class="find-row">
            <span class="find-row-label">音量</span>
            <input class="assist-number find-num" type="number" id="find-replace-velocity" min="1" max="100" step="1" placeholder="不变" />
          </div>
          <div class="find-actions">
            <button class="find-mini-btn" id="find-replace-current" type="button">替换当前</button>
            <button class="find-mini-btn find-primary" id="find-replace-all" type="button">全部替换</button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>
