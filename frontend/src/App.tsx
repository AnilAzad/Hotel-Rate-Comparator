import { FormEvent, useEffect, useRef, useState } from 'react';

type Hotel = { hotelId: string; name: string; price: number; supplier: string };
type SearchState = { workflowId: string; status: string; bestHotel?: Hotel; alternatives?: Hotel[]; error?: string };
const API = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export default function App() {
  const [city, setCity] = useState('Bengaluru');
  const [checkIn, setCheckIn] = useState('2027-01-10');
  const [checkOut, setCheckOut] = useState('2027-01-12');
  const [search, setSearch] = useState<SearchState | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const abortPoll = useRef(false);

  useEffect(() => () => { abortPoll.current = true; }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(''); setSearch(null); setLoading(true); abortPoll.current = false;
    try {
      const response = await fetch(`${API}/api/search-hotels`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ city, checkIn, checkOut })
      });
      const started = await response.json();
      if (!response.ok) throw new Error(started.error ?? 'Could not start hotel search');
      const workflowId = started.workflowId as string;
      setSearch({ workflowId, status: 'RUNNING' });

      while (!abortPoll.current) {
        await new Promise((resolve) => setTimeout(resolve, 900));
        const statusResponse = await fetch(`${API}/api/search-hotels/${workflowId}`);
        const current = await statusResponse.json() as SearchState;
        setSearch(current);
        if (current.status !== 'RUNNING') {
          if (current.status !== 'COMPLETED') setError(current.error ?? `Search ${current.status.toLowerCase()}`);
          break;
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally { setLoading(false); }
  }

  async function cancelSearch() {
    if (!search?.workflowId) return;
    try {
      await fetch(`${API}/api/search-hotels/${search.workflowId}`, { method: 'DELETE' });
      abortPoll.current = true;
      setSearch((current) => current ? { ...current, status: 'CANCEL_REQUESTED' } : current);
      setLoading(false);
    } catch { setError('Unable to cancel this search'); }
  }

  return <main className="page">
    <section className="panel">
      <div className="eyebrow">SMART HOTEL SEARCH</div>
      <h1>Find your best hotel rate.</h1>
      <p className="intro">Compare live-style offers from two suppliers, orchestrated reliably with Temporal.</p>
      <form onSubmit={onSubmit}>
        <label>City<input value={city} onChange={(e) => setCity(e.target.value)} placeholder="Enter city" required minLength={2} /></label>
        <div className="dates">
          <label>Check-in<input type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} required /></label>
          <label>Check-out<input type="date" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} min={checkIn} required /></label>
        </div>
        <button disabled={loading}>{loading ? 'Searching suppliers…' : 'Compare hotel rates'}</button>
      </form>
      {loading && <div className="loading"><span className="spinner" /> Contacting Supplier A and Supplier B in parallel… <button className="cancel" type="button" onClick={cancelSearch}>Cancel</button></div>}
      {error && <div className="error" role="alert">{error}</div>}
      {search?.status === 'COMPLETED' && search.bestHotel && <section className="result">
        <div className="result-label">BEST AVAILABLE RATE</div>
        <h2>{search.bestHotel.name}</h2>
        <div className="price">₹{search.bestHotel.price.toFixed(2)} <small>/ night</small></div>
        <p className="supplier">Provided by {search.bestHotel.supplier}</p>
        {!!search.alternatives?.length && <div className="alternatives"><h3>Other offers</h3>{search.alternatives.map((hotel) => <div className="offer" key={`${hotel.supplier}-${hotel.hotelId}`}><span>{hotel.name} · {hotel.supplier}</span><strong>₹{hotel.price.toFixed(2)}</strong></div>)}</div>}
      </section>}
      {search?.status === 'CANCEL_REQUESTED' && <p className="muted">Cancellation requested.</p>}
    </section>
    <footer>Powered by Temporal.io · Node.js · React + TypeScript</footer>
  </main>;
}
