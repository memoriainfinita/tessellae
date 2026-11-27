<script setup>
import { ref } from 'vue';
const cuenta = ref(0);
const texto = ref('');
</script>

<template>
  <div>
    <button data-prueba="sumar" @click="cuenta++">Sumar</button>
    <span data-prueba="cuenta">{{ cuenta }}</span>
    <input data-prueba="texto" v-model="texto" />
    <span data-prueba="eco">{{ texto }}</span>
  </div>
</template>
