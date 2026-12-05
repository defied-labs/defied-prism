<script setup lang="ts">
import { Button } from "../../components/ui/button";
</script>

<template>
  <div style="display: flex; gap: 0.5rem">
    <Button as-child>
      <a href="#installation">Get started</a>
    </Button>
    <Button as-child variant="outline">
      <a href="https://github.com/defied-labs/defied-prism" target="_blank" rel="noreferrer">GitHub</a>
    </Button>
  </div>
</template>
