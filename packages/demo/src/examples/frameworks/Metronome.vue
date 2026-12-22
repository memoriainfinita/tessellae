<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { onUnmounted, shallowRef } from 'vue';
import { beat, studio } from './studio.ts';

const s = shallowRef(studio.get());
onUnmounted(studio.subscribe(() => (s.value = studio.get())));
</script>

<template>
  <div class="box">
    <ol class="beats" aria-label="Beats of the bar">
      <li v-for="n in 4" :key="n" :class="{ on: beat(s) === n }" :aria-current="beat(s) === n ? 'step' : undefined">{{ n }}</li>
    </ol>
    <p class="muted">{{ s.tempo }} BPM</p>
    <p class="muted made">Made with Vue</p>
  </div>
</template>
