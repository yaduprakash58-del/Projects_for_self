import { createTheme } from '@mui/material/styles';
import { brand, fadeUp, scaleIn, sweepShine } from './motion.jsx';

const ease = 'cubic-bezier(.2,.8,.2,1)';

const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: brand.main, dark: brand.dark, light: brand.light, contrastText: '#fff' },
    secondary: { main: brand.gold, dark: '#B8862F', light: brand.goldLight, contrastText: brand.wine },
    success: { main: '#2e7d32' },
    warning: { main: '#d9822b' },
    background: { default: '#FAF6F6', paper: '#ffffff' },
    text: { primary: '#2A1215', secondary: '#6E5A5D' },
    divider: 'rgba(92,15,27,0.10)',
  },
  typography: {
    fontFamily: '"Plus Jakarta Sans", sans-serif',
    h1: { fontWeight: 800 },
    h2: { fontWeight: 700 },
    h3: { fontWeight: 700 },
    h4: { fontWeight: 700 },
    h5: { fontWeight: 600 },
    h6: { fontWeight: 600 },
    body1: { fontWeight: 400 },
    button: { fontWeight: 600, textTransform: 'none' },
  },
  shape: { borderRadius: 12 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        '::selection': { background: brand.rose, color: brand.wine },
        '*::-webkit-scrollbar': { width: 10, height: 10 },
        '*::-webkit-scrollbar-thumb': { background: 'rgba(139,30,46,0.35)', borderRadius: 8 },
        '*::-webkit-scrollbar-thumb:hover': { background: 'rgba(139,30,46,0.6)' },
        // One switch for the whole app: people who asked their OS for less motion get none.
        '@media (prefers-reduced-motion: reduce)': {
          '*, *::before, *::after': {
            animationDuration: '0.01ms !important',
            animationIterationCount: '1 !important',
            animationDelay: '0ms !important',
            transitionDuration: '0.01ms !important',
            scrollBehavior: 'auto !important',
          },
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 8,
          padding: '8px 20px',
          fontSize: '0.875rem',
          transition: `transform 0.2s ${ease}, box-shadow 0.2s ${ease}, background-color 0.2s`,
          '&:hover': { transform: 'translateY(-1px)' },
          '&:active': { transform: 'translateY(0) scale(0.98)' },
        },
        contained: {
          boxShadow: '0 2px 8px rgba(139,30,46,0.25)',
          '&:hover': { boxShadow: '0 6px 16px rgba(139,30,46,0.35)' },
        },
        containedPrimary: {
          overflow: 'hidden',
          backgroundImage: `linear-gradient(135deg, ${brand.main}, ${brand.light})`,
          // Light streak that sweeps across on hover (transform only).
          '&::after': {
            content: '""', position: 'absolute', top: 0, left: 0, width: '35%', height: '100%',
            background: 'linear-gradient(90deg, transparent, rgba(255,236,200,0.45), transparent)',
            transform: 'translateX(-160%) skewX(-20deg)', pointerEvents: 'none',
          },
          '&:hover::after': { animation: `${sweepShine} 1.4s ease-out` },
          '&:hover': { backgroundImage: `linear-gradient(135deg, ${brand.dark}, ${brand.main})` },
          '&.Mui-disabled': { backgroundImage: 'none' },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          transition: `transform 0.2s ${ease}, background-color 0.2s`,
          '&:hover': { transform: 'scale(1.08)' },
        },
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            borderRadius: 8,
            transition: 'box-shadow 0.25s',
            '&:hover fieldset': { borderColor: brand.main },
            '&.Mui-focused': { boxShadow: '0 0 0 4px rgba(139,30,46,0.10)' },
          },
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 16,
          boxShadow: '0 2px 16px rgba(46,8,16,0.06)',
          border: '1px solid rgba(92,15,27,0.06)',
          transition: `box-shadow 0.3s ${ease}, transform 0.3s ${ease}`,
          '&:hover': { boxShadow: '0 10px 28px rgba(46,8,16,0.10)' },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          fontWeight: 600,
          borderRadius: 6,
          transition: `transform 0.2s ${ease}`,
          '&:hover': { transform: 'scale(1.06)' },
        },
      },
    },
    MuiAvatar: {
      styleOverrides: {
        colorDefault: { backgroundImage: `linear-gradient(135deg, ${brand.main}, ${brand.light})`, color: '#fff' },
      },
    },
    MuiTableRow: {
      styleOverrides: {
        root: {
          transition: 'background-color 0.25s',
          '&.MuiTableRow-hover:hover': { backgroundColor: 'rgba(139,30,46,0.04)' },
        },
      },
    },
    MuiTableHead: {
      styleOverrides: {
        root: {
          '& .MuiTableCell-head': {
            backgroundColor: '#F7EEF0',
            fontWeight: 700,
            color: brand.dark,
            fontSize: '0.8rem',
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
          },
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: { borderRadius: 16, animation: `${scaleIn} 0.3s ${ease}` },
      },
    },
    MuiMenu: {
      styleOverrides: {
        paper: { animation: `${fadeUp} 0.25s ${ease}` },
      },
    },
    MuiLinearProgress: {
      styleOverrides: { root: { borderRadius: 4 } },
    },
  },
});

export default theme;
