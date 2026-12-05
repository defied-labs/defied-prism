import { Button } from "@/components/ui/Button";

export default function ButtonAsLink() {
  return (
    <div style={{ display: "flex", gap: "0.5rem" }}>
      <Button asChild>
        <a href="#installation">Get started</a>
      </Button>
      <Button asChild variant="outline">
        <a href="https://github.com/defied-labs/defied-prism" target="_blank" rel="noreferrer">
          GitHub
        </a>
      </Button>
    </div>
  );
}
