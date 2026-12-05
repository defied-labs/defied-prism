import {
  Sidebar,
  SidebarContent,
  SidebarInset,
  SidebarItem,
  SidebarLayout,
  SidebarLink,
  SidebarMenu,
  SidebarTrigger,
} from "@/components/ui/Sidebar";

export default function SidebarOffcanvas() {
  return (
    <SidebarLayout style={{ minHeight: 0, height: "20rem" }}>
      <Sidebar side="right" collapsible="offcanvas" style={{ height: "100%" }}>
        <SidebarContent aria-label="Document">
          <SidebarMenu>
            <SidebarItem>
              <SidebarLink href="#" active>
                Overview
              </SidebarLink>
            </SidebarItem>
            <SidebarItem>
              <SidebarLink href="#">Installation</SidebarLink>
            </SidebarItem>
            <SidebarItem>
              <SidebarLink href="#">API reference</SidebarLink>
            </SidebarItem>
          </SidebarMenu>
        </SidebarContent>
      </Sidebar>
      <SidebarInset>
        <header style={{ display: "flex", justifyContent: "flex-end", padding: "0.5rem" }}>
          <SidebarTrigger aria-label="Toggle outline" />
        </header>
        <main style={{ padding: "1rem" }}>The outline slides fully away and leaves the page the whole width.</main>
      </SidebarInset>
    </SidebarLayout>
  );
}
