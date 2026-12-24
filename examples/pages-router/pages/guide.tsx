const tips = [
  { name: 'Salt', details: 'Add a little at a time and taste' },
  { name: 'Rice', details: 'Rinse it until the water runs clear' },
  { name: 'Onions', details: 'Low heat and ten minutes' },
];

export default function Guide() {
  return (
    <main>
      <h1>Guide</h1>
      <p>Small things that make cooking easier.</p>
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
