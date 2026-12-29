import { useNavigate } from 'react-router-dom';

// @mui
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';

/***************************  ADS CONNECT - STATUS SCREEN  ***************************/

// Shared by the Facebook and Google Ads OAuth callbacks. status: 'connecting' | 'success' | 'error'
export default function AdsConnectStatus({ status, error, connectingTitle, connectingText, successTitle }) {
  const navigate = useNavigate();

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#0a0a0f' }}>
      <Stack sx={{ alignItems: 'center', gap: 3, maxWidth: 450, textAlign: 'center' }}>
        {status === 'connecting' && (
          <>
            <CircularProgress size={48} sx={{ color: '#805AF5' }} />
            <Typography variant="h6" sx={{ color: '#fff', fontWeight: 600 }}>
              {connectingTitle}
            </Typography>
            <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.5)' }}>
              {connectingText}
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
              {successTitle}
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
