<!-- SPDX-License-Identifier: GPL-3.0-or-later -->
<script setup lang="ts">
import { usePanel } from '@tessellae/vue';

const { fail } = usePanel();
const breakIt = () => fail(new Error('Broken on purpose.'));
</script>

<template>
  <div class="panel">
    <p>A panel made with Vue.</p>
    <button type="button" @click="breakIt">Break it</button>
  </div>
</template>
