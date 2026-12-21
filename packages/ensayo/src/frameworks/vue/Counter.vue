<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { usePanel } from '@tessellae/vue';
import { inject, ref } from 'vue';

const { state, setState } = usePanel<number>();
const project = inject('project', ref('(none)'));
</script>

<template>
  <div class="panel">
    <p>Vue. Project: {{ project }}</p>
    <p>Count: <output>{{ state ?? 0 }}</output></p>
    <button type="button" @click="setState((state ?? 0) + 1)">Add one</button>
    <label>Not saved <input /></label>
  </div>
</template>
