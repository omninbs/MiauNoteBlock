<template>
  <Teleport to="body">
    <div id="toast-container">
      <ToastItem v-for="item in ui.toasts" :key="item.id" :item="item" />
    </div>
  </Teleport>
</template>

<script setup>
import { ui } from '../store';
import ToastItem from './ToastItem.vue';
</script>
