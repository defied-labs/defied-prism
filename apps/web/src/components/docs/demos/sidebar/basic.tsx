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
} from "@/components/ui/Sidebar";

const icon = (d: string) => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

export default function SidebarBasic() {
  return (
    <SidebarLayout style={{ minHeight: 0, height: "26rem" }}>
      <Sidebar aria-label="Workspace" style={{ height: "100%" }}>
        <SidebarHeader>
          <strong>Acme</strong>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Platform</SidebarGroupLabel>
            <SidebarMenu>
              <SidebarItem>
                <SidebarLink href="#" icon={icon("M2.5 7 8 2.5 13.5 7v6.5h-11Z")} active>
                  Dashboard
                </SidebarLink>
              </SidebarItem>
              <SidebarItem>
                <SidebarLink href="#" icon={icon("M2.5 3.5h11v9h-11ZM2.5 6h11")} badge="12">
                  Inbox
                </SidebarLink>
              </SidebarItem>
              <SidebarSubmenu defaultOpen>
                <SidebarSubmenuTrigger icon={icon("M2.5 4h4l1.5 1.5h5.5v7h-11Z")}>Projects</SidebarSubmenuTrigger>
                <SidebarSubmenuContent>
                  <SidebarItem>
                    <SidebarLink href="#">Prism</SidebarLink>
                  </SidebarItem>
                  <SidebarItem>
                    <SidebarLink href="#">Web Configs</SidebarLink>
                  </SidebarItem>
                </SidebarSubmenuContent>
              </SidebarSubmenu>
            </SidebarMenu>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <SidebarMenu>
            <SidebarItem>
              <SidebarLink href="#" icon={icon("M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2")}>
                Settings
              </SidebarLink>
            </SidebarItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.5rem" }}>
          <SidebarTrigger />
          <span>Dashboard</span>
        </header>
        <main style={{ padding: "1rem" }}>Collapse the sidebar to a rail of icons; hover one for its name.</main>
      </SidebarInset>
    </SidebarLayout>
  );
}
