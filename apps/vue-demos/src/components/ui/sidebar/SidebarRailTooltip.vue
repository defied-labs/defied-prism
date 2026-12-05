<script setup lang="ts">
import { Tooltip, TooltipContent, TooltipTrigger } from "../tooltip";
import { usePanel } from "./context";

/** Internal: in the rail, a tooltip names the entry its faded label no longer shows. */
const panel = usePanel("SidebarRailTooltip");
</script>

<template>
  <Tooltip v-if="panel.rail.value" :open-delay="300">
    <TooltipTrigger as-child><slot /></TooltipTrigger>
    <TooltipContent :side="panel.side.value === 'left' ? 'right' : 'left'"><slot name="label" /></TooltipContent>
  </Tooltip>
  <slot v-else />
</template>
