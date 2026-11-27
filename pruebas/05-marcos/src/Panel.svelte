<script>
  let cuenta = $state(0);
  let texto = $state('');
</script>

<div>
  <button data-prueba="sumar" onclick={() => cuenta++}>Sumar</button>
  <span data-prueba="cuenta">{cuenta}</span>
  <input data-prueba="texto" bind:value={texto} />
  <span data-prueba="eco">{texto}</span>
</div>
