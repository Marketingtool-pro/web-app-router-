import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { getFreshAppwriteJwt } from '@/utils/api/appwriteJwt';

// @project
import AdsConnectStatus from '@/components/AdsConnectStatus';
import { AUTH_USER_KEY } from '@/config';
import { connectGoogleAds } from '@/utils/adsConnection';

/***************************  GOOGLE ADS CONNECT CALLBACK  ***************************/

export default function GoogleAdsCallback() {
  const navigate = useNavigate();
  const [status, setStatus] = useState('connecting');
  const [error, setError] = useState('');

  useEffect(() => {
    const handleCallback = async () => {
      // Google auth code flow returns code in URL query params
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const state = params.get('state');
      const errorParam = params.get('error');
      const savedState = sessionStorage.getItem('google_ads_state');

      if (errorParam) {
        setStatus('error');
        setError(`Google authorization failed: ${errorParam}`);
        return;
      }

      if (!code) {
        setStatus('error');
        setError('No authorization code received from Google.');
        return;
      }

      if (state !== savedState) {
        setStatus('error');
        setError('Invalid state. Please try again.');
        return;
      }

      sessionStorage.removeItem('google_ads_state');

      // Get current user
      const stored = localStorage.getItem(AUTH_USER_KEY);
      const userData = stored ? JSON.parse(stored) : null;
      const userId = userData?.id;

      if (!userId) {
        setStatus('error');
        setError('Not logged in. Please log in first.');
        return;
      }

      // Exchange the code on the server; success is shown only when it is confirmed.
      try {
        const jwt = await getFreshAppwriteJwt();
        await connectGoogleAds({
          code,
          redirectUri: `${window.location.origin}/oauth/google-ads`,
          userId,
          appwriteJwt: jwt,
          authJwt: jwt
        });
      } catch (err) {
        setStatus('error');
        setError(`Google Ads could not be connected: ${err?.message || 'unknown error'}. Please try again.`);
        return;
      }

      setStatus('success');
      setTimeout(() => navigate('/dashboard', { replace: true }), 1200);
    };

    handleCallback();
  }, [navigate]);

  return (
    <AdsConnectStatus
      status={status}
      error={error}
      connectingTitle="Connecting your Google Ads account..."
      connectingText="Syncing your Google Ads accounts and campaign data."
      successTitle="Google Ads connected!"
    />
  );
}
