const tips = [
  { name: 'Water', details: 'Half a litre for each hour of walking' },
  { name: 'Signal', details: 'There is none after the second gate' },
  { name: 'Turning back', details: 'Leave the top by two in the afternoon' },
];

export default function Guide() {
  return (
    <main>
      <h1>Guide</h1>
      <p>Read this before you set off.</p>
      <dl>
        {tips.map(({ name, details }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{details}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
