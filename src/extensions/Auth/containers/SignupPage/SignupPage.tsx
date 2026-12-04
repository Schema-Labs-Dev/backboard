import { useEffect } from 'react';
import AuthShell from '../../components/AuthShell';
import { Link, useNavigate } from 'react-router-dom';
import { useAppDispatch } from '~/hooks/useAppDispatch';
import { useAppSelector } from '~/hooks/useAppSelector';
import { signupThunk, selectAuthStatus, selectAuthError, selectPendingEmail } from '../../duck/authDuck';
import SignupForm from '../../components/SignupForm';
import VerificationPending from '../../components/VerificationPending';
import translations from '../../translations/en.json';

export default function SignupPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const status = useAppSelector(selectAuthStatus);
  const apiError = useAppSelector(selectAuthError);
  const pendingEmail = useAppSelector(selectPendingEmail);

  // Auto-redirect after successful signup (signupThunk logs the user in)
  useEffect(() => {
    if (status === 'authenticated') {
      navigate('/workspaces', { replace: true });
    }
  }, [status, navigate]);

  const handleSubmit = async (name: string, email: string, password: string) => {
    await dispatch(signupThunk({ name, email, password }));
  };

  // Show verification pending screen after signup when email verification is required
  if (status === 'pending-verification' && pendingEmail) {
    return (
      <AuthShell>
        <h1 className="text-2xl font-bold text-base mb-4">{translations.verifyEmail.title}</h1>
        <VerificationPending email={pendingEmail} />
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <h1 className="mb-1.5 text-[28px] font-semibold tracking-[-0.02em] text-base">{translations.signup.title}</h1>
      <p className="text-subtle text-sm mb-6">{translations.signup.subtitle}</p>

      <SignupForm onSubmit={handleSubmit} isLoading={status === 'loading'} apiError={apiError} />

      <p className="text-muted text-sm text-center mt-6">
        {translations.signup.haveAccount}{' '}
        <Link to="/login" className="text-primary hover:underline font-medium">
          {translations.signup.signIn}
        </Link>
      </p>
    </AuthShell>
  );
}
