import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';

type Ranking = { teamName: string; totalPoints: number; rank: number };

export default function Leaderboard() {
  const [rankings, setRankings] = useState<Ranking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getJson<{ leaderboard: Ranking[] }>('/api/leaderboard')
      .then((data) => setRankings(data.leaderboard))
      .catch((requestError: Error) => setError(requestError.message))
      .finally(() => setLoading(false));
  }, []);

  return <section className="card h-100"><div className="card-body">
    <h2 className="h4">Leaderboard</h2>
    {loading && <p role="status">Loading leaderboard...</p>}
    {!loading && error && <p role="alert">Unable to load leaderboard: {error}</p>}
    {!loading && !error && rankings.length === 0 && <p>No leaderboard rankings found.</p>}
    {!loading && !error && rankings.length > 0 && <ol>{rankings.map((ranking) =>
      <li key={ranking.rank}>{ranking.teamName}: {ranking.totalPoints} points</li>
    )}</ol>}
  </div></section>;
}
