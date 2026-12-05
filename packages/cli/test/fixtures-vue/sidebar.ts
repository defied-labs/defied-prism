import { h } from "vue";
import type { VueFixture } from "../support/fixture-vue";

const icon = () => h("svg", { viewBox: "0 0 16 16", width: 16, height: 16 });

export default ((m, props) =>
  h(m.SidebarLayout, {}, () => [
    h(m.Sidebar, props, () => [
      h(m.SidebarHeader, {}, () => "Acme"),
      h(m.SidebarContent, {}, () =>
        h(m.SidebarGroup, {}, () => [
          h(m.SidebarGroupLabel, {}, () => "Platform"),
          h(m.SidebarMenu, {}, () => [
            h(m.SidebarItem, {}, () =>
              h(m.SidebarLink, { href: "/", badge: "3", active: true }, { default: () => "Dashboard", icon }),
            ),
            h(m.SidebarSubmenu, { defaultOpen: true }, () => [
              h(m.SidebarSubmenuTrigger, {}, { default: () => "Projects", icon }),
              h(m.SidebarSubmenuContent, {}, () =>
                h(m.SidebarItem, {}, () => h(m.SidebarLink, { href: "/alpha" }, () => "Alpha")),
              ),
            ]),
          ]),
        ]),
      ),
      h(m.SidebarFooter, {}, () => "Signed in"),
    ]),
    h(m.SidebarInset, {}, () => [h(m.SidebarTrigger), h("main", {}, "Page")]),
  ])) satisfies VueFixture;
