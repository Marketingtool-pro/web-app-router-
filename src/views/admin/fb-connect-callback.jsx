import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { getFreshAppwriteJwt } from '@/utils/api/appwriteJwt';
import { connectFacebookAds } from '@/utils/adsConnection';

// @mui
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';

// @project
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
    <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#0a0a0f' }}>
      <Stack sx={{ alignItems: 'center', gap: 3, maxWidth: 450, textAlign: 'center' }}>
        {status === 'connecting' && (
          <>
            <CircularProgress size={48} sx={{ color: '#805AF5' }} />
            <Typography variant="h6" sx={{ color: '#fff', fontWeight: 600 }}>
              Connecting your ad accounts...
            </Typography>
            <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.5)' }}>
              Syncing your Facebook ad accounts and campaign data.
            </Typography>
          </>
        )}

        {status === 'success' && (
          <>
            <Box
              sx={{
                width: 56,
                height: 56,
                borderRadius: '50%',
                bgcolor: 'rgba(62,183,94,0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Typography sx={{ fontSize: 28 }}>&#10003;</Typography>
            </Box>
            <Typography variant="h6" sx={{ color: '#fff', fontWeight: 600 }}>
              Ad accounts connected!
            </Typography>
            <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.5)' }}>
              Redirecting to your dashboard...
            </Typography>
          </>
        )}

        {status === 'error' && (
          <>
            <Alert severity="error" sx={{ borderRadius: 2 }}>
              {error}
            </Alert>
            <Button
              variant="contained"
              onClick={() => navigate('/dashboard', { replace: true })}
              sx={{ bgcolor: '#805AF5', '&:hover': { bgcolor: '#6B44E0' }, textTransform: 'none' }}
            >
              Go to Dashboard
            </Button>
          </>
        )}
      </Stack>
    </Box>
  );
}
