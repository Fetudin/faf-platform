export default function Paragraphs({ text }) {
  return <div className="pub-prose">{String(text || '').split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>;
}