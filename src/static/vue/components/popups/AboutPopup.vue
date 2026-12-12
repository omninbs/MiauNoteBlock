<template>
  <!--
    关于弹窗 (Vue 静态外壳)
    结构与 id 与原 index.html 完全一致, 逻辑仍由原生模块驱动;
    Vue 只负责渲染, 模板保持静态, 避免与原生 DOM 操作互相覆盖。
  -->
  <Teleport to="body">
        <div class="popup" id="about-popup" style="display:none;">
            <div class="popup-content" style="max-width:380px;">
                <div class="settings-header">
                    <i class="fa-solid fa-circle-info"></i>
                    <h4>关于 MiauNoteBlock</h4>
                    <button class="settings-close-btn" id="about-close-x">&times;</button>
                </div>
                <div class="settings-body about-body">
                    <div class="about-brand">
                        <img :src="logoSrc" alt="MiauNoteBlock" class="about-logo">
                        <div class="about-brand-copy">
                            <h3>MiauNoteBlock</h3>
                            <p>基于 Web 的 Minecraft 音符盒编辑器</p>
                        </div>
                    </div>
                    <div class="about-details">
                        <p class="about-capabilities">支持 NBS 格式导入/导出、MIDI 导入和钢琴卷帘编辑</p>
                        <p>版本: <strong id="about-version">4.1.0.0</strong></p>
                        <!-- 服务器部署独有: 提供者名称由 config.yaml 的 provider.name 决定, 留空时整行隐藏 -->
                        <p id="about-provider" style="display:none;">服务器提供者: <strong id="about-provider-name"></strong></p>
                        <p>开发者: <strong>COM1919</strong></p>
                        <p>QQ群: <a href="https://qm.qq.com/q/HY3Wxsgy0" target="_blank" rel="noopener noreferrer"><strong>2156069838</strong></a></p>
                        <p>反馈邮箱: <a href="mailto:3451392772@qq.com">3451392772@qq.com</a></p>
                        <p>开源地址: <a href="https://github.com/COM1919/MiauNoteBlock" target="_blank" rel="noopener noreferrer">github.com/COM1919/MiauNoteBlock <i class="fa-solid fa-arrow-up-right-from-square"></i></a></p>
                    </div>
                </div>
                <div class="popup-actions">
                    <button class="popup-btn popup-btn-primary" id="about-close-btn" style="margin:0 auto;">关闭</button>
                </div>
            </div>
        </div>
  </Teleport>
</template>

<script setup>
// 资源路径交给 STATIC_BASE, 与 file:// 直开和部署到服务器两种情况保持一致
const logoSrc = (window.STATIC_BASE || '/static') + '/logo.png';
</script>
