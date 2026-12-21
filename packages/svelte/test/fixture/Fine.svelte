<script>
  let broken = $state(false);
  function fine() {
    if (broken) throw new Error('broke later');
    return 'Fine';
  }
</script>

<div>
  <p data-test="fine">{fine()}</p>
  <button data-test="break" onclick={() => (broken = true)}>Break</button>
</div>
