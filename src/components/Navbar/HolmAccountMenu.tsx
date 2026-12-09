import { useEffect, useId, useState } from 'react';
import AccountCircleOutlinedIcon from '@mui/icons-material/AccountCircleOutlined';
import Avatar from '@mui/material/Avatar';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';

type Session =
  | { loginURL: string }
  | { logoutURL: string; picture: string | null };

export default function HolmAccountMenu() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const buttonId = useId();
  const menuId = useId();
  const open = Boolean(anchor) && (session !== null || unavailable);
  const signedIn = session && 'logoutURL' in session ? session : null;
  const accountIcon = <AccountCircleOutlinedIcon />;

  useEffect(() => {
    let pending: AbortController | undefined;
    async function refresh() {
      pending?.abort();
      const controller = new AbortController();
      pending = controller;
      try {
        const response = await fetch('/api/me', {
          signal: controller.signal,
          cache: 'no-store'
        });
        if (!response.ok) throw new Error('Session request failed');
        const me: Session = await response.json();
        if (!controller.signal.aborted) {
          setSession(me);
          setUnavailable(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setSession(null);
          setUnavailable(true);
        }
      }
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) void refresh();
    }
    void refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', restore);
    return () => {
      pending?.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', restore);
    };
  }, []);

  async function signOut(url: string) {
    setSigningOut(true);
    setSignOutError(false);
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error('Sign-out failed');
      window.location.reload();
    } catch {
      setSignOutError(true);
      setSigningOut(false);
    }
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
          setSignOutError(false);
          setAnchor(anchor ? null : event.currentTarget);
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
        onClose={() => setAnchor(null)}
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
        {signedIn && (
          <MenuItem
            disabled={signingOut}
            onClick={() => void signOut(signedIn.logoutURL)}
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </MenuItem>
        )}
      </Menu>
    </>
  );
}
