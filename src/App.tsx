import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Bunu } from './ui/brand';

const Home = lazy(() => import('./pages/Home'));
const Host = lazy(() => import('./pages/Host'));
const HostRoom = lazy(() => import('./pages/HostRoom'));
const Tv = lazy(() => import('./pages/Tv'));
const Play = lazy(() => import('./pages/Play'));
const Practice = lazy(() => import('./pages/Practice'));
const LocalHost = lazy(() => import('./pages/LocalHost'));
const LocalTv = lazy(() => import('./pages/LocalTv'));
const NotFound = lazy(() => import('./pages/NotFound'));

export function Loading({ text = 'Calentando el aceite…' }: { text?: string }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 bg-night p-8 text-center">
      <div className="animate-bob">
        <Bunu size={120} />
      </div>
      <div className="font-display text-2xl text-gold-2">{text}</div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/host" element={<Host />} />
          <Route path="/host/:roomId" element={<HostRoom />} />
          <Route path="/tv/:roomCode" element={<Tv />} />
          <Route path="/play" element={<Play />} />
          <Route path="/play/:roomCode" element={<Play />} />
          <Route path="/practice" element={<Practice />} />
          <Route path="/local" element={<LocalHost />} />
          <Route path="/local/tv" element={<LocalTv />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
