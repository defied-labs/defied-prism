import { createElement as h } from "react";
import type { Fixture } from "../support/fixture";

const icon = h("svg", { viewBox: "0 0 16 16", width: 16, height: 16 });

export default ((m, props) =>
  h(
    m.SidebarLayout,
    {},
    h(
      m.Sidebar,
      props,
      h(m.SidebarHeader, {}, "Acme"),
      h(
        m.SidebarContent,
        {},
        h(
          m.SidebarGroup,
          {},
          h(m.SidebarGroupLabel, {}, "Platform"),
          h(
            m.SidebarMenu,
            {},
            h(m.SidebarItem, {}, h(m.SidebarLink, { href: "/", icon, badge: "3", active: true }, "Dashboard")),
            h(
              m.SidebarSubmenu,
              { defaultOpen: true },
              h(m.SidebarSubmenuTrigger, { icon }, "Projects"),
              h(m.SidebarSubmenuContent, {}, h(m.SidebarItem, {}, h(m.SidebarLink, { href: "/alpha" }, "Alpha"))),
            ),
          ),
        ),
      ),
      h(m.SidebarFooter, {}, "Signed in"),
    ),
    h(m.SidebarInset, {}, h(m.SidebarTrigger), h("main", {}, "Page")),
  )) satisfies Fixture;
