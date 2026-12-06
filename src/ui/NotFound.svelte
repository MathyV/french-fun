<script lang="ts">
  let { message, onBack }: { message: string; onBack: () => void } = $props()
</script>

<div class="card">
  <h1>Oeps, die vinden we niet</h1>
  <p>{message}</p>
  <button type="button" class="button" onclick={onBack}>Terug</button>
</div>
