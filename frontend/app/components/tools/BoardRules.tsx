export function BoardRules({ title, rules }: { title: string; rules: string[] }) {
  return (
    <section className="rounded-ctl bg-note px-3.5 py-3">
      <h2 className="font-display text-base font-extrabold">{title}</h2>
      <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-small">
        {rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
    </section>
  );
}
