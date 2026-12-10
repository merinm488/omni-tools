import { useId, useState } from 'react';
import AccountCircleOutlinedIcon from '@mui/icons-material/AccountCircleOutlined';
import Avatar from '@mui/material/Avatar';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import ListSubheader from '@mui/material/ListSubheader';
import { useHolmFavorites } from '../../providers/HolmFavoritesProvider';

export default function HolmAccountMenu() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [choiceAccount, setChoiceAccount] = useState<string | null>(null);
  const { store, state } = useHolmFavorites();
  const { session, unavailable, signingOut, signOutError, enabled, busy } =
    state;
  const buttonId = useId();
  const menuId = useId();
  const open = Boolean(anchor) && (session !== null || unavailable);
  const signedIn = session && 'accountId' in session ? session : null;
  const chooseFavorites = signedIn?.accountId === choiceAccount;
  const accountIcon = <AccountCircleOutlinedIcon />;

  function close() {
    setChoiceAccount(null);
    setAnchor(null);
  }

  return (
    <>
      <IconButton
        id={buttonId}
        size="small"
        color="inherit"
        aria-label="Holm account"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={(event) => {
          if (anchor) close();
          else setAnchor(event.currentTarget);
        }}
      >
        {signedIn?.picture ? (
          <Avatar
            src={signedIn.picture}
            alt=""
            sx={{
              width: 24,
              height: 24,
              bgcolor: 'transparent',
              color: 'inherit'
            }}
          >
            {accountIcon}
          </Avatar>
        ) : (
          accountIcon
        )}
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={open}
        onClose={close}
        MenuListProps={{ id: menuId, 'aria-labelledby': buttonId }}
      >
        {unavailable && (
          <MenuItem disabled>Sign-in status unavailable</MenuItem>
        )}
        {signOutError && (
          <MenuItem disabled>Could not sign out. Try again.</MenuItem>
        )}
        {session && 'loginURL' in session && (
          <MenuItem component="a" href={session.loginURL}>
            Sign in
          </MenuItem>
        )}
        {signedIn && !enabled && !chooseFavorites && (
          <MenuItem
            disabled={busy || signingOut}
            onClick={() => setChoiceAccount(signedIn.accountId)}
          >
            Enable favorites sync…
          </MenuItem>
        )}
        {signedIn && !enabled && chooseFavorites && (
          <ListSubheader>
            Only bookmarks sync. This browser’s list stays intact.
          </ListSubheader>
        )}
        {signedIn && !enabled && chooseFavorites && (
          <MenuItem
            disabled={busy || signingOut}
            onClick={() => {
              store.enable('merge');
              close();
            }}
          >
            Merge browser favorites
          </MenuItem>
        )}
        {signedIn && !enabled && chooseFavorites && (
          <MenuItem
            disabled={busy || signingOut}
            onClick={() => {
              store.enable('account');
              close();
            }}
          >
            Use account favorites only
          </MenuItem>
        )}
        {signedIn && enabled && (
          <MenuItem
            disabled={busy || signingOut}
            onClick={() => {
              store.disable();
              close();
            }}
          >
            Turn off sync on this browser
          </MenuItem>
        )}
        {signedIn && (
          <MenuItem disabled={signingOut} onClick={() => void store.signOut()}>
            {signingOut ? 'Signing out…' : 'Sign out'}
          </MenuItem>
        )}
      </Menu>
    </>
  );
}
