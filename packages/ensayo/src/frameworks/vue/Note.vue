<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { usePanel } from '@tessellae/vue';
import { computed, ref, watch } from 'vue';
import type { NoteState } from '../dock.ts';

const panel = usePanel<NoteState>();
const saved = computed(() => panel.state.value?.text ?? '');
const text = ref(saved.value);
watch([text, saved], () => panel.setDecorations({ modified: text.value !== saved.value }));
panel.onClose(() => text.value === saved.value || confirm('Close without saving?'));
</script>

<template>
  <div class="panel">
    <textarea v-model="text" aria-label="Note text"></textarea>
    <button type="button" @click="panel.setState({ text })">Save</button>
  </div>
</template>
