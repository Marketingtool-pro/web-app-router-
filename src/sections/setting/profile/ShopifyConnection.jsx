import { useEffect, useState } from 'react';

// @mui
import Avatar from '@mui/material/Avatar';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import ListItem from '@mui/material/ListItem';
import ListItemAvatar from '@mui/material/ListItemAvatar';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';

// @third-party
import { enqueueSnackbar } from 'notistack';

// @project
import { AvatarSize } from '@/enum';
import { disconnectShopify, fetchShopifyStores, startShopifyConnect } from '@/utils/shopifyConnection';

// @assets
import { IconShoppingBag } from '@tabler/icons-react';

/***************************  PROFILE - SHOPIFY CONNECTION  ***************************/

export default function ShopifyConnection() {
  const [stores, setStores] = useState([]);
  const [shop, setShop] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetchShopifyStores()
      .then(setStores)
      .catch(() => {});
  }, []);

  const fail = (err) => {
    enqueueSnackbar(err.message, { variant: 'error' });
    setBusy(false);
  };

  const handleConnect = (event) => {
    event.preventDefault();
    setBusy(true);
    startShopifyConnect(shop)
      .then((url) => window.location.assign(url))
      .catch(fail);
  };

  const handleDisconnect = (target) => {
    setBusy(true);
    disconnectShopify(target)
      .then(() => {
        setStores((prev) => prev.filter((s) => s.shop !== target));
        setBusy(false);
      })
      .catch(fail);
  };

  return (
    <ListItem sx={{ p: { xs: 2, sm: 3 }, flexWrap: 'wrap', gap: 1 }}>
      <ListItemAvatar sx={{ mr: 1, minWidth: 48 }}>
        <Avatar variant="rounded" size={AvatarSize.MD} sx={{ bgcolor: 'grey.100', color: 'text.primary' }}>
          <IconShoppingBag size={20} />
        </Avatar>
      </ListItemAvatar>
      <ListItemText
        primary="Shopify"
        secondary={
          stores.length > 0 ? (
            <Stack direction="row" sx={{ gap: 0.5, flexWrap: 'wrap' }}>
              {stores.map((s) => (
                <Chip
                  key={s.shop}
                  label={s.name}
                  title={s.shop}
                  size="small"
                  color="success"
                  onDelete={busy ? undefined : () => handleDisconnect(s.shop)}
                />
              ))}
            </Stack>
          ) : (
            'Connect your store to audit its products, policies and pages'
          )
        }
        slotProps={{
          primary: { variant: 'body2', color: 'grey.800' },
          secondary: { component: 'div', variant: 'body2', sx: { mt: 0.5 } }
        }}
      />
      <Stack component="form" direction="row" onSubmit={handleConnect} sx={{ ml: 'auto', gap: 1, alignItems: 'center' }}>
        <TextField
          size="small"
          value={shop}
          onChange={(e) => setShop(e.target.value)}
          placeholder="your-store.myshopify.com"
          slotProps={{ htmlInput: { 'aria-label': 'Shopify store address' } }}
        />
        <Button type="submit" disabled={busy || !shop.trim()}>
          Connect
        </Button>
      </Stack>
    </ListItem>
  );
}
