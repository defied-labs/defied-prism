<script setup lang="ts">
import { ref } from "vue";
import { Alert, AlertAction, AlertContent, AlertDescription, AlertTitle } from "../../components/ui/alert";
import { Button } from "../../components/ui/button";

const visible = ref(true);
</script>

<template>
  <!-- No gap: it would stay while the alert collapses, then jump when it unmounts -->
  <div style="display: flex; flex-direction: column; width: 100%">
    <Alert status="danger" urgent :open="visible" @dismiss="visible = false">
      <AlertContent>
        <AlertTitle>Payment failed</AlertTitle>
        <AlertDescription>Your card was declined. Update it to keep your plan active.</AlertDescription>
      </AlertContent>
      <AlertAction>
        <Button size="sm" variant="outline">Update card</Button>
      </AlertAction>
    </Alert>
    <Button v-if="!visible" variant="outline" style="align-self: flex-start" @click="visible = true">Show alert</Button>
  </div>
</template>
