import { useEffect } from 'react';
import AuthShell from '../../components/AuthShell';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useAppDispatch } from '~/hooks/useAppDispatch';
import { useAppSelector } from '~/hooks/useAppSelector';
import { confirmEmailChangeThunk, selectConfirmEmailChangeStatus, selectConfirmEmailChangeError } from './ConfirmEmailChangePage.duck';
import translations from '../../translations/en.json';

export default function ConfirmEmailChangePage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const status = useAppSelector(selectConfirmEmailChangeStatus);
  const error = useAppSelector(selectConfirmEmailChangeError);

  useEffect(() => {
    if (token) {
      dispatch(confirmEmailChangeThunk({ token }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (status === 'success') {
      const timer = setTimeout(() => {
        navigate('/login', { replace: true, state: { toast: translations.changeEmail.confirmed } });
      }, 1500);
      return () => {
        clearTimeout(timer);
      };
    }
  }, [status, navigate]);

  return (
    <AuthShell center>
      <h1 className="text-2xl font-bold text-base mb-4">{translations.changeEmail.title}</h1>

      {status === 'loading' && <p className="text-subtle">Confirming your email change…</p>}

      {status === 'success' && <p className="text-success font-medium">{translations.changeEmail.confirmed}</p>}

      {status === 'error' && (
        <div>
          <p className="text-danger mb-4">{error === 'email-already-in-use' ? translations.changeEmail.emailInUse : translations.changeEmail.invalidToken}</p>
          <Link to="/settings/profile" className="text-primary hover:underline text-sm underline">
            Back to settings
          </Link>
        </div>
      )}

      {status === 'idle' && !token && <p className="text-subtle">{translations.changeEmail.invalidToken}</p>}
    </AuthShell>
  );
}
