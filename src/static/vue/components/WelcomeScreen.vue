<template>
  <!--
    欢迎引导界面 (Vue)
    左右两栏结构与 id 与原 index.html 一致: 版本号、最近歌曲列表与各入口按钮的
    行为仍由 08-app-init.js / 32-storage.js 按 id 驱动。
  -->
  <div class="welcome-overlay" id="welcome-screen" style="display:none;">
    <div class="welcome-card" role="dialog" aria-label="欢迎使用 MiauNoteBlock">
      <!-- 左栏: 品牌与项目信息 -->
      <div class="welcome-side">
        <img :src="logoSrc" alt="MiauNoteBlock" class="welcome-logo">
        <h2 class="welcome-title">MiauNoteBlock</h2>
        <p class="welcome-version">
          <span class="welcome-version-label">版本</span>
          <span id="welcome-version">4.1.0.0</span>
        </p>
        <p class="welcome-version-state">已为最新版本！</p>
        <!-- 服务器部署独有: 提供者名称由 config.yaml 的 provider.name 决定, 留空时整行隐藏 -->
        <p class="welcome-provider" id="welcome-provider" style="display:none;">
          <span>服务器提供者: <strong id="welcome-provider-name"></strong></span>
        </p>
        <p class="welcome-tagline">一个开源的 Minecraft 音乐制作软件</p>
        <a class="welcome-link" href="https://webnbs.com" target="_blank" rel="noopener noreferrer">
          webnbs.com
        </a>
        <div class="welcome-social">
          <p class="welcome-social-title">关注 MiauNoteBlock：</p>
          <p class="welcome-social-row">
            <a href="https://github.com/COM1919/MiauNoteBlock" target="_blank" rel="noopener noreferrer">GitHub</a>
            <span class="welcome-sep">|</span>
            <a href="mailto:3451392772@qq.com">反馈邮箱</a>
            <span class="welcome-sep">|</span>
            <a class="welcome-social-text" href="https://qm.qq.com/q/HY3Wxsgy0" target="_blank" rel="noopener noreferrer">QQ 群 2156069838</a>
          </p>
        </div>
      </div>

      <!-- 右栏: 操作入口 -->
      <div class="welcome-main">
        <p class="welcome-prompt">要做什么？</p>

        <button class="welcome-action" id="welcome-new" type="button">
          <i class="fa-solid fa-plus"></i>
          <span>创建歌曲</span>
        </button>

        <button class="welcome-action" id="welcome-open" type="button">
          <i class="fa-regular fa-folder-open"></i>
          <span>打开歌曲</span>
        </button>

        <div class="welcome-recent">
          <p class="welcome-recent-title">最近歌曲：</p>
          <div class="welcome-recent-list" id="welcome-recent-list"></div>
        </div>

        <a class="welcome-action" id="welcome-community" href="https://bbs.webnbs.com" target="_blank" rel="noopener noreferrer">
          <i class="fa-solid fa-comments"></i>
          <span class="welcome-action-text">
            <span class="welcome-action-title">红石音乐社区<span class="welcome-new-badge">NEW</span></span>
            <span class="welcome-action-sub">前往 bbs.webnbs.com</span>
          </span>
        </a>

        <button class="welcome-action" id="welcome-midi" type="button">
          <i class="fa-solid fa-file-audio"></i>
          <span>从 MIDI 文件生成</span>
        </button>

        <button class="welcome-action welcome-action-primary" id="welcome-resume" type="button">
          <i class="fa-solid fa-clock-rotate-left"></i>
          <span>打开上一次的项目</span>
          <span class="welcome-resume-hint" id="welcome-resume-hint"></span>
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
// 相对路径会被构建器重写, 统一走 STATIC_BASE 以兼容 file:// 与服务器部署
const logoSrc = (window.STATIC_BASE || '/static') + '/logo.png';
</script>
