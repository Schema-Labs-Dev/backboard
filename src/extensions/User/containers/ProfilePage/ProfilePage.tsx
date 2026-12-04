// ProfilePage — settings page for avatar, nickname, and email.
import { useCallback, useEffect, useState } from 'react';
import { useAppDispatch } from '~/hooks/useAppDispatch';
import { useAppSelector } from '~/hooks/useAppSelector';
import { fetchProfileThunk, selectProfile, selectProfileStatus } from './ProfilePage.duck';
import AvatarUploader from '../../components/AvatarUploader';
import ProfileForm from '../../components/ProfileForm';
import translations from '../../translations/en.json';
import Spinner from '~/common/components/Spinner';
import { Page, PageHeader, Panel, PanelHeader } from '~/common/components/ui';
import ChangeEmailForm from '~/extensions/Auth/components/ChangeEmailForm';
import ToastRegion from '~/common/components/ToastRegion';
import type { ToastItem } from '~/common/components/Toast';

export default function ProfilePage() {
  const dispatch = useAppDispatch();
  const profile = useAppSelector(selectProfile);
  const status = useAppSelector(selectProfileStatus);
  const [displayEmail, setDisplayEmail] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const addToast = useCallback((message: string, variant: ToastItem['variant'] = 'success') => {
    const id = crypto.randomUUID();
    setToasts((prev) => [...prev, { id, message, variant }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    void dispatch(fetchProfileThunk());
  }, [dispatch]);

  useEffect(() => {
    if (profile?.email) setDisplayEmail(profile.email);
  }, [profile?.email]);

  if (status === 'loading' && !profile) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner size="lg" className="text-primary" />
      </div>
    );
  }

  if (!profile) return null;

  return (
    <>
      <Page>
        <PageHeader title="Your profile" description="How you appear to the team on Backboard." />

        <div className="grid gap-6">
          <Panel>
            <PanelHeader title="Profile" hint="Your photo, name and the @handle people mention you with." />
            <div className="grid gap-6 px-5 py-5">
              <AvatarUploader avatarUrl={profile.avatar_url} name={profile.name} />
              <div className="max-w-md">
                <ProfileForm user={profile} />
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Email address" hint={`You sign in with ${displayEmail ?? profile.email}.`} />
            <div className="max-w-md px-5 py-5">
              <ChangeEmailForm
                currentEmail={displayEmail ?? profile.email}
                onSuccess={(newEmail) => {
                  setDisplayEmail(newEmail);
                  addToast('Email address updated successfully.');
                }}
                onPending={(pendingEmail) => {
                  addToast(
                    `Confirmation email sent to ${pendingEmail}. Click the link to complete the change.`
                  );
                }}
              />
            </div>
          </Panel>
        </div>
      </Page>

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
