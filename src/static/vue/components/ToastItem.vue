<template>
  <div
    class="toast"
    :class="[item.type, { 'toast-show': shown && !item.leaving }]"
    role="status"
  >
    <i :class="item.icon" style="margin-right: 8px"></i>
    <span class="toast-message">{{ item.message }}</span>
    <div v-if="item.progress !== null" class="toast-progress">
      <div class="toast-progress-fill" :style="{ width: item.progress + '%' }"></div>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';

defineProps({ item: { type: Object, required: true } });

const shown = ref(false);
onMounted(() => {
  requestAnimationFrame(() => { shown.value = true; });
});
</script>
