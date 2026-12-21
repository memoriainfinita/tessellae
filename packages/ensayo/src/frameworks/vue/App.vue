<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import type { Dock } from '@tessellae/core';
import { LayoutButton, TessellaeDock, useDockState } from '@tessellae/vue';
import { provide, ref } from 'vue';
import { newNote, onScreen } from '../dock.ts';
import About from './About.vue';
import Counter from './Counter.vue';
import Note from './Note.vue';

const { dock } = defineProps<{ dock: Dock }>();
const project = ref('Atlas');
const shown = ref(true);
provide('project', project);
const n = useDockState(() => dock, (_state, d) => onScreen(d));
const panels = { counter: Counter, about: About, note: Note };
</script>

<template>
  <div class="bar">
    <LayoutButton :dock="dock" />
    <button type="button" @click="newNote(dock)">New note</button>
    <label>Project <input v-model="project" /></label>
    <label><input v-model="shown" type="checkbox" /> Show the dock</label>
    <span>On screen: <output>{{ n }}</output></span>
  </div>
  <main>
    <TessellaeDock v-if="shown" :dock="dock" class="dock" :panels="panels">
      <template #header-actions="{ group }">
        <button v-if="group === 'docs'" type="button" @click="newNote(dock)">Add note</button>
      </template>
    </TessellaeDock>
  </main>
</template>
