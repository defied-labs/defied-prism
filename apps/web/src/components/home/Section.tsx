export default function Section({
  id,
  title,
  lead,
  band = false,
  children,
}: {
  id: string;
  title: React.ReactNode;
  lead?: React.ReactNode;
  band?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`scroll-mt-16 py-16 sm:py-20 ${band ? "bg-muted/40" : ""}`}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 id={`${id}-title`} className="max-w-3xl font-lora text-3xl leading-tight">
          {title}
        </h2>
        {lead && <p className="mt-3 max-w-2xl text-muted-foreground">{lead}</p>}
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}
