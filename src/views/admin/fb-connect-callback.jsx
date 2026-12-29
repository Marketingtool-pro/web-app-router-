import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { getFreshAppwriteJwt } from '@/utils/api/appwriteJwt';
import { connectFacebookAds } from '@/utils/adsConnection';

// @project
import AdsConnectStatus from '@/components/AdsConnectStatus';
import { AUTH_USER_KEY } from '@/config';

/***************************  FB CONNECT CALLBACK  ***************************/

export default function FbConnectCallback() {
  const navigate = useNavigate();
  const [status, setStatus] = useState('connecting');
  const [error, setError] = useState('');

  useEffect(() => {
    const handleCallback = async () => {
      // Facebook implicit grant returns token in URL hash
      const hash = window.location.hash.substring(1);
      const params = new URLSearchParams(hash);
      const accessToken = params.get('access_token');
      const state = params.get('state');
      const savedState = sessionStorage.getItem('fb_ads_state');

      if (!accessToken) {
        setStatus('error');
        setError('No access token received from Facebook.');
        return;
      }

      if (state !== savedState) {
        setStatus('error');
        setError('Invalid state. Please try again.');
        return;
      }

      sessionStorage.removeItem('fb_ads_state');

      // Get current user
      const stored = localStorage.getItem(AUTH_USER_KEY);
      const userData = stored ? JSON.parse(stored) : null;
      const userId = userData?.id;

      if (!userId) {
        setStatus('error');
        setError('Not logged in. Please log in first.');
        return;
      }

      // Save the connection on the server; success is shown only when it is confirmed.
      // This used to mark Facebook "connected" first and ignore the server's answer.
      try {
        const jwt = await getFreshAppwriteJwt();
        await connectFacebookAds({ accessToken, userId, jwt });
      } catch (err) {
        setStatus('error');
        setError(`Facebook Ads could not be connected: ${err?.message || 'unknown error'}. Please try again.`);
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
      connectingTitle="Connecting your ad accounts..."
      connectingText="Syncing your Facebook ad accounts and campaign data."
      successTitle="Ad accounts connected!"
    />
  );
}
