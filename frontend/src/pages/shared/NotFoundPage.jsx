import { Link } from 'react-router-dom';
import { Button } from '../../components/common/Button';

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
      <p className="text-sm font-semibold text-indigo-600">404</p>
      <h1 className="mt-2 text-2xl font-bold text-slate-900">Page not found</h1>
      <p className="mt-1 text-sm text-slate-600">
        The route you requested does not exist in this DigiLocker workspace.
      </p>
      <Link to="/" className="mt-6">
        <Button>Return home</Button>
      </Link>
    </div>
  );
}
