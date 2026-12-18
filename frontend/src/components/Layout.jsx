import React, { useState } from 'react';
import {
  Box, Drawer, AppBar, Toolbar, Typography, List, ListItem,
  ListItemButton, ListItemIcon, ListItemText, IconButton, Avatar,
  Menu, MenuItem, Divider, Tooltip, useMediaQuery, useTheme
} from '@mui/material';
import {
  Dashboard, ReceiptLong, AddCircleOutline, Menu as MenuIcon,
  Logout, Person, ChevronLeft, PeopleAlt, Lock, EventAvailable
} from '@mui/icons-material';
import { useNavigate, useLocation, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import ChangePasswordDialog from './ChangePasswordDialog.jsx';
import { brand, gradients, enter, slideInLeft, pulseGlow, growBar, fadeUp } from '../utils/motion.jsx';

const DRAWER_WIDTH = 240;

const baseNavItems = [
  { label: 'Dashboard', icon: <Dashboard />, path: '/dashboard' },
  { label: 'All Bills', icon: <ReceiptLong />, path: '/bills' },
];

const adminNavItems = [
  { label: 'Create Bill', icon: <AddCircleOutline />, path: '/bills/create' },
  { label: 'Manage Users', icon: <PeopleAlt />, path: '/users' },
  { label: 'Attendance', icon: <EventAvailable />, path: '/attendance' },
];

export default function Layout() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState(null);
  const [pwdOpen, setPwdOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const isAdmin = user?.role === 'ADMIN';
  const navItems = isAdmin ? [...baseNavItems, ...adminNavItems] : baseNavItems;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const drawerContent = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', background: gradients.sidebar, position: 'relative', overflow: 'hidden' }}>
      {/* soft gold glow in the corner */}
      <Box aria-hidden sx={{
        position: 'absolute', width: 220, height: 220, borderRadius: '50%', top: -90, right: -110,
        background: `radial-gradient(circle, ${brand.gold}33 0%, transparent 70%)`, pointerEvents: 'none',
      }} />
      {/* Logo */}
      <Box sx={{ p: 3, display: 'flex', alignItems: 'center', gap: 1.5, ...enter(0, slideInLeft) }}>
        <Box sx={{
          width: 40, height: 40, borderRadius: 2,
          background: `linear-gradient(135deg, ${brand.main}, ${brand.gold})`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          position: 'relative',
          ...pulseGlow('rgba(224,177,92,0.65)'),
          transition: 'transform 0.6s cubic-bezier(.2,.8,.2,1)',
          '&:hover': { transform: 'rotate(360deg)' },
        }}>
          <ReceiptLong sx={{ color: 'white', fontSize: 22 }} />
        </Box>
        <Box>
          <Typography variant="h6" fontWeight={800} color="white" lineHeight={1}>BillApp</Typography>
          <Typography variant="caption" sx={{ color: brand.goldLight, opacity: 0.8 }}>Invoice Studio</Typography>
        </Box>
      </Box>

      <Divider sx={{ borderColor: 'rgba(255,255,255,0.08)', mx: 2 }} />

      <List sx={{ px: 1.5, mt: 1, flex: 1 }}>
        {navItems.map((item, index) => {
          const active = location.pathname === item.path ||
            (item.path !== '/dashboard' && location.pathname.startsWith(item.path) && item.path !== '/bills/create') ||
            (item.path === '/bills/create' && location.pathname === '/bills/create');
          return (
            <ListItem key={item.path} disablePadding sx={{ mb: 0.5, ...enter(80 + index * 70, slideInLeft) }}>
              <ListItemButton
                onClick={() => { navigate(item.path); if (isMobile) setMobileOpen(false); }}
                sx={{
                  position: 'relative',
                  borderRadius: 2,
                  color: active ? 'white' : 'rgba(255,255,255,0.65)',
                  background: active
                    ? `linear-gradient(90deg, ${brand.main}cc, ${brand.light}66)`
                    : 'transparent',
                  border: active ? '1px solid rgba(243,217,164,0.18)' : '1px solid transparent',
                  boxShadow: active ? '0 6px 18px rgba(0,0,0,0.25)' : 'none',
                  transition: 'all 0.25s cubic-bezier(.2,.8,.2,1)',
                  '&:hover': {
                    backgroundColor: 'rgba(255,255,255,0.07)', color: 'white',
                    transform: 'translateX(4px)',
                  },
                  '& .nav-icon': { transition: 'transform 0.25s' },
                  '&:hover .nav-icon': { transform: 'scale(1.15)' },
                }}
              >
                {active && (
                  <Box aria-hidden sx={{
                    position: 'absolute', left: -6, top: 8, bottom: 8, width: 4, borderRadius: 2,
                    background: gradients.gold, transformOrigin: 'center',
                    animation: `${growBar} 0.35s cubic-bezier(.2,.8,.2,1)`,
                  }} />
                )}
                <ListItemIcon className="nav-icon" sx={{ color: active ? brand.goldLight : 'inherit', minWidth: 38 }}>{item.icon}</ListItemIcon>
                <ListItemText primary={item.label} primaryTypographyProps={{ fontWeight: active ? 600 : 400, fontSize: '0.9rem' }} />
              </ListItemButton>
            </ListItem>
          );
        })}
      </List>

      {/* User info at bottom */}
      <Box sx={{ p: 2 }}>
        <Divider sx={{ borderColor: 'rgba(255,255,255,0.08)', mb: 2 }} />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 1, ...enter(300, fadeUp) }}>
          <Avatar sx={{ width: 34, height: 34, fontSize: 14, fontWeight: 700, border: `2px solid ${brand.gold}` }}>
            {user?.username?.charAt(0).toUpperCase()}
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2" color="white" fontWeight={600} noWrap>{user?.username}</Typography>
            <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.5)' }}>{user?.role}</Typography>
          </Box>
          <Tooltip title="Change password">
            <IconButton size="small" onClick={() => setPwdOpen(true)} sx={{ color: 'rgba(255,255,255,0.5)', '&:hover': { color: 'white' } }}>
              <Lock fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Logout">
            <IconButton size="small" onClick={handleLogout} sx={{ color: 'rgba(255,255,255,0.5)', '&:hover': { color: 'white' } }}>
              <Logout fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      {/* Mobile AppBar */}
      {isMobile && (
        <AppBar position="fixed" elevation={0} sx={{ bgcolor: 'white', borderBottom: '1px solid rgba(0,0,0,0.08)' }}>
          <Toolbar>
            <IconButton onClick={() => setMobileOpen(true)} sx={{ color: 'text.primary', mr: 1 }}>
              <MenuIcon />
            </IconButton>
            <Typography variant="h6" fontWeight={800} color="primary.dark">BillApp</Typography>
            <Box sx={{ flex: 1 }} />
            <IconButton onClick={(e) => setAnchorEl(e.currentTarget)}>
              <Avatar sx={{ width: 34, height: 34, fontSize: 14 }}>
                {user?.username?.charAt(0).toUpperCase()}
              </Avatar>
            </IconButton>
            <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={() => setAnchorEl(null)}>
              <MenuItem onClick={() => { setAnchorEl(null); setPwdOpen(true); }}>
                <Lock fontSize="small" sx={{ mr: 1 }} />Change Password
              </MenuItem>
              <MenuItem onClick={handleLogout}><Logout fontSize="small" sx={{ mr: 1 }} />Logout</MenuItem>
            </Menu>
          </Toolbar>
        </AppBar>
      )}

      {/* Sidebar */}
      {isMobile ? (
        <Drawer variant="temporary" open={mobileOpen} onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          PaperProps={{ sx: { width: DRAWER_WIDTH, border: 'none' } }}>
          {drawerContent}
        </Drawer>
      ) : (
        <Drawer variant="permanent"
          PaperProps={{ sx: { width: DRAWER_WIDTH, border: 'none', boxShadow: '4px 0 24px rgba(0,0,0,0.12)' } }}>
          {drawerContent}
        </Drawer>
      )}

      {/* Main Content */}
      <Box component="main" sx={{
        flex: 1,
        ml: isMobile ? 0 : `${DRAWER_WIDTH}px`,
        mt: isMobile ? '64px' : 0,
        minHeight: '100vh',
        bgcolor: 'background.default',
        overflow: 'auto',
      }}>
        {/* Re-keyed on every route change, so each page fades and rises in. */}
        <Box key={location.pathname} sx={enter(0, fadeUp, 450)}>
          <Outlet />
        </Box>
      </Box>

      <ChangePasswordDialog open={pwdOpen} onClose={() => setPwdOpen(false)} />
    </Box>
  );
}
