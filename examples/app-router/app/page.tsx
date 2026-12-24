import Link from 'next/link';

const trails = [
  { name: 'Ridge loop', details: '6 km, steep at the start, wide views from the top' },
  { name: 'Lake path', details: '4 km, flat, good after rain' },
  { name: 'Old quarry', details: '9 km, bring a light for the tunnel' },
];

export default function Home() {
  return (
    <main>
      <h1>Trail notes</h1>
      <p>Three walks for a free morning.</p>
      <dl>
        {trails.map(({ name, details }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{details}</dd>
          </div>
        ))}
      </dl>
      <Link href="/guide">Read the guide</Link>
    </main>
  );
}
