import { useEffect } from 'react';
import AuthShell from '../../components/AuthShell';
import { Link, useNavigate } from 'react-router-dom';
import { useAppDispatch } from '~/hooks/useAppDispatch';
import { useAppSelector } from '~/hooks/useAppSelector';
import { loginThunk, selectAuthStatus, selectAuthError } from '../../duck/authDuck';
import LoginForm from '../../components/LoginForm';
import config from '~/config';
import translations from '../../translations/en.json';

export default function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const status = useAppSelector(selectAuthStatus);
  const apiError = useAppSelector(selectAuthError);

  // Redirect on successful login
  useEffect(() => {
    if (status === 'authenticated') {
      navigate('/workspaces', { replace: true });
    }
  }, [status, navigate]);

  const handleSubmit = async (email: string, password: string) => {
    await dispatch(loginThunk({ email, password }));
  };

  return (
    <AuthShell>
      <h1 className="mb-1.5 text-[28px] font-semibold tracking-[-0.02em] text-base">{translations.login.title}</h1>
      <p className="text-subtle text-sm mb-6">{translations.login.subtitle}</p>

      <LoginForm onSubmit={handleSubmit} isLoading={status === 'loading'} apiError={apiError} />

      <p className="text-muted text-sm text-center mt-4">
        <Link to="/forgot-password" className="text-primary hover:underline font-medium">
          {translations.loginPage.forgotPassword}
        </Link>
      </p>

      <p className="text-muted text-sm text-center mt-4">
        {config.allowPublicAccess ? translations.login.noAccount : 'Belongs to our company?'}{' '}
        <Link to="/signup" className="text-primary hover:underline font-medium">
          {translations.login.signUp}
        </Link>
      </p>
    </AuthShell>
  );
}
