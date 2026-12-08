<script setup lang="ts">
import { Tab, TabList, TabPanel, Tabs } from "../../components/ui/tabs";
</script>

<template>
  <Tabs default-value="overview" motion="slide">
    <TabList aria-label="Release">
      <Tab value="overview">Overview</Tab>
      <Tab value="changes">Changes</Tab>
      <Tab value="upgrade">Upgrade</Tab>
    </TabList>
    <TabPanel value="overview">Tabs gains a motion prop: cross-fade, slide or none.</TabPanel>
    <TabPanel value="changes">Panels slide toward the tab you picked, and only while they move.</TabPanel>
    <TabPanel value="upgrade">Nothing to change: cross-fade is the default.</TabPanel>
  </Tabs>
</template>
