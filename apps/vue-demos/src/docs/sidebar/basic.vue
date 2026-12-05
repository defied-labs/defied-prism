<script setup lang="ts">
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarItem,
  SidebarLayout,
  SidebarLink,
  SidebarMenu,
  SidebarSubmenu,
  SidebarSubmenuContent,
  SidebarSubmenuTrigger,
  SidebarTrigger,
} from "../../components/ui/sidebar";
</script>

<template>
  <SidebarLayout :style="{ minHeight: 0, height: '26rem' }">
    <Sidebar aria-label="Workspace" :style="{ height: '100%' }">
      <SidebarHeader><strong>Acme</strong></SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Platform</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarItem>
              <SidebarLink href="#" active>
                <template #icon>
                  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 7 8 2.5 13.5 7v6.5h-11Z" /></svg>
                </template>
                Dashboard
              </SidebarLink>
            </SidebarItem>
            <SidebarItem>
              <SidebarLink href="#" badge="12">
                <template #icon>
                  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 3.5h11v9h-11ZM2.5 6h11" /></svg>
                </template>
                Inbox
              </SidebarLink>
            </SidebarItem>
            <SidebarSubmenu default-open>
              <SidebarSubmenuTrigger>
                <template #icon>
                  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4h4l1.5 1.5h5.5v7h-11Z" /></svg>
                </template>
                Projects
              </SidebarSubmenuTrigger>
              <SidebarSubmenuContent>
                <SidebarItem><SidebarLink href="#">Prism</SidebarLink></SidebarItem>
                <SidebarItem><SidebarLink href="#">Web Configs</SidebarLink></SidebarItem>
              </SidebarSubmenuContent>
            </SidebarSubmenu>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarItem>
            <SidebarLink href="#">
              <template #icon>
                <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2" /></svg>
              </template>
              Settings
            </SidebarLink>
          </SidebarItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
    <SidebarInset>
      <header :style="{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.5rem' }">
        <SidebarTrigger />
        <span>Dashboard</span>
      </header>
      <main :style="{ padding: '1rem' }">Collapse the sidebar to a rail of icons; hover one for its name.</main>
    </SidebarInset>
  </SidebarLayout>
</template>
