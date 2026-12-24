import Link from 'next/link';

const recipes = [
  { name: 'Tomato soup', details: '25 minutes, serves four' },
  { name: 'Lemon rice', details: '20 minutes, serves two' },
  { name: 'Bean stew', details: '30 minutes, serves four' },
];

export default function Home() {
  return (
    <main>
      <h1>Recipe box</h1>
      <p>Dinners that take half an hour.</p>
      <dl>
        {recipes.map(({ name, details }) => (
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
