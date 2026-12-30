import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

// @mui
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

// @project
import { finishShopifyConnect } from '@/utils/shopifyConnection';

/***************************  SHOPIFY CONNECT CALLBACK  ***************************/

export default function ShopifyConnectCallback() {
  const navigate = useNavigate();
  const started = useRef(false);
  const [store, setStore] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    // Shopify's code works once, so a second effect run must not send it again.
    if (started.current) return;
    started.current = true;
    const { search, pathname } = window.location;
    window.history.replaceState(null, '', pathname);
    finishShopifyConnect(search)
      .then((res) => setStore(res.account_name))
      .catch((err) => setError(err.message));
  }, []);

  const go = (path) => () => navigate(path, { replace: true });

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#0a0a0f' }}>
      <Stack sx={{ alignItems: 'center', gap: 3, maxWidth: 450, textAlign: 'center' }}>
        {!store && !error && (
          <>
            <CircularProgress size={48} sx={{ color: '#805AF5' }} />
            <Typography variant="h6" sx={{ color: '#fff', fontWeight: 600 }}>
              Connecting your Shopify store...
            </Typography>
          </>
        )}
        {store && (
          <>
            <Typography variant="h6" sx={{ color: '#fff', fontWeight: 600 }}>
              {store} is connected
            </Typography>
            <Button variant="contained" onClick={go('/tools/shopify-store-audit')}>
              Run Store Audit
            </Button>
          </>
        )}
        {error && (
          <>
            <Alert severity="error">{error}</Alert>
            <Button variant="contained" onClick={go('/setting/profile')}>
              Back to Settings
            </Button>
          </>
        )}
      </Stack>
    </Box>
  );
}
