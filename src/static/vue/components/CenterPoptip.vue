<template>
  <Teleport to="body">
    <div
      v-if="ui.centerPoptip.message"
      class="center-poptip"
      :class="{ 'center-poptip-show': ui.centerPoptip.visible }"
      role="status"
    >
      <i :class="ui.centerPoptip.icon"></i>
      <span>{{ ui.centerPoptip.message }}</span>
    </div>
  </Teleport>
</template>

<script setup>
import { ui } from '../store';
</script>
