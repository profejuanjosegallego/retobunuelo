import { Link } from 'react-router-dom';
import { Bunu } from '../ui/brand';

export default function NotFound() {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-6 p-8 text-center">
      <Bunu size={160} mood="shock" />
      <h1 className="title-stroke text-5xl">¡Se nos quemó el buñuelo!</h1>
      <p className="text-lg text-cream/80">Esta página no existe.</p>
      <Link to="/" className="btn-game">Volver al inicio</Link>
    </div>
  );
}
