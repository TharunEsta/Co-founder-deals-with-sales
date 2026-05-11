interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  description: string;
}

export function SectionHeading({ eyebrow, title, description }: SectionHeadingProps) {
  return (
    <div className="space-y-2">
      {eyebrow ? <div className="text-xs uppercase tracking-[0.3em] text-primary">{eyebrow}</div> : null}
      <div className="text-2xl font-semibold text-white">{title}</div>
      <div className="max-w-2xl text-sm text-slate-400">{description}</div>
    </div>
  );
}

