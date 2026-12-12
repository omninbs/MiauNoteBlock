<template>
  <!--
    创作辅助悬浮窗 (Vue)
    结构与 id 与原 index.html 一致: 各面板的显示切换、数值读写与按钮行为仍由
    10-assist.js 按 id / data-* 驱动, Vue 只负责稳定渲染这套控件。
  -->
  <div class="assist-panel" id="assist-panel" style="display:none;" aria-hidden="true">
    <div class="assist-panel-header" id="assist-panel-header">
      <i class="fa-solid fa-wand-magic-sparkles" style="margin-right:6px;"></i>
      <span>创作辅助</span>
      <button class="assist-panel-close" id="assist-panel-close" title="关闭">&times;</button>
    </div>
    <div class="assist-panel-body">
      <!-- 画笔/默认工具: 放置配置 -->
      <div class="assist-section" id="assist-section-brush" style="display:none;">
        <div class="assist-tabs">
          <button class="assist-tab active" data-assist-tab="normal">普通放置</button>
          <button class="assist-tab" data-assist-tab="sustain">延音放置</button>
        </div>
        <!-- 普通放置 -->
        <div class="assist-tab-body" id="assist-tab-normal">
          <div class="assist-row">
            <label>音符音量</label>
            <input class="assist-number" type="number" id="assist-normal-velocity" min="1" max="100" step="1">
          </div>
        </div>
        <!-- 延音放置 -->
        <div class="assist-tab-body" id="assist-tab-sustain" style="display:none;">
          <div class="assist-row">
            <label>预览显示</label>
            <button class="assist-toggle active" id="assist-sustain-preview" type="button">开</button>
          </div>
          <div class="assist-row">
            <label>延音长度 N</label>
            <input class="assist-number" type="number" id="assist-sustain-length" min="0" max="64" step="1">
          </div>
          <div class="assist-row"><label>延音质量</label></div>
          <div class="assist-seg" id="assist-quality-seg">
            <button class="assist-seg-btn active" data-assist-quality="max">最大质量</button>
            <button class="assist-seg-btn" data-assist-quality="medium">中质量</button>
            <button class="assist-seg-btn" data-assist-quality="low">低质量</button>
          </div>
          <div class="assist-row">
            <label>覆盖逻辑</label>
          </div>
          <div class="assist-seg" id="assist-overwrite-seg">
            <button class="assist-seg-btn active" data-assist-overwrite="overwrite">直接覆盖</button>
            <button class="assist-seg-btn" data-assist-overwrite="shrink">缩小长度</button>
            <button class="assist-seg-btn" data-assist-overwrite="skip">禁止覆盖</button>
          </div>
          <div class="assist-row" id="assist-shrink-gap-row" style="display:none;">
            <label>留空长度 K</label>
            <input class="assist-number" type="number" id="assist-sustain-gap" min="0" max="64" step="1">
          </div>
          <div class="assist-row"><label>带音量延音</label></div>
          <div class="assist-seg" id="assist-volmode-seg">
            <button class="assist-seg-btn active" data-assist-volmode="off">关闭</button>
            <button class="assist-seg-btn" data-assist-volmode="custom">自定义淡出</button>
            <button class="assist-seg-btn" data-assist-volmode="timbre">使用音色数据</button>
          </div>
          <div class="assist-fade-options" id="assist-fade-options" style="display:none;">
            <div class="assist-row">
              <label>最小音量</label>
              <input class="assist-number" type="number" id="assist-sustain-minvel" min="1" max="100" step="1">
            </div>
            <div class="assist-row"><label>淡出样式</label></div>
            <div class="assist-seg" id="assist-ease-seg">
              <button class="assist-seg-btn active" data-assist-ease="linear">线性</button>
              <button class="assist-seg-btn" data-assist-ease="easeIn">缓入</button>
              <button class="assist-seg-btn" data-assist-ease="easeOut">缓出</button>
              <button class="assist-seg-btn" data-assist-ease="quadIn">二次缓入</button>
              <button class="assist-seg-btn" data-assist-ease="quadOut">二次缓出</button>
            </div>
          </div>
        </div>
      </div>
      <!-- 橡皮工具: 清除配置 -->
      <div class="assist-section" id="assist-section-eraser" style="display:none;">
        <div class="assist-tabs">
          <button class="assist-tab active" data-assist-tab="single">单独擦除</button>
          <button class="assist-tab" data-assist-tab="area">区域清除</button>
          <button class="assist-tab" data-assist-tab="chain">连续清除</button>
        </div>
        <!-- 单独擦除 -->
        <div class="assist-tab-body" id="assist-tab-single">
          <div class="assist-row"><label>点击或拖动以删除单个音符</label></div>
        </div>
        <!-- 区域清除 -->
        <div class="assist-tab-body" id="assist-tab-area" style="display:none;">
          <div class="assist-row">
            <label>清除半径 R</label>
            <input class="assist-number" type="number" id="assist-area-radius" min="0" max="32" step="1">
          </div>
          <div class="assist-row"><label>区域形状</label></div>
          <div class="assist-seg" id="assist-area-shape-seg">
            <button class="assist-seg-btn active" data-assist-shape="circle">圆形</button>
            <button class="assist-seg-btn" data-assist-shape="square">正方形</button>
          </div>
        </div>
        <!-- 连续清除 -->
        <div class="assist-tab-body" id="assist-tab-chain" style="display:none;">
          <div class="assist-row"><label>同类判定 (AND)</label></div>
          <div class="assist-seg assist-chain-seg" id="assist-chain-similar-seg">
            <button class="assist-seg-btn" data-assist-similar="instrument">音色</button>
            <button class="assist-seg-btn" data-assist-similar="key">音调</button>
            <button class="assist-seg-btn" data-assist-similar="velocity">音量</button>
          </div>
          <div class="assist-row">
            <label>数量限制</label>
            <input class="assist-number" type="number" id="assist-chain-limit" min="1" max="1024" step="1">
          </div>
        </div>
      </div>
      <!-- 选择工具: 辅助功能 -->
      <div class="assist-section" id="assist-section-select" style="display:none;">
        <!-- 延音填充 -->
        <div class="assist-func-block">
          <div class="assist-func-title"><i class="fa-solid fa-fill-drip"></i> 延音填充</div>
          <div class="assist-func-desc">可视化调整间隔，实时预览填充后的疏密</div>
          <button class="assist-apply-btn" id="assist-open-sustain-fill" type="button">打开设置…</button>
        </div>
        <!-- 清除延音 -->
        <div class="assist-func-block">
          <div class="assist-func-title"><i class="fa-solid fa-eraser"></i> 清除延音</div>
          <div class="assist-func-desc">拖动滑块选择留空长度，预览截短效果</div>
          <button class="assist-apply-btn" id="assist-open-clear-sustain" type="button">打开设置…</button>
        </div>
        <!-- 音调偏移 -->
        <div class="assist-func-block">
          <div class="assist-func-title"><i class="fa-solid fa-music"></i> 音调偏移</div>
          <div class="assist-func-desc">用半音轨拖动选择升降幅度，支持预设</div>
          <button class="assist-apply-btn" id="assist-open-pitch-shift" type="button">打开设置…</button>
        </div>
        <!-- 上下起伏 -->
        <div class="assist-func-block">
          <div class="assist-func-title"><i class="fa-solid fa-arrows-up-down"></i> 上下起伏</div>
          <div class="assist-func-desc">在音轨矩阵中点亮每个音符的目标轨</div>
          <button class="assist-apply-btn" id="assist-open-arpeggio" type="button">打开设置…</button>
        </div>
        <!-- 查找音符 -->
        <button class="assist-find-btn" id="assist-find-btn" type="button">
          <i class="fa-solid fa-magnifying-glass" style="margin-right:6px;"></i>查找音符
        </button>
      </div>
      <!-- 演奏工具: 空状态 -->
      <div class="assist-section" id="assist-section-empty" style="display:none;">
        <div class="assist-empty">该工具暂无创作辅助功能</div>
      </div>
    </div>
  </div>
  <div class="assist-panel-mask" id="assist-panel-mask" style="display:none;"></div>
</template>
